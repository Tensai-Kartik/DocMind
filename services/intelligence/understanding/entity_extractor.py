import re
from pathlib import Path
from typing import Dict, Any, List, Optional
from collections import Counter

SEMESTER_MAP = {
    "1": 1, "i": 1, "1st": 1, "first": 1,
    "2": 2, "ii": 2, "2nd": 2, "second": 2,
    "3": 3, "iii": 3, "3rd": 3, "third": 3,
    "4": 4, "iv": 4, "4th": 4, "fourth": 4,
    "5": 5, "v": 5, "5th": 5, "fifth": 5,
    "6": 6, "vi": 6, "6th": 6, "sixth": 6,
    "7": 7, "vii": 7, "7th": 7, "seventh": 7,
    "8": 8, "viii": 8, "8th": 8, "eighth": 8,
}

UPPER_ACRONYMS = {"AI", "ML", "OS", "CN", "DBMS", "SQL", "OOP", "OOPS", "DSA", "COA", "TOC", "CD", "SE", "IOT", "UI", "UX", "API", "NLP", "CV", "AFTN", "AFIN", "PAN", "GST", "ATKT", "CBCS"}

STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "from", "have", "were", "what",
    "when", "where", "which", "your", "them", "about", "into", "their", "will",
    "would", "there", "could", "been", "then", "some", "other", "page", "date"
}

def to_title_case(s: str) -> str:
    words = re.sub(r"[_\-]+", " ", s).strip().split()
    out = []
    for w in words:
        clean_u = re.sub(r"[^A-Za-z0-9]", "", w).upper()
        if clean_u in UPPER_ACRONYMS:
            out.append(clean_u)
        else:
            out.append(w.capitalize())
    return " ".join(out)

def extract_semester(text: str, filename: str) -> Optional[int]:
    lines = [l.strip() for l in (text or "").splitlines() if l.strip()]
    header = " ".join(lines[:30]).lower()
    sources = [header, filename.lower(), (text or "")[:3000].lower()]
    patterns = [
        r"\b(?:semester|sem\.?)\s*[-–:\s]*\s*(viii|vii|vi|iv|v|iii|ii|i|[1-8])(?:\b|st|nd|rd|th)",
        r"\b(viii|vii|vi|iv|v|iii|ii|i)\s*[-–]?\s*(?:semester|sem\.?)\b",
        r"\b(first|second|third|fourth|fifth|sixth|seventh|eighth|1st|2nd|3rd|4th|5th|6th|7th|8th)\s*[-–]?\s*(?:semester|sem\.?)\b",
        r"\bsem(?:ester)?\s*[-_]?\s*([1-8])\b",
    ]
    for src in sources:
        for pat in patterns:
            m = re.search(pat, src, re.I)
            if m and m.group(1):
                val = SEMESTER_MAP.get(m.group(1).lower())
                if val:
                    return val
    return None

def extract_exam_season(text: str, filename: str) -> Optional[str]:
    lines = [l.strip() for l in (text or "").splitlines() if l.strip()]
    sources = [" ".join(lines[:30]), filename, (text or "")[:3000]]
    for src in sources:
        if re.search(r"\b(?:winter|win[-\s]?(?:20)?[1-3][0-9])\b", src, re.I):
            return "Winter"
        if re.search(r"\b(?:summer|sum[-\s]?(?:20)?[1-3][0-9])\b", src, re.I):
            return "Summer"
        if re.search(r"\bspring\b", src, re.I):
            return "Spring"
        if re.search(r"\b(?:autumn|fall)\b", src, re.I):
            return "Autumn"
        if re.search(r"(?:^|[\s_\-\(\[])w[-\s]?(?:20)?[1-3][0-9](?:\b|[\)\]])", src, re.I):
            return "Winter"
        if re.search(r"(?:^|[\s_\-\(\[])s[-\s]?(?:20)?[1-3][0-9](?:\b|[\)\]])", src, re.I):
            return "Summer"
    date_header = " ".join(lines[:30]) + " " + filename
    if re.search(r"\b(?:nov(?:ember)?|dec(?:ember)?|oct\s*[-/]\s*nov|nov\s*[-/]\s*dec)\b[\s,.\-/]*(?:20)?[1-3][0-9]\b", date_header, re.I):
        return "Winter"
    if re.search(r"\b(?:apr(?:il)?|may|jun(?:e)?|apr\s*[-/]\s*may|may\s*[-/]\s*jun)\b[\s,.\-/]*(?:20)?[1-3][0-9]\b", date_header, re.I):
        return "Summer"
    return None

