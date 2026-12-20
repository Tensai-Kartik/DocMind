import logging
from typing import Dict, Any
from pathlib import Path
from PIL import Image
from services.intelligence.extraction.ocr_engine import ocr_engine

logger = logging.getLogger("docmind.image")

def extract_image(file_path: Path) -> Dict[str, Any]:
    try:
        with Image.open(file_path) as img:
            extracted_text, conf = ocr_engine.extract_text_from_image(img)
            return {
                "text": extracted_text,
                "page_count": 1,
                "ocr_applied": True,
                "ocr_confidence": conf,
                "image_format": img.format,
                "image_size": f"{img.width}x{img.height}"
            }
    except Exception as e:
        logger.error(f"Error processing image {file_path.name}: {e}")
        return {"text": "", "page_count": 1, "ocr_applied": True, "ocr_confidence": 0.0}
