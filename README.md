# DocMind

> **Find anything. Even if you forgot its name.**

DocMind is an intelligent document discovery, understanding, organization, renaming, and duplicate-detection application. It solves the fundamental problem of poorly named files (e.g. `doc7327839.pdf`, `scan92831.pdf`) by understanding document contents, extracting text, OCR, entities, and semantic meaning.

---

## 1. Single Root Directory Architecture (Vercel-Ready)

The project is structured as a **single, unified root directory** application built with Next.js 14 and React 18, ready for zero-configuration deployment to **Vercel**:

```text
DocMind/
├── app/                         # Next.js App Router (Upload, Search, Rename, Duplicates, Sort, Settings)
│   ├── api/                     # Serverless Route Handlers (works 100% on Vercel without external servers)
│   │   ├── web/upload/          # Document upload & semantic text extraction
│   │   ├── search/              # Hybrid content & keyword retrieval
│   │   ├── rename/              # Intelligent content-based renaming
│   │   ├── duplicates/          # SHA-256 exact & near duplicate detector
│   │   ├── sort/                # Taxonomy folder organizer with Undo
│   │   ├── status/              # Health & indexing status
│   │   └── locations/           # Location management
│   ├── layout.tsx               # Root layout with responsive viewports & theme provider
│   └── page.tsx                 # Main unified application container
├── components/                  # Responsive UI modules & Swiss editorial desk illustrations
│   ├── UploadPage.tsx           # Web UI home screen: Drag & Drop files and folders
│   ├── SearchPage.tsx           # Full local PC / drive semantic content search
│   ├── DownloadAppWindow.tsx    # Native app download window (.exe, .apk, .dmg)
│   ├── RenamePage.tsx           # Content-based batch renaming
│   ├── DuplicatesPage.tsx       # SHA-256 duplicate stacks & disk recovery
│   ├── SortPage.tsx             # Interactive taxonomy tree preview
│   └── SettingsPage.tsx         # Locations & Light/Dark theme configuration
├── lib/                         # Shared session store & document analyzer
├── public/                      # Static assets & installer downloads
│   └── downloads/
│       ├── DocMind-Setup.exe    # Windows Installer (adds to Start Menu, Desktop, Installed Apps)
│       └── DocMind.apk          # Mobile / Android setup package
├── services/intelligence/       # Python offline intelligence engine for local desktop mode
├── launcher.py                  # Standalone desktop runner (Zero Terminal Window)
├── installer.py                 # Windows Tkinter GUI installer & Add/Remove Programs registrar
├── DocMind-Setup.exe            # Pre-compiled Windows installer
├── package.json                 # Unified root package.json with dev/build/start scripts
└── tests/                       # Automated unit tests
```

---

## 2. Deploying to Vercel

DocMind is designed for zero-config Vercel deployment:

1. Push this repository to **GitHub**.
2. Go to **Vercel Dashboard** &rarr; **Add New Project** &rarr; Select `DocMind`.
3. Vercel automatically detects **Next.js**:
   - **Framework Preset**: Next.js
   - **Root Directory**: `./` (Default root)
   - **Build Command**: `next build`
   - **Output Directory**: `.next`
4. Click **Deploy**.

**On Vercel:**
- The default view is the **Web UI** with the **Drag & Drop Upload** home screen.
- Users can drag and drop files and folders to analyze, extract content, search, rename, find duplicates, and sort them.
- In the navigation bar, clicking **Search** displays the **Get DocMind Desktop** window explaining the native local PC search capability and providing direct download of `DocMind-Setup.exe` and `DocMind.apk`.

---

## 3. Local Development & Desktop Commands

All commands run directly from the root `DocMind` directory:

### A. Run Web Development Server
```bash
npm run dev
```
> Starts the development server at [http://localhost:3000](http://localhost:3000).  
> Default view: **Web UI** with Drag & Drop Upload home screen.

### B. Launch Native Desktop App
```bash
npm run desktop
```
> Or directly run `python launcher.py` or `DocMind.exe`.  
> Opens DocMind in desktop mode (`?mode=desktop`) with authorized local drive search and **zero terminal windows**.

### C. Run the Windows Installer
```bash
npm run installer
```
> Or double-click `DocMind-Setup.exe`:
> - Installs DocMind into `%LOCALAPPDATA%\Programs\DocMind`
> - Adds DocMind to **Windows Start Menu**
> - Adds DocMind to **Desktop**
> - Registers in **Windows Settings > Installed Apps / Add or Remove Programs** with one-click uninstaller.

### D. Run Automated Test Suite
```bash
npm test
```
> Runs the complete automated test suite against isolated temporary test documents.

---

## 4. Design & Product Principles

1. **Not a Chatbot**: No chatbot avatars, no robot icons, no fake AI thinking animations. Designed with clean Swiss editorial file management aesthetics.
2. **Device Responsive**: Fluid layout adapting across mobile smartphones (sticky top header, drawer, and bottom navigation bar), tablets, and desktop workstations.
3. **Zero Hardcoded Demo Data**: Starts 100% clean with empty states until files are uploaded or indexed.
4. **Theme Support**: **Light Theme** (white background) and **Dark Theme** selectable inside **Settings > General**.
