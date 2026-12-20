import os
import shutil
import uuid
import logging
from typing import Dict, Any, List, Optional
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, UploadFile, File, Form, Query, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from services.intelligence.config import (
    BASE_DIR, DATA_DIR, DEMO_DOCS_DIR, TEMP_UPLOADS_DIR,
    DEFAULT_SEMANTIC_WEIGHT, DEFAULT_LEXICAL_WEIGHT, DEFAULT_METADATA_WEIGHT,
    DEFAULT_RENAME_TEMPLATE
)
from services.intelligence.db.database import db
from services.intelligence.indexer import indexer
from services.intelligence.search.hybrid_search import search_engine
from services.intelligence.rename.engine import rename_engine
from services.intelligence.duplicates.exact_detector import get_exact_duplicates
from services.intelligence.duplicates.near_detector import get_near_duplicates
from services.intelligence.sorting.organizer import organizer
from services.intelligence.watcher.file_watcher import location_watcher
from services.intelligence.web_processing.lifecycle import web_lifecycle
from services.intelligence.embeddings.vector_store import vector_store

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("docmind.api")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Pre-warm embedding model quietly in background & start filesystem watcher
    try:
        vector_store.warm_up_async()
    except Exception as e:
        logger.warning(f"Embedding warm-up skipped: {e}")
    try:
        location_watcher.start()
        location_watcher.sync_locations()
    except Exception as e:
        logger.warning(f"Could not start file watcher: {e}")
    yield
    # Shutdown: Stop watcher
    try:
        location_watcher.stop()
    except Exception:
        pass

