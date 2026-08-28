const { existsSync } = require("node:fs");
const { join } = require("node:path");

function hasSystemChrome() {
  if (process.env.PUPPETEER_EXECUTABLE_PATH && existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)) {
    return true;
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

  return candidates.some((path) => path && existsSync(path));
}

const skipDownload = hasSystemChrome() || Boolean(process.env.VERCEL);

/** Cache local ao projeto — evita depender de $HOME (ex.: sandbox do Cursor). */
module.exports = {
  cacheDirectory: join(__dirname, ".cache", "puppeteer"),
  // Chrome do sistema já atende o scraper; evita ENOSPC no download (~400 MB).
  skipDownload,
};
