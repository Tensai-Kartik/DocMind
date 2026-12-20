import logging
from typing import Dict, Any
from pathlib import Path
import openpyxl

logger = logging.getLogger("docmind.xlsx")

def extract_xlsx(file_path: Path) -> Dict[str, Any]:
    try:
        # Load workbook read-only for high performance
        wb = openpyxl.load_workbook(file_path, read_only=True, data_only=True)
        sheet_texts = []
        for sheet_name in wb.sheetnames:
            sheet = wb[sheet_name]
            lines = [f"[Sheet: {sheet_name}]"]
            row_count = 0
            for row in sheet.iter_rows(values_only=True):
                non_empty = [str(val).strip() for val in row if val is not None and str(val).strip()]
                if non_empty:
                    lines.append(" | ".join(non_empty))
                    row_count += 1
                if row_count > 200: # Limit rows per sheet to prevent huge memory spikes
                    lines.append("... [truncated additional rows] ...")
                    break
            sheet_texts.append("\n".join(lines))
        wb.close()

        return {
            "text": "\n\n".join(sheet_texts).strip(),
            "page_count": len(wb.sheetnames),
            "ocr_applied": False,
            "ocr_confidence": 1.0
        }
    except Exception as e:
        logger.error(f"Error extracting XLSX {file_path.name}: {e}")
        return {"text": "", "page_count": 0, "ocr_applied": False, "ocr_confidence": 0.0}
