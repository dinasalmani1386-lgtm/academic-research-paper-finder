# PazhouheshYar (پژوهش‌یار) — Intelligent Academic Research Paper Finder

PazhouheshYar is a full-stack web application with a **Persian (RTL) user interface** designed to help researchers, students, and university faculty find academic papers that genuinely match their research topic.

Instead of relying on simple keyword matching in article titles, it queries free public academic APIs, downloads and extracts text from open-access PDFs when available, evaluates whether each paper's actual content (methodology, experiments, and results) addresses the user's topic, removes duplicates across sources, and exports clean reports to Excel and CSV.

---

## Table of Contents

1. [What Problem It Solves](#what-problem-it-solves)
2. [Key Features](#key-features)
3. [Prerequisites](#prerequisites)
4. [Installation and Setup](#installation-and-setup)
5. [Running the Application](#running-the-application)
6. [User Guide](#user-guide)
7. [Configuration & Environment Variables](#configuration--environment-variables)
8. [Common Errors and Troubleshooting](#common-errors-and-troubleshooting)
9. [Known Limitations](#known-limitations)
10. [Project Structure](#project-structure)

---

## What Problem It Solves

Traditional academic searches often return hundreds of results based only on shared keywords in titles or introductions—including papers whose main contribution is completely unrelated. PazhouheshYar prioritizes **content accuracy over result count**:

- It expands a single research topic into cross-lingual (Persian and English) academic queries and conceptual synonyms.
- It reads full-text sections of free PDFs when available (and falls back transparently to abstracts when full text is restricted).
- It hides match percentages and rejects unrelated papers rather than padding the list. If no paper genuinely matches, an empty result state is displayed.

---

## Key Features

- **Multi-Source Academic Search**: Search multiple scientific sources at once using only domain names (no complex URLs required):
  - **Direct public API connectors**: `arxiv.org`, `pubmed.ncbi.nlm.nih.gov`, `europepmc.org`
  - **OpenAlex index (with Crossref fallback)**: `ieeexplore.ieee.org`, `springer.com`, `sciencedirect.com`, `sid.ir`, plus recognized publishers such as `acm.org`, `wiley.com`, `nature.com`, `mdpi.com`, `frontiersin.org`, `plos.org`, `civilica.com`, and `magiran.com`
  - **Custom domains**: Add and validate your own academic domains from the search form or the Sources Manager.
- **Full-Text PDF Extraction with Safe Fallback**: Downloads freely accessible PDFs (up to 14 MB), validates them with the `%PDF-` header (skipping paywall/HTML pages), extracts text across key sections (abstract/introduction, methodology, experiments/results, discussion/conclusion), and labels each result clearly as either **Full Text Analyzed** (`بررسی‌شده بر اساس متن کامل`) or **Abstract Only** (`بررسی‌شده بر اساس چکیده`).
- **Cross-Lingual Semantic Relevance Filtering**: Compares Persian and English topics and papers by meaning using the server-side Gemini API (`gemini-3.5-flash-lite`), producing a short qualitative Persian rationale for each accepted paper without showing numeric percentage scores.
- **Three Strictness Levels**: Choose between **Balanced** (`دقیق متعادل`), **Strict** (`سخت‌گیرانه`, default), and **Very Strict** (`بسیار سخت‌گیرانه`).
- **Multi-Signal Duplicate Removal**: Detects duplicates across sources using DOI, normalized Persian/Latin title equality, title token similarity, publication year proximity, and author overlap. Merged entries keep all discovered source links and prefer full-text-analyzed copies.
- **Live Streaming Progress**: Shows per-source status (pending, running, completed, warning, unreachable), extracted counts, discovered concepts, and an execution log while the search runs. A failure in one source does not stop the others.
- **Persistent Local History**: Automatically saves search topics, settings, source statuses, and verified papers to `data/research_store.json` so data persists across restarts.
- **Excel and CSV Export**:
  - **Excel (`.xlsx`)**: Right-to-left workbook with two sheets—verified papers (with clickable article and PDF hyperlinks) and analytical notes/DOIs.
  - **CSV (`.csv`)**: Exported with UTF-8 BOM for proper Persian display in Microsoft Excel and formula-injection sanitization.
- **Quality Evaluation Lab (`ارزیابی دقت`)**: Runs 8 built-in, manually labeled Persian/English benchmark scenarios (direct match, synonym match, deceptive introduction-only mention, unrelated domain, cross-lingual matching, and review paper) and reports **TP, TN, FP, FN, Precision, Recall, and F1**.
- **Built-in Safeguards**: Validates external domains and URLs to block private/internal network targets, keeps API keys strictly server-side, sanitizes CSV exports against formula injection, and verifies all links use `http:` or `https:`.

---

## Prerequisites

- **Node.js**: Version 22 or newer is recommended. (The project does not declare an `engines` field in `package.json`; it has been verified with **Node.js `v22.24.0`** and **npm `10.9.9`**. Running `npm start` executes `node server.ts` directly, which relies on Node.js 22+ TypeScript support.)
- **npm** (included with Node.js) — a `bun.lock` file is also present if you use Bun, though all documented commands below use standard npm scripts.
- **Google Gemini API Key** (`GEMINI_API_KEY`): Required for server-side query expansion, cross-lingual semantic verification, and the Quality Evaluation Lab.
- **Internet Connection**: Required to query public academic APIs, download open-access PDFs, load Google Fonts (`Vazirmatn`, `IBM Plex Mono`), and call the Gemini API.

---

## Installation and Setup

1. **Navigate to the project root folder** (where `package.json` is located).

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Create a `.env` file from the provided example**:

   On macOS/Linux (or Git Bash on Windows):
   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```

4. **Configure your Gemini API key** inside `.env`:
   ```env
   GEMINI_API_KEY="YOUR_ACTUAL_GEMINI_API_KEY"
   ```
   > Never commit your `.env` file or share your API key publicly. `.env*` files (except `.env.example`) are ignored by `.gitignore`.

   If you are running this project inside Google AI Studio, configure `GEMINI_API_KEY` via **Settings > Secrets** instead of editing `.env` manually.

---

## Running the Application

### Development Mode (recommended for local use)
Starts the Express backend API and Vite frontend together on port `3000`:
```bash
npm run dev
```
Open your browser at: `http://localhost:3000`

### Production Build and Start
1. Build the frontend assets into `dist/`:
   ```bash
   npm run build
   ```
2. Start the server in production mode:

   On macOS/Linux (or Git Bash):
   ```bash
   NODE_ENV=production npm start
   ```

   On Windows PowerShell:
   ```powershell
   $env:NODE_ENV="production"; npm start
   ```
Open your browser at: `http://localhost:3000`

### Other Available Scripts
| Command | Action |
| :--- | :--- |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`). |
| `npm run preview` | Previews the built static frontend via Vite (does not start the `/api/*` backend server). |
| `npm run clean` | Removes `dist` and `server.js` using `rm -rf` (POSIX/Git Bash; delete `dist` manually on Windows CMD/PowerShell). |

---

## User Guide

The application interface is entirely in **Persian (RTL)** and organized into six main sections accessible from the top navigation bar.

### 1. Home (`صفحه اصلی`)
Displays an overview of the research workflow, counts of active sources and saved searches, quick access to the Quality Evaluation Lab, and your most recent searches.

### 2. New Search (`جست‌وجوی جدید`)
Follow the three-step form:
1. **Select Sources (`۱. معرفی منابع علمی`)**: Check the scientific databases you want to search. To add an unlisted domain for the current search, type the domain (for example, `nature.com` or `mdpi.com`) and click **Add Domain (`افزودن دامنه`)**.
2. **Define Your Topic (`۲. معرفی موضوع پژوهش`)**: Enter one research topic per search:
   - **Title** (`عنوان موضوع پژوهش`): 3–300 characters, Persian or English.
   - **Description** (`توضیحات تکمیلی و محدوده علمی`): 10–2000 characters explaining the problem, methods, or domain scope so irrelevant papers are filtered out.
   - You can click **Insert Sample Topic (`درج موضوع نمونه`)** to try a built-in example.
3. **Configure Filters (`۳. تنظیمات و فیلترهای جست‌وجو`)**:
   - **Language**: Persian & English (`فارسی و انگلیسی`), English only (`فقط انگلیسی`), or Persian only (`فقط فارسی`).
   - **Publication Year Range** (optional, Gregorian): Between `1950` and `2030`.
   - **Article Types**: Journal (`پژوهشی`), Review (`مروری`), Conference (`کنفرانسی`), Case Study (`مطالعه موردی`), Preprint (`پیش‌چاپ`).
   - **Strictness Level**: Balanced, Strict (default), or Very Strict.
   - **Full-Text PDF Extraction**: Checked by default. Uncheck to evaluate abstracts only for faster runs.
   - **Max Candidates per Source**: Select `6`, `10`, `14`, or `18` from the interface (the backend API accepts `5`–`20`).

Click **Start Search & Content Analysis (`شروع جست‌وجو و تحلیل محتوا`)**. A live progress panel will display updates for each source, discovered equivalent concepts, and an execution log. You can cancel an active run at any time with **Stop Search (`توقف جست‌وجو`)**.

#### Example Input
- **Title**: `Application of Deep Learning in Medical Image Processing`
- **Description**: `مقالات مرتبط با استفاده از شبکه‌های عصبی عمیق برای تحلیل تصاویر پزشکی، تشخیص بیماری‌ها و پردازش تصاویر MRI و CT.`
- **Sources**: `arxiv.org`, `pubmed.ncbi.nlm.nih.gov`
- **Strictness**: Strict

#### Example Output (per verified paper)
Each accepted paper shows:
- Analysis basis (`بررسی‌شده بر اساس متن کامل` or `بررسی‌شده بر اساس چکیده`), article type, language, and publication year
- Full title (linked to the article page), authors, source(s), venue, and DOI (when available)
- Qualitative Persian rationale explaining why its content matches your topic
- Extracted sections and page count (for full-text-analyzed papers)
- Buttons for **Article Page (`صفحه مقاله`)**, **Download PDF (`دریافت PDF`)** (when freely available), and **Read Abstract (`مطالعه چکیده`)**

From the Results page, you can filter by **All**, **Full Text**, or **Abstract Only**, inspect per-source run details, and download **Excel (`.xlsx`)** or **CSV (`.csv`)** reports.

### 3. History (`تاریخچه`)
Lists all saved searches with date, verified count, full-text count, strictness level, and searched domains. From here you can reopen results, export Excel or CSV directly, delete an individual record, or clear the entire history (with inline confirmation).

### 4. Sources Manager (`مدیریت منابع`)
Manage your persistent list of scientific sources:
- Add a new domain with an optional display label and note.
- Toggle whether each source is enabled by default on the New Search page.
- Delete sources you no longer need.

**Default sources seeded on first run:**
| Domain | Label | Default State | Retrieval Method |
| :--- | :--- | :--- | :--- |
| `arxiv.org` | arXiv | Enabled | arXiv Public Atom API |
| `pubmed.ncbi.nlm.nih.gov` | PubMed | Enabled | NCBI PubMed E-utilities API |
| `europepmc.org` | Europe PMC | Enabled | Europe PMC REST API |
| `ieeexplore.ieee.org` | IEEE Xplore | Enabled | OpenAlex (+ Crossref fallback) |
| `springer.com` | Springer | Enabled | OpenAlex (+ Crossref fallback) |
| `sciencedirect.com` | ScienceDirect | Disabled | OpenAlex (+ Crossref fallback) |
| `sid.ir` | SID (مقالات فارسی) | Disabled | OpenAlex (+ Crossref fallback) |

### 5. Evaluation Lab (`ارزیابی دقت`)
Select a strictness level and click **Run Evaluation (`اجرای آزمون ارزیابی`)** to test the semantic evaluator against 8 pre-labeled Persian and English scenarios. The app calculates **Precision**, **Recall**, **F1**, and the confusion counts (**TP**, **TN**, **FP**, **FN**), alongside a case-by-case table showing each expected label, system decision, and explanation.

### 6. Settings (`تنظیمات`)
Save your preferred defaults for language, strictness level, full-text PDF extraction, and maximum candidates per source. Settings persist in `data/research_store.json`.

---

## Configuration & Environment Variables

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes | None | Google Gemini API key used **server-side only** by `server/semanticEngine.ts` (model: `gemini-3.5-flash-lite`). Obtain one from Google AI Studio. |
| `PORT` | No | `3000` | Port on which the Express server listens (`0.0.0.0`). |
| `NODE_ENV` | No | Development | Set to `production` to serve built static files from `dist/` instead of Vite dev middleware. |
| `DISABLE_HMR` | No | Unset | Read by `vite.config.ts`; set to `true` to disable Vite HMR and file watching. |
| `APP_URL` | No | None | Listed in `.env.example` for hosted environments (e.g., AI Studio); not read directly by the app's source code. |

### Where Data Is Stored
All application data is stored locally in:
- `data/research_store.json` (created automatically on first launch; stores sources, search history, default settings, and up to the 20 latest evaluation reports).

---

## Common Errors and Troubleshooting

| Error / Issue | Cause | How to Fix |
| :--- | :--- | :--- |
| Missing or invalid API key message (`کلید دسترسی سرویس تحلیل معنایی...`) | `GEMINI_API_KEY` is unset, empty, or rejected (HTTP 401/403). | Add a valid key to `.env` (local) or **Settings > Secrets** (hosted) and restart the server. |
| Rate limit / quota error (`429`) | The Gemini API free-tier daily or per-minute limit has been reached. | Wait for the quota window to reset, reduce **Max Candidates per Source**, or use a key with higher quota. |
| Stream interrupted / `Error in input stream` | Network drop, proxy timeout, or stalled upstream request during a search. | Check your internet connection, retry with fewer sources/candidates, or disable full-text PDF downloads temporarily. |
| A source shows **Unreachable** (`غیرقابل دسترس`) | Temporary outage, rate limit, or network block on that external API. | Other selected sources continue normally. Verify your internet connection and re-run later. |
| Invalid domain error | Input is empty, an IP address, `localhost`/internal address, or malformed hostname. | Enter a public domain name only (e.g., `springer.com` or `arxiv.org`). |
| PDF could not be extracted | The link returned a paywall/HTML page (missing `%PDF-`), exceeded 14 MB, timed out (13s), or is a scanned image PDF. | Expected behavior—the system automatically falls back to abstract-only analysis and still keeps the article page link. |
| Zero results returned | No retrieved papers met the strict semantic relevance rules (or filters were too narrow). | Refine your topic description, broaden the year range, enable additional sources, or switch strictness from Very Strict to Strict/Balanced. |
| `npm start` fails on older Node.js | Node.js versions older than 22 do not execute `.ts` files natively with `node server.ts`. | Upgrade to Node.js 22+, or run the app with `npm run dev` (which uses `tsx`). |
| `npm run clean` fails on Windows CMD/PowerShell | `rm -rf` is a Unix command. | Run inside Git Bash/WSL, or manually delete the `dist` folder. |
| Port `3000` already in use | Another process is listening on port `3000`. | Stop the conflicting process or start with another port, e.g., `PORT=3001 npm run dev`. |

---

## Known Limitations

- **Web application only**: There is no standalone Windows `.exe` installer, Python/PySide6 desktop UI, or SQLite database in this repository.
- **Cloud AI dependency**: Semantic analysis and query expansion require an active internet connection and `GEMINI_API_KEY` (calling `gemini-3.5-flash-lite`). Offline/local open-source embedding models (such as Sentence-Transformers) are not implemented here.
- **Persian-only UI**: The web interface is strictly Persian (RTL); an English UI toggle is not implemented.
- **Publisher access restrictions**: Sites like `ieeexplore.ieee.org`, `springer.com`, `sciencedirect.com`, `sid.ir`, and `civilica.com` are searched through free public metadata indexes (OpenAlex and Crossref fallback). The app does not scrape restricted pages, solve CAPTCHAs, or bypass paywalls/authentication, so full-text PDFs are only available for open-access copies.
- **No OCR for scanned PDFs**: PDFs without selectable text fall back to abstract-only analysis.
- **Candidate analysis cap**: After deduplication and preliminary concept ranking, at most **32** candidate papers per search undergo deep PDF extraction and semantic verification (processed in batches of 8).
- **Single-user local JSON storage**: Data is saved in `data/research_store.json` without user accounts, authentication, or multi-user cloud synchronization. Note that `data/` is not currently listed in `.gitignore`.
- **Fixed evaluation benchmark set**: The Evaluation Lab runs 8 built-in labeled scenarios; adding custom benchmark cases through the UI is not currently supported.
- **No built-in automated test script**: `package.json` does not define an `npm test` script.
- **No browser automation (Playwright)**: JavaScript-heavy dynamic sites without public APIs are not scraped.

---

## Project Structure

```text
.
├── .env.example                 # Template for environment variables
├── index.html                   # Persian RTL HTML entry point and fonts
├── package.json                 # Dependencies and npm scripts
├── server.ts                    # Express server, API routes, SSE stream, and Vite integration
├── shared/
│   └── types.ts                 # Shared TypeScript interfaces for client and server
├── server/
│   ├── connectors/              # arXiv, PubMed, Europe PMC, OpenAlex, and Crossref connectors
│   ├── deduplicator.ts          # Multi-signal duplicate detection and merging
│   ├── evaluator.ts             # Built-in 8-case Precision / Recall / F1 benchmark lab
│   ├── exportManager.ts         # RTL Excel (.xlsx) and UTF-8 BOM CSV exporters
│   ├── pdfExtractor.ts          # Safe PDF download, %PDF- validation, and section sampling
│   ├── searchOrchestrator.ts    # End-to-end streaming search pipeline
│   ├── security.ts              # Domain normalization, SSRF-safe fetching, and CSV sanitization
│   ├── semanticEngine.ts        # Server-side Gemini API query expansion and relevance evaluation
│   └── storage.ts               # Atomic JSON persistence (data/research_store.json)
└── src/
    ├── App.tsx                  # Main application layout and page routing
    ├── index.css                # Tailwind v4 configuration and Vazirmatn font setup
    ├── lib/                     # Typed API client (with SSE parsing) and Persian UI labels
    └── components/              # Home, Search, Results, History, Sources, Evaluation, Settings, TopNav
```
