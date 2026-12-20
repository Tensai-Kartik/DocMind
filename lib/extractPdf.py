import sys
import json
import os
import base64

try:
    import pymupdf as fitz
except ImportError:
    import fitz

def extract_pdf_content(file_path):
    if not os.path.exists(file_path):
        return {"success": False, "error": f"File not found: {file_path}", "text": "", "pages": 0}
        
    try:
        doc = fitz.open(file_path)
        
        # Check password protection / encrypted PDFs
        is_locked = False
        if doc.is_encrypted:
            # Try blank password
            auth_success = doc.authenticate("")
            if not auth_success:
                is_locked = True
                return {
                    "success": True,
                    "text": "[Password Protected PDF Document - Secured File]",
                    "pages": len(doc),
                    "is_locked": True,
                    "title": "",
                    "author": "",
                    "aspect_ratio": 0.77,
                    "first_page_png": ""
                }

        page_count = len(doc)
        text_parts = []
        aspect_ratio = 0.77

        if page_count > 0:
            rect = doc[0].rect
            if rect.height > 0:
                aspect_ratio = round(rect.width / rect.height, 2)
        
        # Fast, deterministic page-by-page text extraction in true visual reading order (sort=True)
        for page_idx in range(page_count):
            page = doc[page_idx]
            txt = page.get_text("text", sort=True).strip()
            if txt:
                text_parts.append(txt)

        full_text = "\n\n".join(text_parts).strip()
        meta = doc.metadata or {}

        # Render lightweight Page 1 PNG for scanned PDFs, image PDFs, or sparse slide decks
        # so multimodal verification can visually read headers/seals without uploading huge PDFs
        first_page_png = ""
        if page_count > 0 and (len(full_text) < 800 or aspect_ratio > 1.2):
            try:
                pix = doc[0].get_pixmap(dpi=150)
                png_bytes = pix.tobytes("png")
                if len(png_bytes) <= 2 * 1024 * 1024:
                    first_page_png = base64.b64encode(png_bytes).decode("ascii")
            except Exception:
                first_page_png = ""
        
        doc.close()
        
        return {
            "success": True,
            "text": full_text,
            "pages": page_count,
            "is_locked": False,
            "title": meta.get("title", "") or "",
            "author": meta.get("author", "") or "",
            "subject": meta.get("subject", "") or "",
            "aspect_ratio": aspect_ratio,
            "first_page_png": first_page_png
        }
    except Exception as e:
        err_msg = str(e)
        is_password = "password" in err_msg.lower() or "encrypted" in err_msg.lower()
        return {
            "success": False,
            "error": err_msg,
            "text": "[Password Protected PDF Document - Secured File]" if is_password else "",
            "is_locked": is_password,
            "pages": 0,
            "aspect_ratio": 0.77,
            "first_page_png": ""
        }

if __name__ == "__main__":
    if len(sys.argv) > 1:
        target_path = sys.argv[1]
        out_file = sys.argv[2] if len(sys.argv) > 2 else None
        result = extract_pdf_content(target_path)
        
        if out_file:
            try:
                with open(out_file, "w", encoding="utf-8") as f:
                    json.dump(result, f, ensure_ascii=False)
                print(json.dumps({"success": True, "written_to": out_file}))
            except Exception as write_err:
                print(json.dumps({"success": False, "error": str(write_err)}))
        else:
            print(json.dumps(result))
    else:
        print(json.dumps({"success": False, "error": "No file path provided"}))
