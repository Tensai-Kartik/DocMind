# DocMind

> **Find anything. Even if you forgot its name.**

DocMind is an intelligent, privacy-first **document discovery, understanding, renaming, deduplication, organization, and AI summarization** platform available as both a **Web App (Vercel-ready)** and a **Native Windows Desktop App**.

Instead of relying on filenames like `doc123.pdf`, `scan92831.pdf`, or `IMG_8293.png`, DocMind inspects the **actual document content**—combining text extraction, visual reading order, OCR, structural entity detection, dense vector embeddings, and an optional rate-limited Gemini Cloud AI verification layer.

---

## Key Features

- **Drag & Drop Web Workspace & Local Drive Indexing**
  - *Web Mode:* Upload files or entire folders to analyze, search, rename, deduplicate, organize, and export ZIP archives directly in the browser.
  - *Desktop Mode (`?mode=desktop`):* Connect local folders/drives with OS/cache folder pruning, real-time progress counters, instant stop-scan control, and background file watching (`watchdog`).
- **Hybrid Semantic + Lexical Search**
  - Combines dense 384-D vector similarity (`all-MiniLM-L6-v2`), BM25 lexical matching (SQLite FTS5 with Porter stemming), substring fallback, and structured metadata boosts.
  - Filter results by document type (**All**, **PDF**, **Word**, **Slides**, **Sheets/CSV**, **Images**, **Text/MD**).
  - Every result includes an **explainability rationale** showing why it matched.
- **Intelligent Content-Based Renaming**
  - Preserves already well-named files and fixes cryptic filenames using structured evidence.
  - Full academic **PYQ nomenclature** support: `{Subject}_{SemN}_{Winter/Summer}_{Regular/Supplementary}_{Year}_Question_Paper.pdf`.
  - Inline custom filename editing, confidence scoring, collision detection, and batch apply / ZIP export.
- **Exact & Near Duplicate Detection**
  - Exact duplicates grouped by streaming **SHA-256** hash with recoverable disk-space calculations.
  - Near duplicates identified by semantic/metadata similarity.
- **Automated Taxonomy Sorting (with Undo)**
  - Organizes files into categories/subcategories (Academic, Professional, Certificates, Identity & Personal, Financial, Books & Literature, Visual Assets, Legal, Media, Other) with file-type filter pills.
  - Desktop moves are recorded in `sort_history` for safe rollback.
- **Summarizer & Audit Trail + Per-Document AI Summary**
  - Dedicated **Summarizer** section below **Sort** displaying KPI metrics (processed, renamed, sorted, duplicates cleared), a chronological operations audit log, and an interactive document library.
  - Click **AI Summary** beside **View / Preview** on any document to generate a structured summary (executive overview, key takeaways, document-specific insights, reading time, copy & Markdown export).
- **In-App Document Viewer Modal**
  - Centered viewport portal modal (`createPortal` to `document.body`) with locked background scrolling and `Escape` to close—supports inline PDF, image, video/audio range streaming, and extracted text views.
- **Cloud AI Booster (Tier 2 Verification)**
  - Local-first pipeline: `Local Extraction → Structured Evidence → Confidence Check → Gemini Verification (only when uncertain or scanned)`.
  - API key stays strictly server-side in `GEMINI_API_KEY` (never exposed in client JS or bundled into desktop installers).
  - Protected by a sliding-window rate limiter on `/api/cloud/verify` and `/api/cloud/summarize`.
- **Native Windows Desktop App**
  - Runs in a dedicated **WebView2 (`pywebview`)** window titled **DocMind** with no browser tabs or popup terminals, and cleanly terminates its local FastAPI backend on close.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend / Web Framework** | Next.js 14 (App Router), React 18, TypeScript 5, Tailwind CSS 3, Lucide Icons |
