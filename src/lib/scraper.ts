import { existsSync } from "node:fs";
import { join } from "node:path";
import puppeteer, { Browser, LaunchOptions, Page } from "puppeteer";
import { Lead, ScrapeResult } from "@/types/lead";

const DEFAULT_MAX_RESULTS = 50;
const HEADLESS = process.env.HEADLESS !== "false";
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

const BROWSER_ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--disable-gpu",
  "--disable-background-networking",
  "--disable-default-apps",
  "--disable-extensions",
  "--disable-sync",
  "--lang=pt-BR",
  "--window-size=1365,900",
];

function resolveSystemChromePath(): string | undefined {
  if (process.env.PUPPETEER_EXECUTABLE_PATH && existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)) {
    return process.env.PUPPETEER_EXECUTABLE_PATH;
  }

  const localAppData = process.env.LOCALAPPDATA;
  const programFiles = process.env.PROGRAMFILES;
  const programFilesX86 = process.env["PROGRAMFILES(X86)"];

  const candidates = [
    programFiles && join(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
    programFilesX86 && join(programFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
    localAppData && join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
    programFiles && join(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
    programFilesX86 && join(programFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];

  return candidates.find((path): path is string => typeof path === "string" && existsSync(path));
}

async function launchServerlessBrowser(): Promise<Browser> {
  const chromiumModule = await import("@sparticuz/chromium");
  const puppeteerModule = await import("puppeteer-core");
  const chromium = chromiumModule.default;
  const puppeteerCore = puppeteerModule.default ?? puppeteerModule;

  chromium.setGraphicsMode = false;

  const browser = await puppeteerCore.launch({
    args: await puppeteerCore.defaultArgs({
      args: [...chromium.args, "--lang=pt-BR", "--disable-dev-shm-usage"],
      headless: "shell",
    }),
    defaultViewport: { width: 1365, height: 900 },
    executablePath: await chromium.executablePath(),
    headless: "shell",
  });

  return browser as unknown as Browser;
}

async function launchBrowser(): Promise<Browser> {
  if (IS_SERVERLESS) {
    try {
      return await launchServerlessBrowser();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`Falha ao iniciar o Chromium na Vercel: ${message}`);
    }
  }

  const options: LaunchOptions = {
    headless: HEADLESS,
    args: BROWSER_ARGS,
  };

  const executablePath = resolveSystemChromePath();
  if (executablePath) {
    return puppeteer.launch({ ...options, executablePath });
  }

  try {
    return await puppeteer.launch(options);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `${message}\n\nInstale o Google Chrome ou rode: npm run puppeteer:install`
    );
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function digitsOnly(phone: string): string {
  return String(phone || "").replace(/\D/g, "");
}

function toWhatsApp(phone: string): string {
  let digits = digitsOnly(phone);
  if (!digits) return "";
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!digits.startsWith("55") && (digits.length === 10 || digits.length === 11)) {
    digits = `55${digits}`;
  }
  return `https://wa.me/${digits}`;
}

function placeIdFromUrl(url: string): string {
  try {
    const m = String(url).match(/!19s(ChI[\w-]+)/);
    if (m) return m[1];
    const u = new URL(url);
    return u.pathname;
  } catch {
    return url;
  }
}

async function setupFastPage(page: Page): Promise<void> {
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const resourceType = req.resourceType();
    const url = req.url();
    if (
      ["image", "media", "font", "imageset"].includes(resourceType) ||
      url.includes(".png") ||
      url.includes(".jpg") ||
      url.includes(".jpeg") ||
      url.includes(".webp") ||
      url.includes(".svg") ||
      url.includes("google-analytics.com") ||
      url.includes("googletagmanager.com")
    ) {
      req.abort();
    } else {
      req.continue();
    }
  });
}

async function acceptConsent(page: Page): Promise<void> {
  const selectors = [
    'button[aria-label="Aceitar tudo"]',
    'button[aria-label="Accept all"]',
    'form[action*="consent"] button',
    'button[jsname="b3VHJd"]',
  ];
  for (const sel of selectors) {
    try {
      const btn = await page.$(sel);
      if (btn) {
        await btn.click();
        await sleep(500);
        return;
      }
    } catch {
      /* ignore */
    }
  }
}

async function scrollFeed(page: Page, maxResults: number): Promise<void> {
  const feedSel = 'div[role="feed"]';
  await page.waitForSelector(feedSel, { timeout: 25000 });

  let stagnant = 0;
  let lastCount = 0;
  const maxIterations = Math.max(30, Math.ceil(maxResults / 2.5));

  for (let i = 0; i < maxIterations && stagnant < 4; i++) {
    const count = await page.$$eval(
      `${feedSel} a[href*="/maps/place/"]`,
      (links) => new Set(links.map((a) => (a as HTMLAnchorElement).href.split("?")[0])).size
    );
    if (count >= maxResults) break;
    if (count === lastCount) stagnant += 1;
    else stagnant = 0;
    lastCount = count;

    await page.evaluate((sel) => {
      const feed = document.querySelector(sel);
      if (feed) feed.scrollTop = feed.scrollHeight;
    }, feedSel);
    await sleep(700);
  }
}

async function collectPlaceLinks(page: Page, maxResults: number): Promise<string[]> {
  const links = await page.$$eval('div[role="feed"] a[href*="/maps/place/"]', (as) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const a of as) {
      const href = (a as HTMLAnchorElement).href.split("?")[0];
      if (!href || seen.has(href)) continue;
      seen.add(href);
      out.push(href);
    }
    return out;
  });
  return links.slice(0, maxResults);
}

