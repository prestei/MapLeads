import { google } from "googleapis";
import { Lead } from "@/types/lead";

function getGoogleAuth() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  // Handle escaped newlines in env private key (e.g. "\n" -> "\n")
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;
  const privateKey = rawKey ? rawKey.replace(/\\n/g, "\n") : undefined;

  if (!email || !privateKey) {
    return null;
  }

  const auth = new google.auth.JWT({
    email,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  return auth;
}

export function isGoogleSheetsConfigured(): boolean {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY;
  const sheetId = process.env.GOOGLE_SHEET_ID;
  return Boolean(email && key && sheetId);
}

/**
 * Appends leads to the specified or configured Google Spreadsheet.
 * Automatically checks and writes header row if sheet is empty.
 */
export async function appendLeadsToGoogleSheet(
  leads: Lead[],
  options: {
    sheetId?: string;
    sheetName?: string;
    niche?: string;
    city?: string;
  } = {}
): Promise<{ success: boolean; insertedCount: number; message: string }> {
  if (!leads || leads.length === 0) {
    return { success: true, insertedCount: 0, message: "Nenhum lead para salvar." };
  }

  const spreadsheetId = options.sheetId || process.env.GOOGLE_SHEET_ID;
  if (!spreadsheetId) {
    return {
      success: false,
      insertedCount: 0,
      message: "GOOGLE_SHEET_ID não está configurado.",
    };
  }

  const auth = getGoogleAuth();
  if (!auth) {
    return {
      success: false,
      insertedCount: 0,
      message: "Credenciais do Google Service Account (email ou private key) não foram configuradas.",
    };
  }

  const sheets = google.sheets({ version: "v4", auth });
  const sheetName = options.sheetName || "Leads";

  // Check if header exists or if sheet has rows
  try {
    const checkRes = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A1:H1`,
    });

    const hasHeader = checkRes.data.values && checkRes.data.values.length > 0;

    if (!hasHeader) {
      // Create headers
      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `${sheetName}!A1`,
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: [
            [
              "Data / Hora",
              "Nicho",
              "Cidade",
              "Nome da Empresa",
              "Telefone",
              "WhatsApp",
              "Site",
              "Endereço",
              "Google Maps URL",
            ],
          ],
        },
      });
    }
  } catch {
    // If the tab doesn't exist yet, try to create it or append directly to Sheet1
    try {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [
            {
              addSheet: {
                properties: {
                  title: sheetName,
                },
              },
            },
          ],
        },
      });

      // Add header to the newly created tab
      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `${sheetName}!A1`,
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: [
            [
              "Data / Hora",
              "Nicho",
              "Cidade",
              "Nome da Empresa",
              "Telefone",
              "WhatsApp",
              "Site",
              "Endereço",
              "Google Maps URL",
            ],
          ],
        },
      });
    } catch {
      /* ignore if fallback to default active sheet */
    }
  }

  const now = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

  const rows = leads.map((lead) => [
    now,
    options.niche || "",
    options.city || "",
    lead.name || "",
    lead.phone || "",
    lead.whatsapp || "",
    lead.website || "",
    lead.address || "",
    lead.mapsUrl || "",
  ]);

  const appendRes = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${sheetName}!A1`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: {
      values: rows,
    },
  });

  const updatedRows = appendRes.data.updates?.updatedRows || rows.length;

  return {
    success: true,
    insertedCount: updatedRows,
    message: `${updatedRows} lead(s) adicionado(s) com sucesso à planilha Google Sheets!`,
  };
}
