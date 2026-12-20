import re
import os
import shutil
import logging
from typing import List, Dict, Any, Optional
from pathlib import Path

from services.intelligence.db.database import db
from services.intelligence.config import DEFAULT_RENAME_TEMPLATE

logger = logging.getLogger("docmind.rename")

# Poor filename indicators
POOR_FILENAME_PATTERNS = [
    r'^doc\d+',
    r'^scan\d+',
    r'^img[_\d]+',
    r'^image[_\d]+',
    r'^document[_\w\d]*',
    r'^untitled[_\d]*',
    r'^new_doc',
    r'^file[_\d]+',
    r'^[0-9a-f]{8,}',
    r'^download[_\d]*',
    r'^whatsapp_image'
]

def is_poorly_named(filename: str) -> bool:
    name_stem = Path(filename).stem.lower()
    for pattern in POOR_FILENAME_PATTERNS:
        if re.search(pattern, name_stem):
            return True
    # If the filename contains no alphabetical letters or is very short
    letters = [c for c in name_stem if c.isalpha()]
    if len(letters) < 4:
        return True
    return False

def sanitize_filename(filename: str) -> str:
    # Windows forbidden characters: < > : " / \ | ? *
    cleaned = re.sub(r'[<>:"/\\|?*]', '', filename)
    # Replace multiple spaces or underscores with single underscore
    cleaned = re.sub(r'[\s_]+', '_', cleaned).strip('._ ')
    return cleaned

class RenameEngine:
    def __init__(self, template: str = DEFAULT_RENAME_TEMPLATE):
        self.template = template

    def generate_suggestion(self, doc: Dict[str, Any], template: Optional[str] = None) -> Dict[str, Any]:
        """
        Generates a content-based suggested filename and confidence score.
        """
        active_template = template or self.template
        ext = doc.get("extension", "").lower()
        if not ext.startswith("."):
            ext = f".{ext}"

        subj = doc.get("subject") or ""
        doc_type = doc.get("document_type") or doc.get("subcategory") or ""
        subcat = doc.get("subcategory") or ""
        sem = doc.get("semester")
        year = doc.get("academic_year") or ""

        # Recover season & exam mode from topics_json / keywords_json
        topics = doc.get("topics") or []
        if not topics and doc.get("topics_json"):
            import json
            try:
                topics = json.loads(doc["topics_json"])
            except Exception:
                topics = []
        season = next((t for t in topics if t in {"Winter", "Summer", "Spring", "Autumn", "Monsoon"}), "")
        mode = next((t for t in topics if t in {"Regular", "Supplementary", "Regular_Supplementary", "Backlog", "Reappear", "ATKT", "Improvement"}), "")

        sem_str = f"Sem{sem}" if sem is not None else ""
        year_str = str(year).replace("-", "_") if year else ""
        subj_clean = re.sub(r'\s+', '_', subj).strip('_')
        type_clean = re.sub(r'\s+', '_', doc_type).strip('_')

        # Build canonical nomenclature by document type
        if subcat == "Question Papers" or doc_type == "Question Paper":
            parts = [p for p in [subj_clean, sem_str, season, mode, year_str, "Question_Paper"] if p]
            new_stem = "_".join(dict.fromkeys(parts))
            confidence = 96 if subj_clean else 82
        elif subcat == "Question Banks" or doc_type == "Question Bank":
            parts = [p for p in [subj_clean, sem_str, year_str, "Question_Bank"] if p]
            new_stem = "_".join(dict.fromkeys(parts))
            confidence = 95 if subj_clean else 80
        elif subcat == "Project Reports" or doc_type == "Project Report":
            new_stem = f"{subj_clean or 'Project'}_Project_Report"
            confidence = 95
        elif subcat == "Novels & Fiction" or doc_type == "Book / Novel":
            new_stem = Path(doc["filename"]).stem if not is_poorly_named(doc["filename"]) else (subj_clean or "Book_Collection")
            confidence = 98
        else:
            parts = [p for p in [subj_clean, sem_str, year_str, type_clean] if p and p.lower() not in {"general", "general_documents"}]
            new_stem = "_".join(dict.fromkeys(parts)) if parts else Path(doc["filename"]).stem
            confidence = 92 if (subj_clean and type_clean) else 75

        new_stem = sanitize_filename(new_stem)
        suggested_filename = f"{new_stem}{ext}"

        current_path = Path(doc["path"])
        target_path = current_path.parent / suggested_filename
        has_collision = target_path.exists() and target_path != current_path
        is_already_optimal = (
            not is_poorly_named(doc["filename"])
            and suggested_filename.lower().replace("_", " ") == doc["filename"].lower().replace("_", " ")
        )

        return {
            "document_id": doc["id"],
            "current_path": str(current_path),
            "current_filename": doc["filename"],
            "suggested_filename": suggested_filename,
            "target_path": str(target_path),
            "confidence": 98 if is_already_optimal else confidence,
            "is_poorly_named": is_poorly_named(doc["filename"]),
            "is_already_optimal": is_already_optimal,
            "has_collision": has_collision,
            "detected_entities": {
                "Subject": subj or "—",
                "Type": doc_type or "—",
                "Semester": sem if sem is not None else "—",
                "Year": year or "—"
            }
        }

    def get_rename_candidates(self, session_id: Optional[str] = None) -> List[Dict[str, Any]]:
        docs = db.get_all_documents(session_id=session_id)
        candidates = []
        for doc in docs:
            suggestion = self.generate_suggestion(doc)
            candidates.append(suggestion)

        # Sort so files needing renaming (not optimal) appear first, ordered by confidence
        candidates.sort(key=lambda x: (1 if x["is_already_optimal"] else 0, -x["confidence"]))
        return candidates

    def execute_rename(self, current_path_str: str, new_filename: str) -> Dict[str, Any]:
        """
        Safely renames an individual file on disk and updates the database index.
        """
        current_path = Path(current_path_str).resolve()
        if not current_path.exists():
            return {"success": False, "error": f"File does not exist: {current_path}"}

        sanitized_name = sanitize_filename(new_filename)
        target_path = current_path.parent / sanitized_name

        if target_path == current_path:
            return {"success": True, "path": str(target_path), "filename": sanitized_name}

        if target_path.exists():
            return {"success": False, "error": f"Target filename already exists: {sanitized_name}"}

        try:
            # Perform rename on disk
            current_path.rename(target_path)
            # Update database
            db.update_document_path(str(current_path), str(target_path), sanitized_name)
            # Log activity audit trail
            db.log_activity("rename", str(target_path), {
                "original_path": str(current_path),
                "original_filename": current_path.name,
                "new_filename": sanitized_name,
                "directory": str(current_path.parent)
            })
            logger.info(f"Renamed: {current_path.name} -> {sanitized_name}")
            return {"success": True, "path": str(target_path), "filename": sanitized_name}
        except Exception as e:
            logger.error(f"Failed to rename {current_path}: {e}")
            return {"success": False, "error": str(e)}

rename_engine = RenameEngine()
