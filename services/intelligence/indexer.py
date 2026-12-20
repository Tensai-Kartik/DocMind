import os
import time
import logging
from typing import Dict, Any, List, Optional
from pathlib import Path
from datetime import datetime

from services.intelligence.config import SUPPORTED_EXTENSIONS, DEFAULT_BATCH_SIZE
from services.intelligence.db.database import db
from services.intelligence.extraction.pipeline import pipeline, compute_sha256
from services.intelligence.understanding.classification import classify_document
from services.intelligence.understanding.entity_extractor import extract_document_entities
from services.intelligence.embeddings.vector_store import vector_store

logger = logging.getLogger("docmind.indexer")

# Comprehensive OS, system, cache, and build directories to skip (makes even C:\ scans fast and safe!)
SKIP_DIR_NAMES = {
    "windows",
    "program files",
    "program files (x86)",
    "programdata",
    "appdata",
    "application data",
    "local settings",
    "recovery",
    "system volume information",
    "perflogs",
    "$recycle.bin",
    "$windows.~bt",
    "$windows.~ws",
    "windows.old",
    "windowsapps",
    "msocache",
    "config.msi",
    "documents and settings",
    "boot",
    "efi",
    "intel",
    "amd",
    "nvidia",
    "drivers",
    "winsxs",
    "node_modules",
    ".git",
    ".svn",
    ".hg",
    ".next",
    ".nuxt",
    ".cache",
    "cache",
    "caches",
    "temp",
    "tmp",
    "__pycache__",
    "site-packages",
    "dist-packages",
    "venv",
    ".venv",
    "virtualenv",
    "conda",
    "anaconda3",
    "miniconda3",
    ".vscode",
    ".idea",
    ".cursor",
    ".gemini",
    ".npm",
    ".yarn",
    ".pnpm-store",
    ".cargo",
    ".rustup",
    ".gradle",
    ".m2",
    "onedrivetemp",
    "dist",
    "build",
    "target",
    "obj",
    "bin",
    "vendor",
    "bower_components",
}

MAX_FILE_SIZE_BYTES = 60 * 1024 * 1024  # 60 MB cap per indexed document


