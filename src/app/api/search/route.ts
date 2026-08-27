import { NextRequest, NextResponse } from "next/server";
import { scrapeLeads } from "@/lib/scraper";
import { isGoogleSheetsConfigured, appendLeadsToGoogleSheet } from "@/lib/google-sheets";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const niche = String(body?.niche || "").trim();
    const city = String(body?.city || "").trim();
    const rawNeighborhoods = body?.neighborhoods;
    const rawMax = Number(body?.maxResults || 50);
    const autoSaveSheets = Boolean(body?.autoSaveSheets);
    const maxResults = Math.min(Math.max(isNaN(rawMax) ? 50 : rawMax, 1), 200);

    if (!niche || !city) {
      return NextResponse.json({ error: "Informe nicho e cidade." }, { status: 400 });
    }

    let neighborhoods: string[] = [];
    if (Array.isArray(rawNeighborhoods)) {
      neighborhoods = rawNeighborhoods.map((n) => String(n).trim()).filter(Boolean);
    } else if (typeof rawNeighborhoods === "string") {
      neighborhoods = rawNeighborhoods
        .split(/\r?\n|,/)
        .map((n) => n.trim())
        .filter(Boolean);
    }

    const queries =
      neighborhoods.length > 0
        ? neighborhoods.map((n) => `${niche} em ${n}, ${city}`)
        : [`${niche} em ${city}`];

    const result = await scrapeLeads(queries, { maxResults });

    let sheetSaved = false;
    let sheetMessage = "";

    if (autoSaveSheets && isGoogleSheetsConfigured() && result.leads.length > 0) {
      try {
        const sheetRes = await appendLeadsToGoogleSheet(result.leads, {
          niche,
          city,
        });
        sheetSaved = sheetRes.success;
        sheetMessage = sheetRes.message;
      } catch (sheetErr: unknown) {
        console.error("Erro ao salvar automaticamente no Google Sheets:", sheetErr);
      }
    }

    return NextResponse.json({
      ...result,
      sheetSaved,
      sheetMessage,
    });
  } catch (err: unknown) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Falha na busca.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
