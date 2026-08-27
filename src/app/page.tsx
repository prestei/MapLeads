"use client";

import React, { useState, useEffect, useRef } from "react";
import { Lead, ScrapeResult } from "@/types/lead";
import {
  MapPin,
  Moon,
  Sun,
  Search,
  Briefcase,
  Trash2,
  Copy,
  FileSpreadsheet,
  FileCode,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Phone,
  MessageSquare,
  Globe,
  Layers,
  Users,
  Database,
  Check,
  Settings,
  X,
} from "lucide-react";

interface Toast {
  id: string;
  message: string;
  type: "success" | "info" | "error";
}

export default function Home() {
  // Theme state
  const [theme, setTheme] = useState<"light" | "dark">("light");

  // Form State
  const [niche, setNiche] = useState("");
  const [city, setCity] = useState("");
  const [neighborhoods, setNeighborhoods] = useState("");
  const [maxResults, setMaxResults] = useState(50);
  const [autoSaveSheets, setAutoSaveSheets] = useState(true);

  // Search State
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [statusTitle, setStatusTitle] = useState("");
  const [isError, setIsError] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Google Sheets integration state
  const [isSavingSheets, setIsSavingSheets] = useState(false);
  const [isSheetsConfigured, setIsSheetsConfigured] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [customSheetId, setCustomSheetId] = useState("");

  // Results State
  const [leads, setLeads] = useState<Lead[]>([]);
  const [requestsUsed, setRequestsUsed] = useState(0);
  const [hasSearched, setHasSearched] = useState(false);

  // Filter State
  const [filterText, setFilterText] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "whatsapp" | "website">("all");

  // Toast State
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Timer Ref
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Check Google Sheets config on mount
  useEffect(() => {
    fetch("/api/google-sheets")
      .then((res) => res.json())
      .then((data) => {
        setIsSheetsConfigured(Boolean(data.configured));
      })
      .catch(() => {});
  }, []);

  // Initialize theme from localStorage
  useEffect(() => {
    const savedTheme = localStorage.getItem("leads_maps_theme") as "light" | "dark" | null;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const initialTheme = savedTheme || (prefersDark ? "dark" : "light");
    setTheme(initialTheme);
    applyTheme(initialTheme);
  }, []);

  const applyTheme = (newTheme: "light" | "dark") => {
    if (newTheme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  };

  const toggleTheme = () => {
    const newTheme = theme === "dark" ? "light" : "dark";
    setTheme(newTheme);
    applyTheme(newTheme);
    localStorage.setItem("leads_maps_theme", newTheme);
    showToast(`Tema ${newTheme === "dark" ? "escuro" : "claro"} ativado`, "info");
  };

  // Toast Helper
  const showToast = (message: string, type: "success" | "info" | "error" = "info") => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  // Timer Handlers
  const startTimer = () => {
    stopTimer();
    setElapsedSeconds(0);
    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopTimer();
  }, []);

  const formatTimer = (totalSeconds: number) => {
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const secs = String(totalSeconds % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  };

  // Quick tags
  const nicheSuggestions = ["Academia", "Dentista", "Pet Shop", "Restaurante", "Imobiliária", "Clínica Médica"];
  const citySuggestions = ["São Paulo, SP", "Rio de Janeiro, RJ", "Curitiba, PR", "Belo Horizonte, MG"];

  const neighborhoodList = neighborhoods
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const handleClear = () => {
    setNiche("");
    setCity("");
    setNeighborhoods("");
    setMaxResults(50);
    setLeads([]);
    setHasSearched(false);
    setIsLoading(false);
    setStatusMessage("");
    setIsError(false);
    stopTimer();
  };

  // Form Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedNiche = niche.trim();
    const trimmedCity = city.trim();

    if (!trimmedNiche || !trimmedCity) {
      showToast("Por favor, preencha o Nicho e a Cidade.", "info");
      return;
    }

    setIsLoading(true);
    setIsError(false);
    setHasSearched(false);
    setStatusTitle("Extraindo Leads...");
    const totalQueries = neighborhoodList.length || 1;
    const msg = neighborhoodList.length
      ? `Processando ${neighborhoodList.length} consultas por bairro (meta: até ${maxResults} leads)... aguarde.`
      : `Buscando até ${maxResults} empresas no Google Maps... aguarde.`;
    setStatusMessage(msg);
    startTimer();

    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          niche: trimmedNiche,
          city: trimmedCity,
          neighborhoods: neighborhoodList,
          maxResults,
          autoSaveSheets,
        }),
      });

      const data: ScrapeResult & {
        error?: string;
        sheetSaved?: boolean;
        sheetMessage?: string;
      } = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Erro durante o scraping.");
      }

      stopTimer();
      setLeads(data.leads || []);
      setRequestsUsed(data.requestsUsed || totalQueries);
      setHasSearched(true);
      setIsLoading(false);

      if (data.sheetSaved) {
        showToast(
          `${(data.leads || []).length} leads extraídos e salvos no Google Sheets!`,
          "success"
        );
      } else {
        showToast(`${(data.leads || []).length} leads extraídos com sucesso!`, "success");
      }
    } catch (err: unknown) {
      stopTimer();
      setIsLoading(false);
      setIsError(true);
      setStatusTitle("Falha na Extração");
      const errorMsg = err instanceof Error ? err.message : "Não foi possível completar a raspagem.";
      setStatusMessage(errorMsg);
      showToast(errorMsg, "error");
    }
  };

  // Send to Google Sheets manual button
  const handleSaveToGoogleSheets = async () => {
    if (!leads.length) return;
    setIsSavingSheets(true);

    try {
      const res = await fetch("/api/google-sheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leads,
          niche,
          city,
          sheetId: customSheetId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao sincronizar com Google Sheets.");
      }

      showToast(data.message || "Leads salvos com sucesso na planilha!", "success");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar na planilha.";
      showToast(msg, "error");
      if (!isSheetsConfigured) {
        setShowConfigModal(true);
      }
    } finally {
      setIsSavingSheets(false);
    }
  };

  // Clipboard & Exports
  const copyToClipboard = (text: string, successMsg?: string) => {
    navigator.clipboard.writeText(text).then(() => {
      showToast(successMsg || "Copiado com sucesso!", "success");
    });
  };

  const copyAllToClipboard = () => {
    if (!leads.length) return;
    const header = "Nome\tTelefone\tWhatsApp\tSite\tEndereço\tGoogle Maps";
    const rows = leads.map(
      (l) =>
        `${l.name}\t${l.phone || ""}\t${l.whatsapp || ""}\t${l.website || ""}\t${l.address || ""}\t${l.mapsUrl || ""}`
    );
    const text = [header, ...rows].join("\n");
    navigator.clipboard.writeText(text).then(() => {
      showToast(`${leads.length} leads copiados para a área de transferência!`, "success");
    });
  };

  const exportCSV = () => {
    if (!leads.length) return;
    const header = ["Nome", "Telefone", "WhatsApp", "Site", "Endereco", "Google_Maps_URL"];
    const rows = leads.map((l) =>
      [l.name, l.phone, l.whatsapp, l.website, l.address, l.mapsUrl]
        .map((val) => {
          const s = String(val ?? "");
          if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
          return s;
        })
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leads-maps-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Planilha CSV baixada com sucesso!", "success");
  };

  const exportJSON = () => {
    if (!leads.length) return;
    const jsonStr = JSON.stringify(leads, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leads-maps-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Arquivo JSON baixado com sucesso!", "success");
  };

  // Filtered Leads
  const filteredLeads = leads.filter((lead) => {
    if (activeFilter === "whatsapp" && !lead.whatsapp) return false;
    if (activeFilter === "website" && !lead.website) return false;

    if (filterText) {
      const q = filterText.toLowerCase().trim();
      const haystack = `${lead.name} ${lead.phone} ${lead.address} ${lead.website}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  // KPI Calculations
  const totalCount = leads.length;
  const whatsappCount = leads.filter((l) => Boolean(l.whatsapp || l.phone)).length;
  const websiteCount = leads.filter((l) => Boolean(l.website)).length;

  return (
    <div className="app-layout">
      {/* Background glow decor */}
      <div className="bg-glow bg-glow-1" />
      <div className="bg-glow bg-glow-2" />

      {/* Top Header */}
      <header className="app-header">
        <div className="brand">
          <div className="brand-icon">
            <MapPin />
          </div>
          <div>
            <div className="brand-title-wrap">
              <h1>Leads Maps</h1>
            </div>
            <p className="brand-subtitle">
              Extraia contatos comerciais, telefones e WhatsApp diretamente do Google Maps
            </p>
          </div>
        </div>

        <div className="header-actions">
          <button
            onClick={() => setShowConfigModal(true)}
            className="btn-icon"
            title="Configurar Google Sheets"
            aria-label="Configurar Google Sheets"
          >
            <Settings className="icon" />
          </button>
          <button
            onClick={toggleTheme}
            className="btn-icon"
            title="Alternar tema claro/escuro"
            aria-label="Alternar tema"
          >
            {theme === "dark" ? <Sun className="icon" /> : <Moon className="icon" />}
          </button>
        </div>
      </header>

      {/* Main Search Card */}
      <section className="card form-card">
        <div className="card-header">
          <div className="card-title-wrap">
            <Search className="icon-section" />
            <div>
              <h2>Parâmetros de Busca</h2>
              <p>Defina o segmento de mercado e localização desejada</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="search-form">
          <div className="form-grid">
            {/* Nicho */}
            <div className="form-group">
              <label htmlFor="niche">
                <span>Nicho / Segmento</span>
                <span className="required">*</span>
              </label>
              <div className="input-wrap">
                <Briefcase className="input-icon" />
                <input
                  id="niche"
                  type="text"
                  required
                  placeholder="ex: Academia, Dentista, Pet Shop, Imobiliária"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="quick-tags">
                <span className="quick-tag-label">Sugestões:</span>
                {nicheSuggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    className="tag-btn"
                    onClick={() => setNiche(sug)}
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>

            {/* Cidade */}
            <div className="form-group">
              <label htmlFor="city">
                <span>Cidade / Região</span>
                <span className="required">*</span>
              </label>
              <div className="input-wrap">
                <MapPin className="input-icon" />
                <input
                  id="city"
                  type="text"
                  required
                  placeholder="ex: São Paulo, Curitiba, Belo Horizonte"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="quick-tags">
                <span className="quick-tag-label">Sugestões:</span>
                {citySuggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    className="tag-btn"
                    onClick={() => setCity(sug)}
                  >
                    {sug.split(",")[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Bairros */}
            <div className="form-group form-group-full">
              <div className="label-with-badge">
                <label htmlFor="neighborhoods">
                  <span>Bairros ou Regiões</span>
                </label>
                <span className="badge badge-subtle">Opcional — 1 por linha</span>
              </div>
              <div className="textarea-wrap">
                <textarea
                  id="neighborhoods"
                  rows={3}
                  placeholder="Centro&#10;Batel&#10;Água Verde"
                  value={neighborhoods}
                  onChange={(e) => setNeighborhoods(e.target.value)}
                />
                <div className="textarea-footer">
                  <span className="text-xs text-muted">
                    {neighborhoodList.length} bairro{neighborhoodList.length === 1 ? "" : "s"} inserido
                    {neighborhoodList.length === 1 ? "" : "s"}
                  </span>
                  <span className="text-xs text-muted">Aumenta a precisão e o volume de leads</span>
                </div>
              </div>
            </div>

            {/* Quantidade de Leads */}
            <div className="form-group form-group-full">
              <div className="label-with-badge">
                <label htmlFor="maxResults">
                  <span>Quantidade de Leads Desejada</span>
                </label>
                <div className="limit-value-badge">
                  <span>{maxResults}</span> leads
                </div>
              </div>
              <div className="limit-slider-container">
                <input
                  type="range"
                  id="maxResults"
                  min="10"
                  max="200"
                  step="10"
                  value={maxResults}
                  onChange={(e) => setMaxResults(Number(e.target.value))}
                  className="limit-slider"
                />
                <div className="slider-ticks">
                  {[20, 50, 100, 150, 200].map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`slider-tick-btn ${maxResults === val ? "active" : ""}`}
                      onClick={() => setMaxResults(val)}
                    >
                      {val === 50 ? "50 (Padrão)" : val === 200 ? "200 (Máx)" : val}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Opção de Salvar Automático no Google Sheets */}
            <div className="form-group form-group-full">
              <label className="checkbox-container">
                <input
                  type="checkbox"
                  checked={autoSaveSheets}
                  onChange={(e) => setAutoSaveSheets(e.target.checked)}
                />
                <span className="checkbox-custom">
                  {autoSaveSheets && <Check style={{ width: 14, height: 14 }} />}
                </span>
                <span className="checkbox-label">
                  <strong>Salvar automaticamente na planilha Google Sheets</strong> ao concluir a busca
                </span>
                {!isSheetsConfigured && (
                  <span
                    className="badge badge-subtle badge-warning"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowConfigModal(true);
                    }}
                    style={{ cursor: "pointer", marginLeft: "auto" }}
                  >
                    Configurar .env
                  </span>
                )}
              </label>
            </div>
          </div>

          {/* Form Actions */}
          <div className="form-actions">
            <button
              type="button"
              onClick={handleClear}
              className="btn btn-secondary"
              disabled={isLoading}
            >
              <Trash2 className="btn-icon-svg" />
              Limpar
            </button>
            <button type="submit" className="btn btn-primary" disabled={isLoading}>
              {isLoading ? (
                <>
                  <span className="btn-spinner" />
                  <span>Buscando...</span>
                </>
              ) : (
                <>
                  <Search className="btn-icon-svg" />
                  <span>Iniciar Extração</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Status Banner */}
      {(isLoading || isError) && (
        <section className={`status-banner ${isError ? "error" : ""}`}>
          <div className="status-content">
            <div className="status-indicator">
              {isError ? (
                <AlertCircle style={{ width: 24, height: 24, color: "var(--danger-color)" }} />
              ) : (
                <div className="spinner-ring" />
              )}
            </div>
            <div className="status-text-wrap">
              <h4>{statusTitle}</h4>
              <p>{statusMessage}</p>
            </div>
          </div>
          {isLoading && (
            <div className="status-timer-wrap">
              <span className="status-timer-label">Tempo decorrido</span>
              <span className="status-timer">{formatTimer(elapsedSeconds)}</span>
            </div>
          )}
        </section>
      )}

      {/* Metrics / KPI Cards */}
      {hasSearched && (
        <section className="metrics-grid">
          <div className="metric-card">
            <div className="metric-icon metric-icon-blue">
              <Users />
            </div>
            <div className="metric-data">
              <span className="metric-label">Total de Leads</span>
              <span className="metric-value">{totalCount}</span>
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-icon metric-icon-green">
              <Phone />
            </div>
            <div className="metric-data">
              <span className="metric-label">Com Telefone / WhatsApp</span>
              <span className="metric-value">{whatsappCount}</span>
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-icon metric-icon-purple">
              <Globe />
            </div>
            <div className="metric-data">
              <span className="metric-label">Com Site Oficial</span>
              <span className="metric-value">{websiteCount}</span>
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-icon metric-icon-amber">
              <Layers />
            </div>
            <div className="metric-data">
              <span className="metric-label">Consultas Feitas</span>
              <span className="metric-value">{requestsUsed}</span>
            </div>
          </div>
        </section>
      )}

      {/* Results Section */}
      {hasSearched && (
        <section className="card results-card">
          {/* Toolbar */}
          <div className="results-toolbar">
            <div className="search-filter-wrap">
              <Search className="filter-search-icon" />
              <input
                type="text"
                className="filter-input"
                placeholder="Filtrar por nome, telefone, endereço..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
              />
            </div>

            {/* Filter pills */}
            <div className="filter-pills">
              <button
                type="button"
                className={`pill-btn ${activeFilter === "all" ? "active" : ""}`}
                onClick={() => setActiveFilter("all")}
              >
                Todos ({totalCount})
              </button>
              <button
                type="button"
                className={`pill-btn ${activeFilter === "whatsapp" ? "active" : ""}`}
                onClick={() => setActiveFilter("whatsapp")}
              >
                Com WhatsApp ({leads.filter((l) => Boolean(l.whatsapp)).length})
              </button>
              <button
                type="button"
                className={`pill-btn ${activeFilter === "website" ? "active" : ""}`}
                onClick={() => setActiveFilter("website")}
              >
                Com Site ({websiteCount})
              </button>
            </div>

            {/* Export Actions */}
            <div className="export-actions">
              <button
                type="button"
                onClick={handleSaveToGoogleSheets}
                className="btn btn-sheets btn-sm"
                disabled={isSavingSheets}
                title="Salvar os leads diretamente na planilha Google Sheets"
              >
                <Database className="btn-icon-svg" />
                {isSavingSheets ? "Salvando..." : "Google Sheets"}
              </button>
              <button
                type="button"
                onClick={copyAllToClipboard}
                className="btn btn-secondary btn-sm"
                title="Copiar todos os dados para a área de transferência"
              >
                <Copy className="btn-icon-svg" />
                Copiar
              </button>
              <button
                type="button"
                onClick={exportJSON}
                className="btn btn-secondary btn-sm"
                title="Exportar para formato JSON"
              >
                <FileCode className="btn-icon-svg" />
                JSON
              </button>
              <button
                type="button"
                onClick={exportCSV}
                className="btn btn-primary btn-sm"
                title="Exportar planilha formatada em CSV"
              >
                <FileSpreadsheet className="btn-icon-svg" />
                Exportar CSV
              </button>
            </div>
          </div>

          {/* Table Container */}
          <div className="table-container">
            <table className="leads-table">
              <thead>
                <tr>
                  <th className="th-num">#</th>
                  <th className="th-name">Empresa / Estabelecimento</th>
                  <th className="th-phone">Telefone</th>
                  <th className="th-whatsapp">WhatsApp</th>
                  <th className="th-site">Site</th>
                  <th className="th-address">Endereço</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead, idx) => (
                  <tr key={lead.id || `${lead.name}-${idx}`}>
                    <td className="th-num text-muted font-mono">{idx + 1}</td>
                    <td>
                      <div className="lead-name-cell">
                        <span className="lead-name-title">{lead.name}</span>
                        {lead.mapsUrl && (
                          <a
                            href={lead.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="lead-maps-link"
                          >
                            <MapPin style={{ width: 12, height: 12 }} />
                            Ver no Maps
                          </a>
                        )}
                      </div>
                    </td>
                    <td>
                      {lead.phone ? (
                        <div className="phone-cell">
                          <span>{lead.phone}</span>
                          <button
                            type="button"
                            className="btn-copy-mini"
                            onClick={() => copyToClipboard(lead.phone, "Telefone copiado!")}
                            title="Copiar telefone"
                          >
                            <Copy />
                          </button>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      {lead.whatsapp ? (
                        <a
                          href={lead.whatsapp}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="badge-link badge-whatsapp"
                          title="Conversar no WhatsApp"
                        >
                          <MessageSquare style={{ width: 14, height: 14 }} />
                          Abrir Chat
                        </a>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      {lead.website ? (
                        <a
                          href={lead.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="badge-link badge-site"
                          title="Abrir Website"
                        >
                          <ExternalLink style={{ width: 13, height: 13 }} />
                          Visitar
                        </a>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      <div className="address-text">{lead.address || "—"}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filteredLeads.length === 0 && (
            <div className="no-results-filtered">
              <Search className="empty-icon" />
              <p>Nenhum lead corresponde aos filtros informados.</p>
            </div>
          )}
        </section>
      )}

      {/* Initial empty state guide */}
      {!hasSearched && !isLoading && (
        <section className="empty-guide-card">
          <div className="guide-steps">
            <div className="guide-step">
              <div className="step-badge">1</div>
              <div className="step-info">
                <h4>Escolha o Nicho</h4>
                <p>Digite palavras-chave como pet shop, odontologia, advocacia ou use os atalhos rápidos.</p>
              </div>
            </div>
            <div className="guide-step">
              <div className="step-badge">2</div>
              <div className="step-info">
                <h4>Defina a Cidade</h4>
                <p>Informe a cidade e opcionalmente adicione uma lista de bairros para cobrir mais áreas.</p>
              </div>
            </div>
            <div className="guide-step">
              <div className="step-badge">3</div>
              <div className="step-info">
                <h4>Sincronize com Google Sheets</h4>
                <p>Os dados são salvos na sua planilha na nuvem e podem ser exportados em CSV e JSON com 1 clique.</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Config Modal for Google Sheets */}
      {showConfigModal && (
        <div className="modal-backdrop" onClick={() => setShowConfigModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title-wrap">
                <Database className="modal-icon" />
                <h3>Configuração do Google Sheets</h3>
              </div>
              <button
                className="btn-icon modal-close-btn"
                onClick={() => setShowConfigModal(false)}
              >
                <X style={{ width: 18, height: 18 }} />
              </button>
            </div>
            <div className="modal-body">
              <p className="modal-desc">
                Para salvar os leads automaticamente em uma planilha do Google Sheets, adicione as seguintes variáveis no arquivo <code>.env</code> do projeto:
              </p>
              <div className="code-box">
                <pre>
{`GOOGLE_SHEET_ID="SEU_ID_DA_PLANILHA"
GOOGLE_SERVICE_ACCOUNT_EMAIL="sua-conta@seu-projeto.iam.gserviceaccount.com"
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"`}
                </pre>
              </div>
              <div className="guide-steps-mini">
                <div className="mini-step">
                  <strong>1. Crie a planilha:</strong> Abra o Google Sheets e copie o ID da URL (ex: <code>https://docs.google.com/spreadsheets/d/<b>SEU_ID</b>/edit</code>).
                </div>
                <div className="mini-step">
                  <strong>2. Compartilhe:</strong> Adicione o e-mail da sua Service Account como <em>Editor</em> na planilha do Google.
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-primary btn-sm"
                onClick={() => setShowConfigModal(false)}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="app-footer">
        <p>
          Leads Maps &bull; Extração de dados públicos com Puppeteer &amp; Integração direta com Google Sheets
        </p>
      </footer>

      {/* Toast Notifications */}
      <div className="toast-container">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            {toast.type === "success" ? (
              <CheckCircle2 className="toast-icon" />
            ) : (
              <AlertCircle className={`toast-icon ${toast.type}`} />
            )}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
