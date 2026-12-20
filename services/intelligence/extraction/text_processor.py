import logging
from typing import Dict, Any
from pathlib import Path

logger = logging.getLogger("docmind.text")

def extract_text(file_path: Path) -> Dict[str, Any]:
    try:
        # Try UTF-8 first, fallback to latin-1
        try:
            content = file_path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            content = file_path.read_text(encoding="latin-1", errors="ignore")

        return {
            "text": content.strip()[:100000],
            "page_count": 1,
            "ocr_applied": False,
            "ocr_confidence": 1.0
        }
    except Exception as e:
        logger.error(f"Error reading text file {file_path.name}: {e}")
        return {"text": "", "page_count": 0, "ocr_applied": False, "ocr_confidence": 0.0}
