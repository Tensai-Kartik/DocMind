import re
from pathlib import Path
from typing import Tuple

def classify_document(text: str, filename: str, page_count: int = 1) -> Tuple[str, str]:
    """
    Hierarchical multi-signal document classifier (Desktop parity with DocMind Web Engine).
    """
    ext = Path(filename).suffix.lower()
    lower_name = Path(filename).stem.lower()
    clean_text = (text or "").strip()
    lower_text = clean_text.lower()
    lines = [l.strip() for l in clean_text.splitlines() if l.strip()]
    extended_header = " ".join(lines[:30]).lower()

    is_multi_page = page_count >= 4 or len(clean_text) > 4000
    is_huge_book = page_count >= 30 or len(clean_text) > 25000

    # 1. MCQ Question Banks (checked before books so 199-page MCQ banks aren't novels!)
    if (
        (page_count >= 10 and re.search(r"\bquestion\b", extended_header) and re.search(r"\bmarks\b", extended_header) and re.search(r"\bunit\b", extended_header) and not re.search(r"\b(?:winter|summer)\s*examination\b", extended_header))
        or re.search(r"\bquestion\s*bank\b", extended_header + " " + lower_name)
    ):
        return "Academic", "Question Banks"

    # 2. Books & Novels
    has_book_kw = bool(
        re.search(r"harry\s*potter|harrypotter|j\.?\s*k\.?\s*rowling|bloomsbury|scholastic|hogwarts|dumbledore|voldemort", lower_text)
        or re.search(r"harry\s*potter|harrypotter|novel|fiction|complete\s*collection|book\s*series", lower_name)
    )
    if (has_book_kw or is_huge_book) and not re.search(r"project\s*report|thesis|curriculum\s*vitae|question\s*paper|max(?:imum)?\s*marks", extended_header):
        return "Books & Literature", "Novels & Fiction"

    # 3. Academic Question Papers / PYQs
    is_not_report_or_resume = not re.search(r"\b(?:submitted\s*in\s*partial\s*fulfillment|a\s*(?:mini\s*|major\s*)?project\s*report|curriculum\s*vitae|work\s*experience|offer\s*letter)\b", extended_header)
    if not is_huge_book and page_count <= 15 and is_not_report_or_resume:
        has_qp = (
            re.search(r"\b(?:max(?:imum)?\.?\s*marks|full\s*marks|total\s*marks|time\s*allowed|duration\s*[:\-]\s*\d)\b", extended_header)
            or re.search(r"\b(?:question\s*paper|end\s*[-]?\s*sem(?:ester)?\s*exam|mid\s*[-]?\s*sem(?:ester)?\s*exam|semester\s*examination|university\s*examination|subject\s*code|qp\s*code|paper\s*code|all\s*questions\s*are\s*compulsory)\b", extended_header)
            or (re.search(r"\bq\.?\s*1\b", lower_text) and re.search(r"\bq\.?\s*2\b", lower_text) and re.search(r"\b(?:marks|semester|examination|hours|solve|attempt)\b", extended_header))
            or re.search(r"\b(?:question\s*paper|pyq|\bqp\b|exam\s*paper)\b", lower_name)
        )
        if has_qp:
            return "Academic", "Question Papers"

    # 4. Academic Project Reports & Theses
    if (
        re.search(r"\b(?:a\s*(?:mini\s*|major\s*|minor\s*)?project\s*report|capstone\s*project|synopsis|thesis|dissertation|submitted\s*in\s*partial\s*fulfillment)\b", extended_header)
        or re.search(r"submitted\s*in\s*partial\s*fulfillment", lower_text)
        or (is_multi_page and re.search(r"\bproject\s*report\b", lower_text))
    ):
        return "Academic", "Project Reports"

    # 5. Presentations
    if ext in {".pptx", ".ppt", ".key"} or re.search(r"\b(?:presentation|pitch\s*deck|slides)\b", lower_name):
        return "Professional", "Presentations"

    # 6. Offer Letters (checked BEFORE resumes!)
    if not is_multi_page and (
        re.search(r"\b(?:offer\s*letter|we\s*are\s*(?:pleased|delighted)\s*to\s*offer|employment\s*offer|appointment\s*letter|terms\s*of\s*employment|joining\s*date|annual\s*ctc)\b", lower_text)
        or re.search(r"\boffer\s*letter\b", lower_name)
    ):
        return "Professional", "Offer Letters"

    # 7. Standalone Certificates (1-3 pages max)
    if not is_multi_page:
        has_intern = bool(re.search(r"\b(?:completed\s*(?:his|her|their|an)?\s*internship|tenure\s*of\s*internship|internship\s*certificate|internship\s*completion)\b", lower_text) or re.search(r"\binternship\b", lower_name))
        has_bona = bool(re.search(r"\b(?:bonafide\s*student|bona\s*fide|bonafide\s*certificate)\b", lower_text) or re.search(r"\bbonafide\b", lower_name))
        has_caste = bool(re.search(r"\b(?:scheduled\s*caste|scheduled\s*tribe|other\s*backward\s*class|caste\s*certificate|category\s*certificate|tehsildar)\b", lower_text) or (re.search(r"\bcaste\b", lower_name) and not has_intern))
        has_cert = bool(re.search(r"\b(?:this\s+is\s+to\s+certify\s+that|certificate\s+of\s+(?:completion|achievement|merit))\b", lower_text) or re.search(r"\bcertificate\b", lower_name))

        if has_intern:
            return "Certificates", "Internship Certificates"
        if has_bona:
            return "Academic", "Bonafide Certificates"
        if has_caste:
            return "Certificates", "Category Certificates"
        if has_cert:
            return "Certificates", "Certifications"

    # 8. Resumes & CVs
    if not is_multi_page:
        resume_headers = sum(1 for h in ["experience", "education", "skills", "projects", "summary", "certifications"] if re.search(rf"(^|\n)\s*(?:work\s+|technical\s+|core\s+|professional\s+)?{h}\s*[:\-]?\s*($|\n)", clean_text, re.I))
        has_contact = bool(re.search(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", clean_text))
        if (resume_headers >= 2 and has_contact) or resume_headers >= 3 or (re.search(r"\b(?:resume|curriculum\s*vitae|cv)\b", lower_name + " " + lower_text) and has_contact):
            return "Professional", "Resumes"

    # 9. Government IDs
    if re.search(r"\b(?:aadhaar|adhar|uidai|unique\s*identification|pan\s*card|permanent\s*account\s*number|passport)\b", lower_text + " " + lower_name):
        return "Identity & Personal", "Government ID"

    # 10. Financial (Fee Receipts, Invoices, Salary Slips) - strict 1-3 page limit
    if not is_multi_page:
        if re.search(r"\b(?:fee\s*receipt|tuition\s*fee|payment\s*receipt|fee\s*voucher|challan)\b", lower_text + " " + lower_name):
            return "Financial", "Fee Receipts"
        if re.search(r"\b(?:salary\s*slip|payslip|pay\s*slip|net\s*salary|basic\s*pay)\b", lower_text + " " + lower_name):
            return "Financial", "Salary Slips"
        if re.search(r"\b(?:tax\s*invoice|invoice\s*no|invoice\s*#|gstin)\b", lower_text) or re.search(r"\binvoice\b", lower_name):
            return "Financial", "Invoices"

    # 11. Images & Visual Assets
    if ext in {".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif"}:
        if re.search(r"screencapture|screenshot", lower_name):
            return "Visual Assets", "Screenshots"
        if re.search(r"logo|brandmark", lower_name):
            return "Visual Assets", "Logos & Branding"
        if re.search(r"login|signup|regis|register|ui|mockup|wireframe|dashboard", lower_name):
            return "Visual Assets", "UI & Web Mockups"
        return "Visual Assets", "Photos"

    # 12. Academic Notes / Syllabus / Timetable / Notices
    if re.search(r"\b(?:syllabus|course\s*outline|course\s*credits)\b", extended_header + " " + lower_name):
        return "Academic", "Syllabus"
    if re.search(r"\b(?:timetable|time\s*table|exam\s*schedule|class\s*schedule)\b", extended_header + " " + lower_name):
        return "Academic", "Timetables"
    if re.search(r"\b(?:lecture\s*notes|unit\s*1|module\s*1|study\s*material)\b", extended_header + " " + lower_name):
        return "Academic", "Notes"

    return "Other", "General Documents"
