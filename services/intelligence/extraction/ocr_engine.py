import logging
from typing import Tuple, Optional
import numpy as np
from PIL import Image
import io

logger = logging.getLogger("docmind.ocr")

class OCREngine:
    def __init__(self):
        self._engine = None
        self._initialized = False

    def _get_engine(self):
        if not self._initialized:
            try:
                from rapidocr_onnxruntime import RapidOCR
                self._engine = RapidOCR()
                self._initialized = True
                logger.info("RapidOCR engine initialized successfully.")
            except Exception as e:
                logger.warning(f"Failed to initialize RapidOCR: {e}")
                self._engine = None
                self._initialized = True
        return self._engine

    def extract_text_from_image(self, image_input) -> Tuple[str, float]:
        """
        Accepts PIL.Image, file path (str), or numpy array.
        Returns: (extracted_text, average_confidence)
        """
        engine = self._get_engine()
        if not engine:
            logger.warning("OCR engine not available.")
            return "", 0.0

        try:
            if isinstance(image_input, (str, bytes)):
                result, elapse = engine(image_input)
            elif isinstance(image_input, Image.Image):
                np_img = np.array(image_input)
                result, elapse = engine(np_img)
            elif isinstance(image_input, np.ndarray):
                result, elapse = engine(image_input)
            else:
                logger.error(f"Unsupported image input type: {type(image_input)}")
                return "", 0.0

            if not result:
                return "", 0.0

            text_lines = []
            confidences = []
            for item in result:
                # RapidOCR format: [box, text, score]
                if len(item) >= 3:
                    text_lines.append(item[1])
                    try:
                        confidences.append(float(item[2]))
                    except (ValueError, TypeError):
                        pass

            full_text = "\n".join(text_lines)
            avg_conf = sum(confidences) / len(confidences) if confidences else 0.0
            return full_text.strip(), round(avg_conf, 3)
        except Exception as e:
            logger.error(f"OCR extraction error: {e}")
            return "", 0.0

ocr_engine = OCREngine()
