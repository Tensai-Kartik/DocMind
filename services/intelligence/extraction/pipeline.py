import hashlib
import logging
from pathlib import Path
from datetime import datetime
from typing import Dict, Any, Optional

from services.intelligence.config import SUPPORTED_EXTENSIONS, IMAGE_EXTENSIONS
from services.intelligence.extraction.pdf_processor import extract_pdf
from services.intelligence.extraction.docx_processor import extract_docx
from services.intelligence.extraction.pptx_processor import extract_pptx
from services.intelligence.extraction.xlsx_processor import extract_xlsx
from services.intelligence.extraction.text_processor import extract_text
from services.intelligence.extraction.image_processor import extract_image

logger = logging.getLogger("docmind.pipeline")

def compute_sha256(file_path: Path, chunk_size: int = 65536) -> str:
    """Streams file chunks to compute SHA-256 without loading entire file in RAM."""
    hasher = hashlib.sha256()
    with open(file_path, "rb") as f:
        while chunk := f.read(chunk_size):
            hasher.update(chunk)
    return hasher.hexdigest()

class ExtractionPipeline:
    def process_file(self, file_path: Path) -> Optional[Dict[str, Any]]:
        path_obj = Path(file_path).resolve()
        if not path_obj.exists() or not path_obj.is_file():
            logger.warning(f"File not found: {path_obj}")
            return None

        ext = path_obj.suffix.lower()
        if ext not in SUPPORTED_EXTENSIONS:
            logger.debug(f"Unsupported file extension: {ext} for {path_obj.name}")
            return None

        try:
            stat = path_obj.stat()
            size_bytes = stat.st_size
            created_at = datetime.fromtimestamp(stat.st_ctime).isoformat()
            modified_at = datetime.fromtimestamp(stat.st_mtime).isoformat()
            file_hash = compute_sha256(path_obj)

            # Route to format processor
            if ext == ".pdf":
                extracted = extract_pdf(path_obj)
            elif ext in {".docx", ".doc"}:
                extracted = extract_docx(path_obj)
            elif ext in {".pptx", ".ppt"}:
                extracted = extract_pptx(path_obj)
            elif ext in {".xlsx", ".xls"}:
                extracted = extract_xlsx(path_obj)
            elif ext in IMAGE_EXTENSIONS:
                extracted = extract_image(path_obj)
            else: # Text / Markdown / CSV
                extracted = extract_text(path_obj)

            text = extracted.get("text", "").strip()
            preview = text[:400].replace("\n", " ").strip() if text else ""

            return {
                "path": str(path_obj),
                "filename": path_obj.name,
                "extension": ext,
                "size_bytes": size_bytes,
                "sha256_hash": file_hash,
                "created_at": created_at,
                "modified_at": modified_at,
                "text": text,
                "text_preview": preview,
                "page_count": extracted.get("page_count", 1),
                "ocr_applied": extracted.get("ocr_applied", False),
                "ocr_confidence": extracted.get("ocr_confidence", 1.0 if not extracted.get("ocr_applied") else 0.0),
                "extra_metadata": extracted
            }

        except Exception as e:
            logger.debug(f"Failed to process {path_obj.name}: {e}")
            return None

pipeline = ExtractionPipeline()
