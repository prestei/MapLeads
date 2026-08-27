# MapLeads

Aplicação moderna construída com **Next.js (App Router)** e **Puppeteer** que extrai dados públicos de empresas diretamente do Google Maps por nicho, cidade e bairros, permitindo exportar para CSV, JSON e área de transferência com links diretos para WhatsApp e Google Maps.

Sem necessidade de API Key paga do Google Cloud.

## 🚀 Tecnologias

- **Node.js:** v26+ (LTS / Latest)
- **Framework:** Next.js 16+ (App Router)
- **UI & Estilização:** React 19, Lucide Icons, CSS Modules & Design System customizado (Dark / Light mode)
- **Scraping:** Puppeteer com interceptação de requisições de alta performance e concorrência

## 🛠️ Como Executar

### 1. Instalar dependências
```bash
npm install
```

### 2. Iniciar em desenvolvimento
```bash
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000) no seu navegador.

### 3. Build de Produção
```bash
npm run build
npm start
```

### Variáveis de Ambiente (opcional)

Crie um arquivo `.env` na raiz:

| Variável | Padrão | Descrição |
|---|---|---|
| `HEADLESS` | `true` | Defina como `false` para abrir o navegador visível em depuração |
| `PORT` | `3000` | Porta HTTP do servidor |
| `GOOGLE_SHEET_ID` | - | ID da planilha do Google Sheets para salvar os leads automaticamente |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | - | E-mail da Service Account do Google Cloud |
| `GOOGLE_PRIVATE_KEY` | - | Chave privada da Service Account (formato PEM) |

### 📊 Como Configurar o Google Sheets

1. Crie uma planilha no **Google Sheets**.
2. Copie o ID da URL da planilha (`https://docs.google.com/spreadsheets/d/SEU_ID_AQUI/edit`).
3. No **Google Cloud Console**, ative a **Google Sheets API** e crie uma **Service Account**.
4. Gere uma chave em formato JSON para a Service Account.
5. Compartilhe sua planilha do Google com o e-mail da Service Account dando permissão de **Editor**.
6. Preencha `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL` e `GOOGLE_PRIVATE_KEY` no seu `.env`.

## 💡 Recursos

- **Sincronização com Google Sheets:** Salve automaticamente ou com um clique os leads extraídos diretamente na sua planilha em nuvem.
- **Extração completa:** Nome, Telefone normalizado, Link direto do WhatsApp (`wa.me`), Site oficial, Endereço e Link no Maps.
- **Filtros em tempo real:** Busca instantânea por qualquer texto e filtros rápidos por leads com WhatsApp ou Site.
- **Exportação versátil:** Download em formato CSV pronto para Excel/Google Sheets, JSON e cópia tabular com 1 clique.
- **Controle de volume:** Slider interativo para limitar a quantidade desejada de leads (10 a 200).
- **Dark/Light Mode:** Alternância de tema com persistência local.