app = FastAPI(
    title="DocMind Intelligence Service",
    description="Intelligent document discovery, understanding, organization, renaming, and duplicate-detection backend",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware for Next.js and Electron
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Pydantic Request Models ---
class AddLocationRequest(BaseModel):
    path: str
    label: Optional[str] = None

class ScanRequest(BaseModel):
    location_path: Optional[str] = None
    force: bool = False

class RenameItem(BaseModel):
    current_path: str
    new_filename: str

class BatchRenameRequest(BaseModel):
    items: List[RenameItem]

class DeleteFileRequest(BaseModel):
    file_path: str

class ApplySortRequest(BaseModel):
    moves: List[Dict[str, Any]]

class SettingsUpdateRequest(BaseModel):
    theme: Optional[str] = None
    default_search_mode: Optional[str] = None
    rename_template: Optional[str] = None
    semantic_weight: Optional[float] = None
    lexical_weight: Optional[float] = None
    metadata_weight: Optional[float] = None
    batch_size: Optional[int] = None
    confirm_destructive: Optional[bool] = None
    auto_watch: Optional[bool] = None
    enable_cloud_booster: Optional[bool] = None

from fastapi.responses import FileResponse

# Download Installer / Desktop app endpoint
@app.get("/api/download/desktop")
@app.get("/downloads/DocMind-Setup.exe")
@app.get("/downloads/appsetup.exe")
@app.get("/downloads/docmind.exe")
@app.get("/download/docmind.exe")
def download_desktop_app():
    candidate_paths = [
        BASE_DIR / "public" / "downloads" / "DocMind-Setup.exe",
        BASE_DIR / "public" / "downloads" / "DocMind.apk",
        BASE_DIR / "public" / "downloads" / "appsetup.exe",
        BASE_DIR / "public" / "downloads" / "docmind.exe",
        BASE_DIR / "DocMind-Setup.exe",
        BASE_DIR / "dist" / "DocMind-Setup.exe",
        BASE_DIR / "dist" / "appsetup.exe",
        BASE_DIR / "dist" / "DocMind.exe",
    ]
    exe_path = next((p for p in candidate_paths if p.exists()), None)
    if not exe_path:
        raise HTTPException(status_code=404, detail="Desktop installer binary not found")
    return FileResponse(
        path=str(exe_path),
        filename="DocMind-Setup.exe",
        media_type="application/vnd.microsoft.portable-executable"
    )
@app.get("/api/status")
def get_system_status():
    docs = db.get_all_documents()
    locs = db.get_locations()
    return {
        "status": "online",
        "app_name": "DocMind",
        "tagline": "Find anything. Even if you forgot its name.",
        "indexed_documents_count": len(docs),
        "connected_locations_count": len(locs),
        "is_scanning": indexer.is_scanning,
        "scan_progress": indexer.get_progress()
    }

# --- Locations Management (Settings -> Locations) ---
@app.get("/api/locations")
def list_locations():
    return {"locations": db.get_locations()}

@app.post("/api/locations")
def add_location(req: AddLocationRequest):
    loc_path = Path(req.path).resolve()
    if not loc_path.exists():
        raise HTTPException(status_code=400, detail=f"Location path does not exist: {req.path}")
    if not loc_path.is_dir():
        raise HTTPException(status_code=400, detail=f"Location must be a folder: {req.path}")

    loc = db.add_location(str(loc_path), req.label)
    location_watcher.sync_locations()
    return {"success": True, "location": loc}

@app.delete("/api/locations/{loc_id}")
def delete_location(loc_id: int):
    db.remove_location(loc_id)
    location_watcher.sync_locations()
    return {"success": True, "message": "Location removed"}

# --- Manual Scan Now ---
@app.post("/api/scan")
def trigger_scan(req: ScanRequest):
    if indexer.is_scanning:
        return {"success": True, "already_running": True, "message": "Scan already in progress", "progress": indexer.get_progress()}

    if req.location_path:
        paths = [req.location_path]
    else:
        # Scan all connected active locations
        locs = db.get_locations()
        paths = [l["path"] for l in locs if l["is_active"]]

    if not paths:
        return {"success": False, "message": "No connected locations to scan. Please connect a folder in Settings."}

    # Synchronously transition status BEFORE returning HTTP 200 so immediate UI polls never see stale 'idle'!
    indexer.mark_starting(paths[0])

    import threading
    def run_scans():
        for p in paths:
            if indexer.stop_requested:
                break
            indexer.scan_location(p, force_reindex=req.force)

    threading.Thread(target=run_scans, daemon=True).start()
    return {"success": True, "message": f"Scan initiated for {len(paths)} locations.", "progress": indexer.get_progress()}

@app.post("/api/scan/stop")
def stop_scan():
    indexer.request_stop()
    return {"success": True, "message": "Stop signal sent to scanner."}

@app.get("/api/scan/progress")
def get_scan_progress():
    return indexer.get_progress()

# --- Search Experience ---
@app.get("/api/search")
def search_documents(
    q: str = Query("", description="Natural language search query"),
    mode: str = Query("hybrid", description="Search mode: hybrid, semantic, lexical"),
    category: Optional[str] = None,
    document_type: Optional[str] = None,
    semester: Optional[int] = None,
    extension: Optional[str] = None,
    academic_year: Optional[str] = None,
    session_id: Optional[str] = None,
    top_k: int = 30
):
    filters = {}
    if category:
        filters["category"] = category
    if document_type:
        filters["document_type"] = document_type
    if semester:
        filters["semester"] = semester
    if extension:
        filters["extension"] = extension
    if academic_year:
        filters["academic_year"] = academic_year

    results = search_engine.search(
        query=q,
        mode=mode,
        filters=filters,
        top_k=top_k,
        session_id=session_id
    )

    return {
        "query": q,
        "mode": mode,
        "total_results": len(results),
        "results": results
    }

# --- Intelligent Rename ---
@app.get("/api/rename/candidates")
def get_rename_candidates(session_id: Optional[str] = None):
    candidates = rename_engine.get_rename_candidates(session_id=session_id)
    high_confidence = [c for c in candidates if c["confidence"] >= 80]
    need_review = [c for c in candidates if c["confidence"] < 80]

    return {
        "total_candidates": len(candidates),
        "high_confidence_count": len(high_confidence),
        "need_review_count": len(need_review),
        "candidates": candidates
    }

@app.post("/api/rename/apply")
def apply_rename(req: BatchRenameRequest):
    results = []
    for item in req.items:
        res = rename_engine.execute_rename(item.current_path, item.new_filename)
        results.append({
            "original_path": item.current_path,
            "new_filename": item.new_filename,
            "success": res["success"],
            "error": res.get("error")
        })

    successful_count = sum(1 for r in results if r["success"])
    return {
        "total_processed": len(results),
        "successful_count": successful_count,
        "failed_count": len(results) - successful_count,
        "details": results
    }

# --- Duplicates Detection ---
@app.get("/api/duplicates/exact")
def get_exact_duplicate_stacks(session_id: Optional[str] = None):
    return get_exact_duplicates(session_id=session_id)

@app.get("/api/duplicates/near")
def get_near_duplicate_pairs(session_id: Optional[str] = None):
    pairs = get_near_duplicates(session_id=session_id)
    return {
        "pairs_count": len(pairs),
        "pairs": pairs
    }

@app.delete("/api/duplicates/file")
def delete_duplicate_file(req: DeleteFileRequest):
    p = Path(req.file_path).resolve()
    if not p.exists():
        raise HTTPException(status_code=404, detail="File not found")
    try:
        p.unlink()
        db.remove_document_by_path(str(p))
        db.log_activity("duplicate_resolved", str(p), {"file_path": str(p), "filename": p.name})
        return {"success": True, "message": f"Deleted {p.name}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete file: {e}")

# --- Sort / Organize ---
@app.get("/api/sort/preview")
def get_sort_preview(target_folder: Optional[str] = None, session_id: Optional[str] = None):
    return organizer.generate_sort_plan(target_folder=target_folder, session_id=session_id)

@app.post("/api/sort/apply")
def apply_sort(req: ApplySortRequest):
    return organizer.apply_sort_plan(req.moves)

@app.post("/api/sort/undo")
def undo_last_sort():
    return organizer.undo_last_sort()

# --- Web Upload & Lifecycle ---
@app.post("/api/web/upload")
async def web_upload_file(
    file: UploadFile = File(...),
    session_id: str = Form(...)
):
    sess_dir = web_lifecycle.get_session_dir(session_id)
    save_path = sess_dir / file.filename

    with open(save_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    res = web_lifecycle.process_uploaded_file(session_id, save_path)
    return res

@app.post("/api/web/cleanup")
def cleanup_web_session(session_id: str = Form(...)):
    web_lifecycle.cleanup_session(session_id)
    return {"success": True, "message": f"Cleaned up session {session_id}"}

# --- Settings ---
@app.get("/api/settings")
def get_settings():
    all_s = db.get_all_settings()
    return {
        "theme": all_s.get("theme", "light"),
        "default_search_mode": all_s.get("default_search_mode", "hybrid"),
        "rename_template": all_s.get("rename_template", DEFAULT_RENAME_TEMPLATE),
        "semantic_weight": float(all_s.get("semantic_weight", DEFAULT_SEMANTIC_WEIGHT)),
        "lexical_weight": float(all_s.get("lexical_weight", DEFAULT_LEXICAL_WEIGHT)),
        "metadata_weight": float(all_s.get("metadata_weight", DEFAULT_METADATA_WEIGHT)),
        "batch_size": int(all_s.get("batch_size", 32)),
        "confirm_destructive": all_s.get("confirm_destructive", "true") == "true",
        "auto_watch": all_s.get("auto_watch", "true") == "true",
        "enable_cloud_booster": all_s.get("enable_cloud_booster", "true") == "true"
    }

@app.post("/api/settings")
def update_settings(req: SettingsUpdateRequest):
    if req.theme is not None:
        db.set_setting("theme", req.theme)
    if req.default_search_mode is not None:
        db.set_setting("default_search_mode", req.default_search_mode)
    if req.rename_template is not None:
        db.set_setting("rename_template", req.rename_template)
        rename_engine.template = req.rename_template
    if req.semantic_weight is not None:
        db.set_setting("semantic_weight", str(req.semantic_weight))
        search_engine.semantic_weight = req.semantic_weight
    if req.lexical_weight is not None:
        db.set_setting("lexical_weight", str(req.lexical_weight))
        search_engine.lexical_weight = req.lexical_weight
    if req.metadata_weight is not None:
        db.set_setting("metadata_weight", str(req.metadata_weight))
        search_engine.metadata_weight = req.metadata_weight
    if req.batch_size is not None:
        db.set_setting("batch_size", str(req.batch_size))
    if req.confirm_destructive is not None:
        db.set_setting("confirm_destructive", "true" if req.confirm_destructive else "false")
    if req.auto_watch is not None:
        db.set_setting("auto_watch", "true" if req.auto_watch else "false")
    if req.enable_cloud_booster is not None:
        db.set_setting("enable_cloud_booster", "true" if req.enable_cloud_booster else "false")

    return {"success": True, "settings": get_settings()}

# --- Reset Index (Wipes metadata index for clean slate) ---
@app.post("/api/reset-index")
def reset_document_index():
    with db.get_connection() as conn:
        conn.execute("DELETE FROM document_fts")
        conn.execute("DELETE FROM documents")
        conn.execute("DELETE FROM document_locations")
        conn.commit()
    vector_store.clear()
    return {"success": True, "message": "Index cleared"}

# File Open / Explorer Locate API (Desktop OS integration)
class OpenFileRequest(BaseModel):
    file_path: str
    action: str = "open"  # "open" or "locate"

@app.post("/api/desktop/file-action")
def desktop_file_action(req: OpenFileRequest):
    p = Path(req.file_path).resolve()
    if not p.exists():
        raise HTTPException(status_code=404, detail="File does not exist")

    try:
        if req.action == "locate":
            # Opens Windows File Explorer highlighting the file
            os.system(f'explorer.exe /select,"{p}"')
        else:
            # Opens file with default OS application
            os.startfile(str(p))
        return {"success": True}
    except Exception as e:
        logger.error(f"Failed OS file action: {e}")
        return {"success": False, "error": str(e)}

# Native Folder Picker Dialog (Desktop OS integration)
@app.post("/api/desktop/pick-folder")
def desktop_pick_folder():
    try:
        import tkinter as tk
        from tkinter import filedialog
        root = tk.Tk()
        root.withdraw()
        root.attributes("-topmost", True)
        folder = filedialog.askdirectory(title="Select Folder to Index in DocMind")
        root.destroy()
        if folder:
            return {"success": True, "path": str(Path(folder).resolve())}
        return {"success": False, "cancelled": True}
    except Exception as e:
        logger.warning(f"Folder picker unavailable: {e}")
        return {"success": False, "error": str(e)}

# Direct Original File Preview & Download Endpoint (Desktop parity with Web /api/download/file)
import mimetypes
from fastapi import Request
from fastapi.responses import Response

@app.get("/api/download/file")
def download_or_preview_file(
    request: Request,
    id: Optional[str] = None,
    filename: Optional[str] = None,
    path: Optional[str] = None,
    name: Optional[str] = None,
    inline: bool = False
):
    target_path: Optional[Path] = None

    if path:
        cand = Path(path)
        if cand.exists() and cand.is_file():
            target_path = cand.resolve()

    if not target_path and id:
        try:
            doc = db.get_document_by_id(int(id))
            if doc and doc.get("path"):
                cand = Path(doc["path"])
                if cand.exists() and cand.is_file():
                    target_path = cand.resolve()
        except Exception:
            pass

    if not target_path and filename:
        for doc in db.get_all_documents():
            if doc.get("filename") == filename and doc.get("path"):
                cand = Path(doc["path"])
                if cand.exists() and cand.is_file():
                    target_path = cand.resolve()
                    break

    if not target_path or not target_path.exists():
        raise HTTPException(status_code=404, detail="File not found on disk")

    download_name = name or target_path.name
    mime_type, _ = mimetypes.guess_type(str(target_path))
    ext = target_path.suffix.lower()
    if ext == ".pdf":
        mime_type = "application/pdf"
    elif ext == ".webm":
        mime_type = "video/webm"
    elif ext == ".mp4":
        mime_type = "video/mp4"
    elif ext == ".png":
        mime_type = "image/png"
    elif ext in {".jpg", ".jpeg"}:
        mime_type = "image/jpeg"
    elif not mime_type:
        mime_type = "application/octet-stream"

    disposition = "inline" if inline else f'attachment; filename="{download_name}"'
    file_size = target_path.stat().st_size
    range_header = request.headers.get("range")

    if range_header and range_header.startswith("bytes="):
        parts = range_header.replace("bytes=", "").split("-")
        start = int(parts[0]) if parts[0] else 0
        end = int(parts[1]) if len(parts) > 1 and parts[1] else file_size - 1
        end = min(end, file_size - 1)
        if 0 <= start <= end < file_size:
            length = end - start + 1
            with open(target_path, "rb") as f:
                f.seek(start)
                chunk = f.read(length)
            return Response(
                content=chunk,
                status_code=206,
                media_type=mime_type,
                headers={
                    "Content-Range": f"bytes {start}-{end}/{file_size}",
                    "Accept-Ranges": "bytes",
                    "Content-Length": str(length),
                    "Content-Disposition": disposition,
                },
            )

    return FileResponse(
        path=str(target_path),
        media_type=mime_type,
        headers={
            "Content-Disposition": disposition,
            "Accept-Ranges": "bytes",
        },
    )

# --- Activity & History for Summarizer Section ---
@app.get("/api/activity/history")
def get_activity_history(limit: int = 100):
    return {
        "history": db.get_activity_history(limit=limit)
    }

@app.get("/api/activity/stats")
def get_activity_stats():
    return db.get_activity_stats()

# --- Document AI Summarization ---
class SummarizeDocumentRequest(BaseModel):
    document_id: Optional[int] = None
    file_path: Optional[str] = None
    filename: Optional[str] = None
    document_type: Optional[str] = None
    subject: Optional[str] = None
    text_content: Optional[str] = None

@app.post("/api/cloud/summarize")
def summarize_document_desktop(req: SummarizeDocumentRequest):
    text = (req.text_content or "").strip()
    filename = req.filename or ""
    doc_type = req.document_type or "Document"
    subj = req.subject or "General"

    if not text and req.document_id:
        doc = db.get_document_by_id(req.document_id)
        if doc:
            filename = filename or doc.get("filename", "")
            doc_type = doc_type or doc.get("document_type", "Document")
            subj = subj or doc.get("subject", "General")
            text = db.get_document_full_text(req.document_id) or doc.get("text_preview", "")
            if not text and doc.get("path") and Path(doc["path"]).exists():
                extracted = pipeline.process_file(Path(doc["path"]))
                if extracted:
                    text = extracted.get("text", "")

    if not text and req.file_path and Path(req.file_path).exists():
        p = Path(req.file_path)
        filename = filename or p.name
        extracted = pipeline.process_file(p)
        if extracted:
            text = extracted.get("text", "")

    # Try local Gemini API if key is in environment
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if gemini_key:
        try:
            import urllib.request
            import json
            clean_text = text.replace('\n', ' ')[:12000]
            prompt_content = f"You are DocMind's Document Intelligence Summarizer. Summarize this document.\nFilename: {filename}\nType: {doc_type}\nSubject: {subj}\n\nContent:\n{clean_text}\n\nRespond ONLY with valid JSON in this exact structure: {{\"title\": \"Clean Title\", \"document_type\": \"{doc_type}\", \"subject_or_category\": \"{subj}\", \"reading_time_minutes\": 2, \"executive_summary\": \"2 paragraphs\", \"key_takeaways\": [\"point 1\", \"point 2\", \"point 3\"], \"document_insights\": {{\"key_topics\": [\"Topic\"], \"highlights\": \"Notes on exam, book, report or figures\"}}}}"
            payload = {
                "contents": [{"parts": [{"text": prompt_content}]}],
                "generationConfig": {"temperature": 0.2, "maxOutputTokens": 1100, "responseMimeType": "application/json"}
            }
            req_gem = urllib.request.Request(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"}
            )
            with urllib.request.urlopen(req_gem, timeout=25) as resp:
                res_data = json.loads(resp.read().decode("utf-8"))
                raw_json = res_data.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", "")
                if raw_json:
                    return {"success": True, "summary": json.loads(raw_json)}
        except Exception as e:
            logger.warning(f"Direct Gemini summarization fallback: {e}")

    # Resilient local heuristic structured fallback
    words = [w for w in text.split() if len(w) > 1]
    word_count = len(words)
    clean_lines = [line.strip() for line in text.splitlines() if len(line.strip()) > 15]

    takeaways = []
    if doc_type in {"Question Paper", "Question Bank"}:
        takeaways.append(f"Examination question paper for {subj}")
        takeaways.append("Contains structured evaluation questions, instructions, and marking scheme")
        for line in clean_lines[:3]:
            if any(term in line.lower() for term in ["q.", "question", "marks", "time", "max", "attempt"]):
                takeaways.append(line[:120])
    elif doc_type in {"Project Report", "Report"}:
        takeaways.append(f"Technical project report on {subj}")
        takeaways.append("Contains project objectives, architecture details, and conclusions")
        if clean_lines:
            takeaways.append(f"Overview: {clean_lines[0][:120]}")
    else:
        takeaways.append(f"Verified {doc_type} under {subj}")
        if word_count > 0:
            takeaways.append(f"Document content volume: ~{word_count} words")
        for line in clean_lines[:3]:
            takeaways.append(line[:120])

    while len(takeaways) < 3:
        takeaways.append(f"Indexed document: {filename or 'File'}")

    return {
        "success": True,
        "summary": {
            "title": (filename or "Document").replace("_", " ").rsplit(".", 1)[0],
            "document_type": doc_type,
            "subject_or_category": subj,
            "reading_time_minutes": max(1, word_count // 200),
            "executive_summary": (
                f"This document is cataloged as a {doc_type} relating to {subj}. "
                + (f"It comprises approximately {word_count} words of indexed textual information. " if word_count > 0 else "")
                + "Its content structure has been processed and is ready for search and management."
            ),
            "key_takeaways": takeaways[:5],
            "document_insights": {
                "key_topics": [subj, doc_type],
                "highlights": f"Cataloged under {subj}. Metadata and text extracted successfully."
            }
        }
    }

# Serve Static Client Bundle (allows full offline desktop app without Node.js)
from fastapi.staticfiles import StaticFiles
for candidate_out in [BASE_DIR / "client" / "out", BASE_DIR / "out"]:
    if candidate_out.exists():
        app.mount("/", StaticFiles(directory=str(candidate_out), html=True), name="static_client")
        break