| **Web Serverless APIs** | Next.js Route Handlers (`app/api/**`), `pdf-parse`, `mammoth`, `xlsx`, `jszip` |
| **Web Local Embeddings** | `@xenova/transformers` (`Xenova/all-MiniLM-L6-v2`, 384-D ONNX CPU vectors) |
| **Desktop Intelligence Backend** | Python 3.10–3.13, FastAPI, Uvicorn, SQLite3 + FTS5, `watchdog` |
| **Desktop Extraction & OCR** | PyMuPDF (`pymupdf`), `python-docx`, `python-pptx`, `openpyxl`, Pillow, OCR engine |
| **Desktop Embeddings** | `sentence-transformers` (`all-MiniLM-L6-v2`, 384-D NumPy vector store) |
| **Optional Cloud AI (Tier 2)** | Google Gemini REST API (strictly via server-side `GEMINI_API_KEY`) |
| **Desktop Packaging** | `pywebview` (WebView2), PyInstaller (`DocMind.exe` & `DocMind-Setup.exe`), Tkinter GUI installer |

---

## Project Structure

```text
DocMind/
├── app/
│   ├── api/
│   │   ├── activity/            # Audit trail history & KPI stats endpoints
│   │   ├── cloud/
│   │   │   ├── verify/          # Rate-limited Gemini verification proxy (Option 1)
│   │   │   └── summarize/       # Rate-limited Gemini per-document summary API
│   │   ├── download/            # Inline file preview/range-streaming & ZIP exports
│   │   ├── duplicates/          # Exact (SHA-256) & near duplicate endpoints
│   │   ├── locations/           # Connected folder CRUD (Desktop)
│   │   ├── rename/              # Rename candidate generation & apply
│   │   ├── scan/                # Trigger scan, live progress, & instant stop
│   │   ├── search/              # Hybrid semantic + lexical + extension filter search
│   │   ├── settings/            # Persistent preferences (strips sensitive keys)
│   │   ├── sort/                # Taxonomy preview, apply, & undo
│   │   ├── status/              # System health & index counters
│   │   └── web/upload/          # Multipart upload, multi-signal extraction & Tier 2 boost
│   ├── globals.css              # Tailwind styles & portal-safe animations
│   ├── layout.tsx               # Root layout, metadata & ThemeProvider
│   └── page.tsx                 # Unified Web / Desktop SPA shell
├── components/
│   ├── Sidebar.tsx              # Navigation rail (Upload, Search, Rename, Duplicates, Sort, Summarizer, Settings)
│   ├── UploadPage.tsx           # Web drag-and-drop analysis hub & deep content search
│   ├── SearchPage.tsx           # Hybrid search UI with mode toggle & doc-type filter pills
│   ├── RenamePage.tsx           # Batch rename review with inline edits & confidence badges
│   ├── DuplicatesPage.tsx       # Exact stacks & near-duplicate pair review
│   ├── SortPage.tsx             # Interactive category tree with doc-type filters
│   ├── SummarizerPage.tsx       # Operations KPIs, audit trail & AI summarizer library
│   ├── DocumentViewerModal.tsx  # Centered portal modal with locked background scroll
│   ├── DocumentSummaryModal.tsx # Gemini AI structured summary modal with Markdown export
│   ├── DownloadAppWindow.tsx    # Native app download prompt for Web users
│   ├── SettingsPage.tsx         # Locations, live scan progress, Cloud AI Booster toggle & theme
│   └── illustrations/           # Editorial desk SVG illustrations
├── context/
│   └── ThemeContext.tsx         # Light / Dark theme provider
├── lib/
│   ├── cloudBooster.ts          # Gemini multi-modal verification engine
│   ├── evidenceExtractor.ts     # Structured evidence, heading & PYQ metadata extraction
│   ├── extractPdf.py            # PyMuPDF helper (sort=True visual reading order + Page-1 PNG)
│   ├── extractPptx.py           # Slide text & title/subtitle extractor
│   ├── fileStorage.ts           # Ephemeral temp file store (`os.tmpdir()`)
│   ├── localEmbeddings.ts       # ONNX Transformers.js 384-D embeddings + cosine similarity
│   ├── rateLimiter.ts           # Sliding-window per-IP rate limiter
│   └── sessionStore.ts          # In-memory web session & document analysis store
├── services/intelligence/       # Offline Python FastAPI desktop backend
│   ├── config.py                # Paths, weights, supported extensions
│   ├── db/database.py           # SQLite schema, FTS5 index, sort & activity audit history
│   ├── duplicates/              # Exact SHA-256 & near-duplicate detectors
│   ├── embeddings/              # Local vector store & semantic search
│   ├── evaluation/              # Retrieval benchmark suite (Precision@K, MRR, nDCG)
│   ├── extraction/              # PDF, DOCX, PPTX, XLSX, text & image/OCR pipeline
│   ├── indexer.py               # Incremental scanner with OS pruning & instant stop
│   ├── main.py                  # FastAPI server & static desktop bundle mount
│   ├── rename/engine.py         # Canonical filename generation & safe disk renames
│   ├── search/                  # Query parser, hybrid fusion & explainability
│   ├── sorting/organizer.py     # Folder move planner, executor & undo
│   ├── understanding/           # Rule + entity document classification
│   ├── watcher/file_watcher.py  # Background directory watcher
│   └── web_processing/          # Temp upload session lifecycle
├── scripts/build_desktop.py     # Builds static client + DocMind.exe + DocMind-Setup.exe
├── launcher.py                  # Native WebView2 window launcher (silent backend)
├── installer.py                 # Windows GUI installer & Add/Remove Programs registrar
├── public/downloads/DocMind.apk # Android package
├── docs/research.md             # Hybrid retrieval research report
└── tests/test_docmind.py        # Automated Python unit tests
```

