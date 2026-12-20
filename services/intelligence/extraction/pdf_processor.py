import pymupdf as fitz
from PIL import Image
import io
import logging
from typing import Dict, Any
from pathlib import Path
from services.intelligence.extraction.ocr_engine import ocr_engine

logger = logging.getLogger("docmind.pdf")

def extract_pdf(file_path: Path) -> Dict[str, Any]:
    """
    Extracts text and metadata from PDF in true visual reading order (sort=True).
    Safely handles encrypted PDFs and caps page extraction on huge volumes for fast desktop indexing.
    """
    doc = fitz.open(file_path)
    try:
        if doc.is_encrypted:
            if not doc.authenticate(""):
                page_count = len(doc)
                return {
                    "text": "[Password Protected PDF Document - Secured File]",
                    "page_count": page_count,
                    "ocr_applied": False,
                    "ocr_confidence": 0.0,
                    "pdf_title": "",
                    "pdf_author": "",
                    "pdf_subject": "",
                    "creation_date": "",
                    "is_locked": True
                }

        page_count = len(doc)
        text_parts = []

        # For huge PDFs (> 60 pages like novels), extract first 20 pages + 5 sampled pages for speed
        if page_count > 60:
            indices = list(range(20)) + [int(page_count * p) for p in (0.25, 0.5, 0.75, 0.9, 0.99)]
            indices = sorted(set(i for i in indices if 0 <= i < page_count))
        else:
            indices = range(page_count)

        for page_idx in indices:
            page = doc[page_idx]
            t = page.get_text("text", sort=True).strip()
            if t:
                text_parts.append(t)

        combined_text = "\n\n".join(text_parts).strip()
        ocr_applied = False
        ocr_conf = 0.0

        # Only attempt OCR if digital text is empty/minimal (capped at 3 pages for responsiveness)
        if len(combined_text) < 40 and page_count > 0:
            try:
                ocr_text_parts = []
                conf_list = []
                max_ocr_pages = min(page_count, 3)
                for page_idx in range(max_ocr_pages):
                    page = doc[page_idx]
                    pix = page.get_pixmap(dpi=150)
                    img = Image.open(io.BytesIO(pix.tobytes("png")))
                    page_text, conf = ocr_engine.extract_text_from_image(img)
                    if page_text:
                        ocr_text_parts.append(page_text)
                        if conf > 0:
                            conf_list.append(conf)

                if ocr_text_parts:
                    combined_text = "\n\n".join(ocr_text_parts)
                    ocr_applied = True
                    ocr_conf = sum(conf_list) / len(conf_list) if conf_list else 0.0
            except Exception as ocr_err:
                logger.debug(f"OCR skipped for {file_path.name}: {ocr_err}")

        meta = doc.metadata or {}
        return {
            "text": combined_text,
            "page_count": page_count,
            "ocr_applied": ocr_applied,
            "ocr_confidence": ocr_conf,
            "pdf_title": meta.get("title", "") or "",
            "pdf_author": meta.get("author", "") or "",
            "pdf_subject": meta.get("subject", "") or "",
            "creation_date": meta.get("creationDate", "") or "",
            "is_locked": False
        }
    finally:
        doc.close()
