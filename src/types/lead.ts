export interface Lead {
  id: string;
  name: string;
  address: string;
  phone: string;
  whatsapp: string;
  website: string;
  mapsUrl: string;
}

export interface ScrapeResult {
  leads: Lead[];
  requestsUsed: number;
  queries: number;
}