def extract_exam_mode(text: str, filename: str) -> Optional[str]:
    lines = [l.strip() for l in (text or "").splitlines() if l.strip()]
    sources = [" ".join(lines[:30]), filename, (text or "")[:2500]]
    for src in sources:
        if re.search(r"\bregular\s*[\/&,\-]\s*(?:supplementary|suppl\.?|supp\.?|backlog|re-?appear|atkt)\b", src, re.I):
            return "Regular_Supplementary"
        if re.search(r"\b(?:supplementary|suppl\.?|supp\.?)\b", src, re.I):
            return "Supplementary"
        if re.search(r"\b(?:re-?appear|reappear)\b", src, re.I):
            return "Reappear"
        if re.search(r"\bbacklog\b", src, re.I):
            return "Backlog"
        if re.search(r"\ba\.?t\.?k\.?t\.?\b", src, re.I):
            return "ATKT"
        if re.search(r"\bimprovement\b", src, re.I):
            return "Improvement"
        if re.search(r"\bregular\b", src, re.I):
            return "Regular"
    return None

def extract_academic_year(text: str, filename: str) -> Optional[str]:
    lines = [l.strip() for l in (text or "").splitlines() if l.strip()]
    window = re.sub(r"\s+", " ", " ".join(lines[:30]) + " " + (text or "")[:4000])

    # Priority 1: Explicit season + examination + year
    m = re.search(r"\b(?:winter|summer|spring|autumn|monsoon)\s*(?:examination|exam)?[\s\-–:,/]{0,16}(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*[\-–:,]?\s*)?(20[1-3][0-9])\b", window, re.I)
    if m:
        return m.group(1)

    # Priority 2: Month + year
    m = re.search(r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z./\-\s]{0,10}\b(20[1-3][0-9])\b", " ".join(lines[:30]) + " " + filename, re.I)
    if m:
        return m.group(1)

    # Priority 3: Short codes W-23 / S-24
    m = re.search(r"(?:^|[\s_\-\(\[])[ws][-\s]?(20[1-3][0-9]|[1-3][0-9])(?:\b|[\)\]])", window + " " + filename, re.I)
    if m:
        return f"20{m.group(1)}" if len(m.group(1)) == 2 else m.group(1)

    # Priority 4: Academic range 2024-25 or single 20xx
    for line in lines[:25]:
        if re.search(r"\b(?:pattern|scheme|syllabus|regulation|copyright|edition|date\s*:)\b", line, re.I):
            continue
        m = re.search(r"\b(20[1-3][0-9])\b", line)
        if m:
            return m.group(1)

    m = re.search(r"\b(20[1-3][0-9])\b", filename)
    if m:
        return m.group(1)
    return None

def clean_subject_candidate(raw: str) -> str:
    s = raw.strip()
    s = re.sub(r"^(?:subject\s*(?:code\s*(?:&|and)\s*name|name\s*(?:&|and)\s*code|with\s*subject\s*code|name|title)?|paper\s*(?:code\s*(?:&|and)\s*name|name|title)?|course\s*(?:name|title)|title)\s*[:\-–]\s*", "", s, flags=re.I)
    s = re.sub(r"\s+\b(?:semester|sem\.?|branch|max\.?\s*marks|marks|duration|time|date)\s*[:\-–].*$", "", s, flags=re.I)

    # Handle "BTCOE705B (Deep Learning)"
    m_paren = re.match(r"^[(\[]?[A-Z]{2,8}\d{2,5}[A-Z0-9_()\-]*[)\]]?\s*[\-–:/]?\s*\(([A-Za-z][A-Za-z0-9\s&,\-+#]{2,60})\)\s*$", s, re.I)
    if m_paren:
        s = m_paren.group(1).strip()

    s = re.sub(r"^\s*\([A-Z0-9_\-]{3,18}\)\s*[\-–:/]?\s*", "", s, flags=re.I)
    s = re.sub(r"^\s*(?:[A-Z]{2,8}[-\s]?\d{2,5}(?:\([A-Z0-9]+\)|[A-Z0-9_]{0,6})|\d{4,8})\s*[\-–:/]?\s*", "", s, flags=re.I)
    s = re.sub(r"^(?:open\s+elective|professional\s+elective|program\s+elective|elective(?:\s*[ivx1-4]+)?)\s*[\-–:/]\s*", "", s, flags=re.I)
    s = re.sub(r"\s*[\(\[][A-Z0-9_\-/\s]{2,18}[\)\]]\s*$", "", s, flags=re.I)
    s = re.sub(r"\s+[A-Z]{2,8}\d{2,5}[A-Z0-9_]*\s*$", "", s, flags=re.I)
    s = re.sub(r"\b(?:question\s*paper|question\s*bank|pyq|qp|end\s*sem(?:ester)?|mid\s*sem(?:ester)?|winter|summer|regular|supplementary|backlog|sem(?:ester)?\s*[1-8ivx]+|20[1-3][0-9]|copy)\b", " ", s, flags=re.I)
    s = re.sub(r"[^A-Za-z0-9\s&+#]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\s+\d{1,2}$", "", s).strip()
    if len(s) < 2:
        return ""
    return to_title_case(s)

