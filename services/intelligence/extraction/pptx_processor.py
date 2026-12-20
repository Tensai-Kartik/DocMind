import logging
from typing import Dict, Any
from pathlib import Path
from pptx import Presentation

logger = logging.getLogger("docmind.pptx")

def extract_pptx(file_path: Path) -> Dict[str, Any]:
    try:
        prs = Presentation(file_path)
        slide_texts = []
        for slide_num, slide in enumerate(prs.slides, 1):
            cur_slide_lines = []
            for shape in slide.shapes:
                if shape.has_text_frame:
                    for para in shape.text_frame.paragraphs:
                        txt = para.text.strip()
                        if txt:
                            cur_slide_lines.append(txt)
                elif shape.has_table:
                    for row in shape.table.rows:
                        row_vals = [c.text.strip() for c in row.cells if c.text.strip()]
                        if row_vals:
                            cur_slide_lines.append(" | ".join(row_vals))
            if cur_slide_lines:
                slide_texts.append(f"--- Slide {slide_num} ---\n" + "\n".join(cur_slide_lines))

        return {
            "text": "\n\n".join(slide_texts).strip(),
            "page_count": len(prs.slides),
            "ocr_applied": False,
            "ocr_confidence": 1.0
        }
    except Exception as e:
        logger.error(f"Error extracting PPTX {file_path.name}: {e}")
        return {"text": "", "page_count": 0, "ocr_applied": False, "ocr_confidence": 0.0}
