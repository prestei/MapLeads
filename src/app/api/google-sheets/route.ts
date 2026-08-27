import { NextRequest, NextResponse } from "next/server";
import { isGoogleSheetsConfigured, appendLeadsToGoogleSheet } from "@/lib/google-sheets";
import { Lead } from "@/types/lead";

export async function GET() {
  const configured = isGoogleSheetsConfigured();
  return NextResponse.json({
    configured,
    sheetId: process.env.GOOGLE_SHEET_ID ? `${process.env.GOOGLE_SHEET_ID.slice(0, 6)}...` : null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const leads: Lead[] = body?.leads || [];
    const niche: string = String(body?.niche || "").trim();
    const city: string = String(body?.city || "").trim();
    const sheetId: string | undefined = body?.sheetId ? String(body.sheetId).trim() : undefined;
    const sheetName: string | undefined = body?.sheetName ? String(body.sheetName).trim() : undefined;

    if (!leads || leads.length === 0) {
      return NextResponse.json({ error: "Nenhum lead informado para envio." }, { status: 400 });
    }

    const result = await appendLeadsToGoogleSheet(leads, {
      sheetId,
      sheetName,
      niche,
      city,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (err: unknown) {
    console.error("Erro no envio para Google Sheets:", err);
    const message = err instanceof Error ? err.message : "Falha ao salvar na planilha.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