def _is_degree_or_branch(val: str) -> bool:
    return bool(re.match(r"^(?:b\.?\s*tech|b\.?\s*e\.?|m\.?\s*tech|bachelor|master|diploma|b\.?\s*sc|bca|mca|mba|bba)\b", val.strip(), re.I) or re.search(r"\bbranch\s*[:\-]", val, re.I))

def extract_subject(text: str, filename: str, subcategory: str = "") -> Optional[str]:
    lines = [l.strip() for l in (text or "").splitlines() if l.strip()]
    stem = Path(filename).stem

    # Project Reports: extract cover page title
    if subcategory == "Project Reports":
        for line in lines[:15]:
            clean_l = re.sub(r"[^A-Za-z0-9\s]", " ", line).strip()
            if 3 <= len(clean_l) <= 70:
                if re.match(r"^(?:a\s+(?:mini\s+|major\s+|minor\s+)?project\s+report|project\s+report|report|thesis|synopsis|on|submitted|department|bachelor|master|faculty|university|institute|college|by|under\s+the\s+guidance)\b", clean_l, re.I):
                    continue
                return to_title_case(clean_l)

    # Question Banks: explicit Subject label or filename
    if subcategory == "Question Banks":
        for line in lines[:25]:
            m = re.match(r"^(?:subject(?:\s*code\s*(?:&|and)\s*name|\s*name|\s*title)?|course\s*name)\s*[:\-–]\s*(.+)$", line, re.I)
            if m and m.group(1) and not _is_degree_or_branch(m.group(1)):
                c = clean_subject_candidate(m.group(1))
                if len(c) >= 3:
                    return c
        c = clean_subject_candidate(stem)
        return c if len(c) >= 3 else None

    # Question Papers / General: Priority 1 — explicit Subject Code & Name / Subject with Subject Code / Subject Name / Subject / Paper Name
    label_pat = re.compile(r"^(?:subject\s*(?:code\s*(?:&|and)\s*name|name\s*(?:&|and)\s*code|with\s*subject\s*code|name|title)?|paper\s*(?:code\s*(?:&|and)\s*name|name|title)?|course\s*(?:name|title))\s*[:\-–]\s*(.*)$", re.I)
    for i, line in enumerate(lines[:100]):
        m = label_pat.match(line)
        if m:
            val = (m.group(1) or "").strip()
            if len(val) < 3 and i + 1 < len(lines):
                nxt = lines[i + 1].strip()
                if not re.match(r"^(?:max\.?\s*marks|marks|date|duration|time|instructions)", nxt, re.I):
                    val = nxt
            if val and not _is_degree_or_branch(val):
                cleaned = clean_subject_candidate(val)
                if 3 <= len(cleaned) <= 70 and not re.match(r"^(?:code|no|number|marks|time|hours|cse|it)$", cleaned, re.I):
                    return cleaned

    # Priority 2 — code-prefixed line
    for line in lines[:30]:
        if _is_degree_or_branch(line):
            continue
        m = re.match(r"^[(\[]?(?:[A-Z]{2,8}[-\s]?\d{3,5}(?:\([A-Z0-9]+\)|[A-Z0-9_]{0,5})|\d{5,8})[)\]]?\s*[:\-–/]?\s+([A-Za-z][A-Za-z0-9\s&,\-()+#]{3,65})$", line)
        if m and m.group(1):
            cleaned = clean_subject_candidate(m.group(1))
            if len(cleaned) >= 3 and not re.search(r"university|college|institute|examination|semester|branch|department|marks|time|hours", cleaned, re.I):
                return cleaned

    # Priority 3 — clean filename subject fallback
    if not re.match(r"^(?:doc|scan|file|img|image|qp|pyq|paper|untitled|temp)\d*$", stem.lower()):
        cleaned_fn = clean_subject_candidate(stem)
        if len(cleaned_fn) >= 3:
            return cleaned_fn

    return None

