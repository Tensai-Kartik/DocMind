import sys
import json
import os
import zipfile
import xml.etree.ElementTree as ET

def extract_pptx_content(file_path):
    if not os.path.exists(file_path):
        return {"success": False, "error": f"File not found: {file_path}", "text": "", "slides_count": 0}

    try:
        slide_texts = []
        slide_titles = []
        
        with zipfile.ZipFile(file_path, 'r') as z:
            # Find all slide xml files
            slide_files = [f for f in z.namelist() if f.startswith('ppt/slides/slide') and f.endswith('.xml')]
            # Sort numerically: slide1.xml, slide2.xml, ...
            slide_files.sort(key=lambda x: int(''.join(filter(str.isdigit, x)) or 0))
            
            for s_idx, s_file in enumerate(slide_files):
                xml_data = z.read(s_file)
                tree = ET.fromstring(xml_data)
                
                current_slide_text = []
                for elem in tree.iter():
                    if elem.tag.endswith('}t') and elem.text:
                        val = elem.text.strip()
                        if val:
                            current_slide_text.append(val)
                
                if current_slide_text:
                    # In PowerPoint, the first text on slide 1 is almost always the presentation Title
                    if s_idx == 0:
                        slide_titles.append(current_slide_text[0])
                        if len(current_slide_text) > 1:
                            slide_titles.append(current_slide_text[1])
                    slide_texts.append("\n".join(current_slide_text))

        full_text = "\n\n--- Slide ---\n\n".join(slide_texts).strip()
        main_title = slide_titles[0] if len(slide_titles) > 0 else ""
        subtitle = slide_titles[1] if len(slide_titles) > 1 else ""

        return {
            "success": True,
            "text": full_text,
            "slides_count": len(slide_files),
            "title": main_title,
            "subtitle": subtitle
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "text": "",
            "slides_count": 0,
            "title": "",
            "subtitle": ""
        }

if __name__ == "__main__":
    if len(sys.argv) > 1:
        target = sys.argv[1]
        out_file = sys.argv[2] if len(sys.argv) > 2 else None
        res = extract_pptx_content(target)
        
        if out_file:
            try:
                with open(out_file, "w", encoding="utf-8") as f:
                    json.dump(res, f, ensure_ascii=False)
                print(json.dumps({"success": True, "written_to": out_file}))
            except Exception as w_err:
                print(json.dumps({"success": False, "error": str(w_err)}))
        else:
            print(json.dumps(res))
    else:
        print(json.dumps({"success": False, "error": "No file path provided"}))