class Indexer:
    def __init__(self):
        self.is_scanning = False
        self.stop_requested = False
        self.current_progress: Dict[str, Any] = {
            "status": "idle",
            "current_location": "",
            "current_file": "",
            "discovered": 0,
            "processed": 0,
            "skipped": 0,
            "updated": 0,
            "errors": 0,
            "total": 0,
            "percent": 0
        }

    def mark_starting(self, location_path: str = ""):
        """Synchronously sets scanning state BEFORE background thread begins so UI polls never see stale 'idle'."""
        self.is_scanning = True
        self.current_progress = {
            "status": "discovering",
            "current_location": str(location_path),
            "current_file": "Discovering documents...",
            "discovered": 0,
            "processed": 0,
            "skipped": 0,
            "updated": 0,
            "errors": 0,
            "total": 0,
            "percent": 0
        }

    def request_stop(self):
        self.stop_requested = True
        self.is_scanning = False
        self.current_progress["status"] = "stopped"
        self.current_progress["current_file"] = "Scan stopped by user"

    def _is_skipped_dir(self, dir_name: str) -> bool:
        low = dir_name.lower()
        return low.startswith(".") or low.startswith("$") or low in SKIP_DIR_NAMES

    def scan_location(self, location_path: str, force_reindex: bool = False) -> Dict[str, Any]:
        """
        Incrementally indexes a user-selected folder or drive with real-time progress updates,
        smart OS/system folder exclusions, fault-tolerant traversal, and batched vector persistence.
        """
        if self.stop_requested:
            self.is_scanning = False
            self.current_progress["status"] = "stopped"
            return {"success": False, "message": "Scan was cancelled"}

        loc_dir = Path(location_path).resolve()
        if not loc_dir.exists() or not loc_dir.is_dir():
            self.is_scanning = False
            self.current_progress["status"] = "completed"
            return {
                "success": False,
                "error": f"Directory does not exist or is inaccessible: {location_path}"
            }

        self.is_scanning = True
        self.current_progress = {
            "status": "discovering",
            "current_location": str(loc_dir),
            "current_file": "Scanning folders...",
            "discovered": 0,
            "processed": 0,
            "skipped": 0,
            "updated": 0,
            "errors": 0,
            "total": 0,
            "percent": 0
        }

        # 1. Discover candidate files recursively with OS/cache folder pruning & live discovery counters
        discovered_files: List[Path] = []
        try:
            for root, dirs, files in os.walk(loc_dir, topdown=True, onerror=lambda e: None):
                if self.stop_requested:
                    dirs.clear()
                    break

                # Prune hidden, system, cache, and dependency folders in-place
                dirs[:] = [d for d in dirs if not self._is_skipped_dir(d)]

                for file_name in files:
                    if self.stop_requested:
                        break
                    if file_name.startswith("~$") or file_name.startswith("."):
                        continue
                    ext = Path(file_name).suffix.lower()
                    if ext in SUPPORTED_EXTENSIONS:
                        discovered_files.append(Path(root) / file_name)
                        count = len(discovered_files)
                        if count % 15 == 0 or count <= 10:
                            self.current_progress["discovered"] = count
                            self.current_progress["total"] = count
                            self.current_progress["current_file"] = f"Found {count} documents ({file_name})"
        except Exception as e:
            logger.error(f"Error traversing directory {loc_dir}: {e}")
            logger.debug(f"Directory traversal note for {loc_dir}: {e}")

        total_found = len(discovered_files)
        self.current_progress["discovered"] = total_found
        self.current_progress["total"] = total_found
        self.current_progress["status"] = "scanning"

        # 2. Reconcile deleted files (only if scan wasn't aborted mid-discovery)
        if not self.stop_requested:
            try:
                loc_prefix = str(loc_dir).lower()
                existing_docs = [
                    d for d in db.get_all_documents()
                    if str(Path(d["path"]).resolve()).lower().startswith(loc_prefix)
                ]
                discovered_path_set = {str(p.resolve()).lower() for p in discovered_files}

                for old_doc in existing_docs:
                    if str(Path(old_doc["path"]).resolve()).lower() not in discovered_path_set:
                        logger.info(f"Removing deleted file from index: {old_doc['path']}")
                        db.remove_document_by_path(old_doc["path"])
                        vector_store.remove(old_doc["id"])
            except Exception as rec_err:
                logger.warning(f"Deletion reconciliation skipped: {rec_err}")

        # 3. Process discovered files with live progress percentage & batched vector disk flushes
        unsaved_vectors = 0
        for idx, file_path in enumerate(discovered_files):
            if self.stop_requested:
                break

            self.current_progress["current_file"] = file_path.name
            if total_found > 0:
                self.current_progress["percent"] = min(99, int(((idx + 1) / total_found) * 100))

            try:
                stat = file_path.stat()
                size_bytes = stat.st_size
                if size_bytes == 0 or size_bytes > MAX_FILE_SIZE_BYTES:
                    self.current_progress["skipped"] += 1
                    continue

                mtime_str = datetime.fromtimestamp(stat.st_mtime).isoformat()
                resolved_path_str = str(file_path.resolve())
                existing_record = db.get_document_by_path(resolved_path_str)

                # Skip completely unchanged files unless forced
                if not force_reindex and existing_record:
                    if existing_record.get("size_bytes") == size_bytes and existing_record.get("modified_at") == mtime_str:
                        self.current_progress["skipped"] += 1
                        continue

                file_hash = compute_sha256(file_path)

                # Detect moved/renamed file via SHA-256 hash
                if not existing_record:
                    same_hash_doc = db.get_document_by_hash(file_hash)
                    if same_hash_doc and not Path(same_hash_doc["path"]).exists():
                        db.update_document_path(same_hash_doc["path"], resolved_path_str, file_path.name)
                        self.current_progress["updated"] += 1
                        continue

                extracted = pipeline.process_file(file_path)
                if not extracted:
                    self.current_progress["errors"] += 1
                    continue

                full_text = extracted.get("text", "")
                page_count = extracted.get("page_count", 1)

                # Classification & entity extraction
                category, subcategory = classify_document(full_text, file_path.name, page_count=page_count)
                entities = extract_document_entities(full_text, file_path.name, subcategory, page_count=page_count)

                doc_record = {
                    "path": resolved_path_str,
                    "filename": file_path.name,
                    "extension": extracted["extension"],
                    "size_bytes": extracted["size_bytes"],
                    "sha256_hash": file_hash,
                    "created_at": extracted["created_at"],
                    "modified_at": mtime_str,
                    "document_type": entities.get("document_type") or subcategory,
                    "category": entities.get("category") or category,
                    "subcategory": entities.get("subcategory") or subcategory,
                    "subject": entities.get("subject"),
                    "semester": entities.get("semester"),
                    "academic_year": entities.get("academic_year"),
                    "institution": entities.get("institution"),
                    "organization": entities.get("organization"),
                    "amount": entities.get("amount"),
                    "keywords": entities.get("keywords", []),
                    "topics": entities.get("topics", []),
                    "ocr_applied": extracted.get("ocr_applied", False),
                    "ocr_confidence": extracted.get("ocr_confidence", 0.0),
                    "text_preview": extracted.get("text_preview", ""),
                    "is_web_temp": 0,
                    "session_id": None
                }

                doc_id = db.insert_or_update_document(doc_record, full_text=full_text)

                # Generate embedding in memory (batch persist every 25 files for 10x speed!)
                try:
                    text_to_embed = f"{file_path.name} {doc_record['category']} {doc_record['subcategory']} {entities.get('subject') or ''} {full_text[:1500]}"
                    vector_store.add_or_update(doc_id, text_to_embed, persist=False)
                    unsaved_vectors += 1
                    if unsaved_vectors >= 25:
                        vector_store.save_index()
                        unsaved_vectors = 0
                except Exception as vec_err:
                    logger.debug(f"Embedding skipped for {file_path.name}: {vec_err}")

                if existing_record:
                    self.current_progress["updated"] += 1
                else:
                    self.current_progress["processed"] += 1

            except Exception as e:
                logger.debug(f"File skipped/inaccessible {file_path.name}: {e}")
                self.current_progress["errors"] += 1

        # Final vector persistence flush
        if unsaved_vectors > 0:
            vector_store.save_index()

        total_indexed = self.current_progress["processed"] + self.current_progress["skipped"] + self.current_progress["updated"]
        db.update_location_scan_stats(str(loc_dir), file_count=total_indexed, status="idle")

        self.current_progress["percent"] = 100
        self.current_progress["current_file"] = "Scan stopped by user" if self.stop_requested else "Completed"
        self.current_progress["status"] = "stopped" if self.stop_requested else "completed"
        self.is_scanning = False

        return {
            "success": True,
            "location": str(loc_dir),
            "files_discovered": self.current_progress["discovered"],
            "processed": self.current_progress["processed"],
            "skipped": self.current_progress["skipped"],
            "updated": self.current_progress["updated"],
            "errors": self.current_progress["errors"],
            "total_indexed": total_indexed
        }

    def get_progress(self) -> Dict[str, Any]:
        return self.current_progress

indexer = Indexer()