interface RawPlaceDetails {
  name: string;
  phone: string;
  website: string;
  address: string;
  mapsUrl: string;
}

async function extractDetails(page: Page): Promise<RawPlaceDetails> {
  await page.waitForSelector("h1", { timeout: 10000 }).catch(() => null);
  await sleep(250);

  return page.evaluate(() => {
    const name =
      document.querySelector("h1")?.textContent?.trim() ||
      document.querySelector('[role="main"] h1')?.textContent?.trim() ||
      "";

    const phoneBtn =
      document.querySelector('button[data-item-id^="phone:"]') ||
      document.querySelector('a[data-item-id^="phone:"]');
    let phone = "";
    if (phoneBtn) {
      const raw =
        phoneBtn.getAttribute("data-item-id") ||
        phoneBtn.getAttribute("aria-label") ||
        phoneBtn.textContent ||
        "";
      phone = raw
        .replace(/^phone:tel:/i, "")
        .replace(/^Telefone:\s*/i, "")
        .replace(/^Phone:\s*/i, "")
        .trim();
    }

    const websiteEl =
      document.querySelector('a[data-item-id="authority"]') ||
      document.querySelector('a[aria-label^="Site"]') ||
      document.querySelector('a[aria-label^="Website"]');
    const website = (websiteEl as HTMLAnchorElement)?.href || "";

    const addressBtn = document.querySelector('button[data-item-id="address"]');
    let address = "";
    if (addressBtn) {
      address = (
        addressBtn.getAttribute("aria-label") ||
        addressBtn.textContent ||
        ""
      )
        .replace(/^Endereço:\s*/i, "")
        .replace(/^Address:\s*/i, "")
        .trim();
    }

    return {
      name,
      phone,
      website,
      address,
      mapsUrl: window.location.href.split("?")[0],
    };
  });
}

async function scrapePlaceDetail(browser: Browser, href: string): Promise<Lead | null> {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  try {
    await setupFastPage(page);
    await page.goto(href, { waitUntil: "domcontentloaded", timeout: 20000 });
    const detail = await extractDetails(page);
    if (!detail || !detail.name) return null;
    return {
      id: placeIdFromUrl(detail.mapsUrl || href),
      name: detail.name,
      address: detail.address,
      phone: detail.phone,
      whatsapp: toWhatsApp(detail.phone),
      website: detail.website,
      mapsUrl: detail.mapsUrl || href,
    };
  } catch {
    return null;
  } finally {
    await page.close().catch(() => {});
  }
}

async function scrapeQuery(browser: Browser, textQuery: string, maxResults: number): Promise<Lead[]> {
  const page = await browser.newPage();
  page.setDefaultTimeout(35000);

  try {
    await setupFastPage(page);
    await page.setViewport({ width: 1365, height: 900 });
    await page.setExtraHTTPHeaders({ "Accept-Language": "pt-BR,pt;q=0.9" });
    await page.setUserAgent(
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    );

    const url = `https://www.google.com/maps/search/${encodeURIComponent(textQuery)}?hl=pt-BR`;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await acceptConsent(page);
    await sleep(800);

    const hasFeed = await page.$('div[role="feed"]');
    if (!hasFeed) {
      const detail = await extractDetails(page);
      if (!detail.name) return [];
      return [
        {
          id: placeIdFromUrl(detail.mapsUrl || page.url()),
          name: detail.name,
          address: detail.address,
          phone: detail.phone,
          whatsapp: toWhatsApp(detail.phone),
          website: detail.website,
          mapsUrl: detail.mapsUrl || page.url(),
        },
      ];
    }

    await scrollFeed(page, maxResults);
    const links = await collectPlaceLinks(page, maxResults);

    await page.close().catch(() => {});

    const leads: Lead[] = [];
    const CONCURRENCY = IS_SERVERLESS ? 1 : 3;

    for (let i = 0; i < links.length; i += CONCURRENCY) {
      const batch = links.slice(i, i + CONCURRENCY);
      const results = await Promise.all(batch.map((link) => scrapePlaceDetail(browser, link)));
      for (const res of results) {
        if (res) leads.push(res);
      }
    }

    return leads;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`Erro na query ${textQuery}:`, errorMsg);
    return [];
  } finally {
    if (!page.isClosed()) {
      await page.close().catch(() => {});
    }
  }
}

export async function scrapeLeads(
  queries: string[],
  options: { maxResults?: number } = {}
): Promise<ScrapeResult> {
  const maxResults = Math.min(
    Math.max(Number(options.maxResults || DEFAULT_MAX_RESULTS), 1),
    200
  );
  const browser = await launchBrowser();

  try {
    const byId = new Map<string, Lead>();
    let queriesUsed = 0;

    for (const textQuery of queries) {
      queriesUsed += 1;
      const leads = await scrapeQuery(browser, textQuery, maxResults);
      for (const lead of leads) {
        const key = lead.id || `${lead.name}|${lead.address}`;
        if (!byId.has(key)) byId.set(key, lead);
      }
      if (byId.size >= maxResults) break;
    }

    const allLeads = Array.from(byId.values()).slice(0, maxResults);

    return {
      leads: allLeads,
      requestsUsed: queriesUsed,
      queries: queries.length,
    };
  } finally {
    await browser.close().catch(() => {});
  }
}
