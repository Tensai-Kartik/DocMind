import os
import shutil
import time
import logging
from typing import Dict, Any, List
from pathlib import Path

from services.intelligence.config import TEMP_UPLOADS_DIR
from services.intelligence.db.database import db
from services.intelligence.extraction.pipeline import pipeline, compute_sha256
from services.intelligence.understanding.classification import classify_document
from services.intelligence.understanding.entity_extractor import extract_document_entities
from services.intelligence.embeddings.vector_store import vector_store

logger = logging.getLogger("docmind.web_lifecycle")

class WebProcessingLifecycle:
    def __init__(self, temp_base_dir: Path = TEMP_UPLOADS_DIR):
        self.temp_base_dir = Path(temp_base_dir)
        self.temp_base_dir.mkdir(parents=True, exist_ok=True)

    def get_session_dir(self, session_id: str) -> Path:
        sess_dir = self.temp_base_dir / session_id
        sess_dir.mkdir(parents=True, exist_ok=True)
        return sess_dir

    def process_uploaded_file(self, session_id: str, file_path: Path) -> Dict[str, Any]:
        """
        Processes a temporarily uploaded file for the web session.
        Indexes with is_web_temp = 1 and session_id.
        """
        extracted = pipeline.process_file(file_path)
        if not extracted:
            return {"success": False, "error": "Extraction failed"}

        full_text = extracted.get("text", "")
        category, subcategory = classify_document(full_text, file_path.name)
        entities = extract_document_entities(full_text, file_path.name, subcategory)
        file_hash = compute_sha256(file_path)

        doc_record = {
            "path": str(file_path),
            "filename": file_path.name,
            "extension": extracted["extension"],
            "size_bytes": extracted["size_bytes"],
            "sha256_hash": file_hash,
            "created_at": extracted["created_at"],
            "modified_at": extracted["modified_at"],
            "document_type": entities.get("document_type") or subcategory,
            "category": category,
            "subcategory": subcategory,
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
            "is_web_temp": 1,
            "session_id": session_id
        }

        doc_id = db.insert_or_update_document(doc_record, full_text=full_text)
        text_to_embed = f"{file_path.name} {category} {subcategory} {entities.get('subject') or ''} {full_text[:1500]}"
        vector_store.add_or_update(doc_id, text_to_embed)

        return {"success": True, "document_id": doc_id, "doc": doc_record}

    def cleanup_session(self, session_id: str):
        """
        Removes temporary files and database entries for a web session.
        """
        sess_dir = self.temp_base_dir / session_id
        if sess_dir.exists():
            shutil.rmtree(sess_dir, ignore_errors=True)

        # Remove from database and vector index
        docs = db.get_all_documents(session_id=session_id)
        for d in docs:
            vector_store.remove(d["id"])
        db.remove_documents_by_session(session_id)
        logger.info(f"Cleaned up temporary web session: {session_id}")

    def purge_expired_sessions(self, max_age_seconds: int = 3600):
        """Purges any temporary folders older than max_age_seconds."""
        now = time.time()
        for item in self.temp_base_dir.iterdir():
            if item.is_dir():
                mtime = item.stat().st_mtime
                if now - mtime > max_age_seconds:
                    self.cleanup_session(item.name)

web_lifecycle = WebProcessingLifecycle()
