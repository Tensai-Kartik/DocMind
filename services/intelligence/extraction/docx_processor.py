import docx
import logging
from typing import Dict, Any
from pathlib import Path

logger = logging.getLogger("docmind.docx")

def extract_docx(file_path: Path) -> Dict[str, Any]:
    try:
        doc = docx.Document(file_path)
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        
        # Also extract table text
        table_texts = []
        for table in doc.tables:
            for row in table.rows:
                row_vals = [c.text.strip() for c in row.cells if c.text.strip()]
                if row_vals:
                    table_texts.append(" | ".join(row_vals))

        combined = "\n".join(paragraphs)
        if table_texts:
            combined += "\n\n" + "\n".join(table_texts)

        # Core properties
        cp = doc.core_properties
        return {
            "text": combined.strip(),
            "page_count": max(1, len(paragraphs) // 15),
            "ocr_applied": False,
            "ocr_confidence": 1.0,
            "docx_title": cp.title or "",
            "docx_author": cp.author or "",
            "docx_subject": cp.subject or ""
        }
    except Exception as e:
        logger.error(f"Error extracting DOCX {file_path.name}: {e}")
        return {"text": "", "page_count": 0, "ocr_applied": False, "ocr_confidence": 0.0}