---

## Deploying to Vercel

1. Push this repository to **GitHub**.
2. Go to **Vercel Dashboard** → **Add New Project** → select `DocMind`.
3. Vercel automatically detects **Next.js** (root `./`, build command `next build`).
4. Under **Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` — *(Optional)* enables Tier 2 Cloud AI Booster verification and Gemini-powered document summaries.
5. Click **Deploy**.

> **Notes for Vercel Serverless:**
> - Python isn't installed in Vercel's Node.js runtime, so PDF extraction automatically falls back to `pdf-parse` (and Gemini vision when `GEMINI_API_KEY` is configured). Full PPTX/OCR local indexing runs in the Desktop app.
> - Uploaded web session files are stored in memory and `/tmp`, which are ephemeral across serverless cold starts.
> - `DocMind-Setup.exe` is excluded from Git by `.gitignore` and served directly from [GitHub Releases (`v1.0.0`)](https://github.com/Tensai-Kartik/DocMind/releases/download/v1.0.0/DocMind-Setup.exe). You can override it anytime via `NEXT_PUBLIC_WINDOWS_INSTALLER_URL` in Vercel.
> - `lib/rateLimiter.ts` enforces per-instance sliding-window quotas; for strict global limits across regions, back it with Upstash Redis / Vercel KV.

---

## Local Development & Desktop Commands

### Web Development Server
```bash
npm install
npm run dev
```
Starts at [http://localhost:3000](http://localhost:3000) in **Web Mode**. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` to enable Gemini features locally.

### Production Build & Type Check
```bash
npx tsc --noEmit
npm run build
npm start
```

### Run Native Desktop App (Dev)
```bash
npm run desktop
```
Runs `launcher.py` with the local FastAPI engine (`http://127.0.0.1:8000/?mode=desktop`) inside a native WebView2 window. Set `DOCMIND_DEBUG=1` to view backend console output.

### Build Windows Installer
```bash
python scripts/build_desktop.py
```
Exports the static UI (`client/out`), compiles `DocMind.exe` (no console) and `DocMind-Setup.exe` via PyInstaller **without bundling `.env.local` or API keys**, copies binaries to `public/downloads/`, and silently syncs `%LOCALAPPDATA%\Programs\DocMind`.

### Run Automated Tests
```bash
npm test
```

---

## Security & Privacy

- `.env*.local`, `data/`, `*.db`, `*.exe`, `client/out/`, and build artifacts are excluded via `.gitignore`.
- No API keys are hardcoded in source code, exposed in `GET/POST /api/settings`, or bundled inside desktop executables.
- Original files are never modified without explicit user confirmation (batch rename, duplicate delete, and sort moves are previewed first and audited).