def extract_amount(text: str) -> Optional[str]:
    match_inr = re.search(r"(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{2})?)", (text or "")[:15000])
    if match_inr:
        return f"₹{match_inr.group(1)}"
    match_usd = re.search(r"\$\s*([\d,]+(?:\.\d{2})?)", (text or "")[:15000])
    if match_usd:
        return f"${match_usd.group(1)}"
    return None

def extract_institution(text: str) -> Optional[str]:
    match = re.search(r"\b([A-Z][A-Za-z\s&.,]{3,55}(?:University|College|Institute|Academy))\b", (text or "")[:8000])
    if match:
        return match.group(1).strip()
    return None

def extract_organization(text: str) -> Optional[str]:
    match = re.search(r"\b([A-Z][A-Za-z0-9\s&]{2,30}(?:Ltd|Pvt Ltd|Inc|LLC|Corporation|Technologies|Solutions|Labs|Bank))\b", (text or "")[:8000])
    if match:
        return match.group(1).strip()
    if re.search(r"blockseblock", (text or ""), re.I):
        return "BlockseBlock"
    return None

def extract_keywords(text: str, top_k: int = 10) -> List[str]:
    words = re.findall(r"\b[a-zA-Z]{4,25}\b", (text or "").lower()[:20000])
    filtered = [w for w in words if w not in STOP_WORDS]
    counts = Counter(filtered)
    return [word for word, _ in counts.most_common(top_k)]

def extract_document_entities(text: str, filename: str, subcategory: str, page_count: int = 1) -> Dict[str, Any]:
    """
    Extracts structured entities including full PYQ nomenclature fields (subject, semester,
    exam_season, exam_mode, academic_year) with 100% parity with DocMind Web Engine.
    """
    sem = extract_semester(text, filename)
    acad_yr = extract_academic_year(text, filename)
    season = extract_exam_season(text, filename) if subcategory in {"Question Papers", "Question Banks"} else None
    mode = extract_exam_mode(text, filename) if subcategory in {"Question Papers", "Question Banks"} else None
    subj = extract_subject(text, filename, subcategory=subcategory)
    amount = extract_amount(text)
    inst = extract_institution(text)
    org = extract_organization(text)
    keywords = extract_keywords(text)

    if season and season not in keywords:
        keywords.insert(0, season)
    if mode and mode not in keywords:
        keywords.insert(0, mode)

    doc_type = subcategory or "Document"
    if subcategory == "Question Papers":
        doc_type = "Question Paper"
    elif subcategory == "Question Banks":
        doc_type = "Question Bank"
    elif subcategory == "Project Reports":
        doc_type = "Project Report"
    elif subcategory == "Offer Letters":
        doc_type = "Offer Letter"
    elif subcategory == "Resumes":
        doc_type = "Resume"
    elif subcategory == "Internship Certificates":
        doc_type = "Internship Completion Certificate"
    elif subcategory == "Bonafide Certificates":
        doc_type = "Bonafide Certificate"
    elif subcategory == "Category Certificates":
        doc_type = "Caste Certificate"
    elif subcategory == "Novels & Fiction":
        doc_type = "Book / Novel"

    return {
        "document_type": doc_type,
        "subject": subj,
        "semester": sem,
        "academic_year": acad_yr,
        "exam_season": season,
        "exam_mode": mode,
        "institution": inst,
        "organization": org,
        "amount": amount,
        "keywords": keywords,
        "topics": [t for t in [subj, season, mode] if t]
    }
