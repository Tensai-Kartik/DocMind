import re
from typing import Dict, Any, List

def generate_search_explanation(
    query: str,
    doc: Dict[str, Any],
    semantic_score: float,
    lexical_score: float,
    metadata_score: float
) -> Dict[str, Any]:
    """
    Generates genuine, non-fabricated explainability metrics and reasons.
    """
    reasons: List[str] = []
    q_lower = query.lower()
    q_words = [w.strip('\'"*:()^~') for w in q_lower.split() if len(w.strip('\'"*:()^~')) > 2]

    # 1. Document Type check
    doc_type_matched = False
    doc_type = doc.get("document_type") or doc.get("subcategory") or ""
    if doc_type and doc_type.lower() in q_lower:
        doc_type_matched = True
        reasons.append(f'Document type "{doc_type}" matched query')

    # 2. Semester check
    semester_matched = False
    doc_sem = doc.get("semester")
    if doc_sem is not None:
        sem_tokens = [f"sem {doc_sem}", f"sem{doc_sem}", f"semester {doc_sem}", f"{doc_sem}th sem", f"{doc_sem}th semester"]
        if any(tok in q_lower for tok in sem_tokens):
            semester_matched = True
            reasons.append(f"Semester {doc_sem} detected")

    # 3. Year check
    year_matched = False
    doc_year = doc.get("academic_year")
    if doc_year and any(y in q_lower for y in [doc_year, doc_year[:4]]):
        year_matched = True
        reasons.append(f"Academic year {doc_year} matched")

    # 4. Subject check
    doc_subj = doc.get("subject")
    if doc_subj and (doc_subj.lower() in q_lower or any(w in q_lower for w in doc_subj.lower().split())):
        reasons.append(f'Subject "{doc_subj}" identified in document')

    # 5. Entity & Institution check
    entity_matched = False
    doc_inst = doc.get("institution")
    if doc_inst and any(w in q_lower for w in doc_inst.lower().split() if len(w) > 3):
        entity_matched = True
        reasons.append(f'Institution "{doc_inst}" matched')

    # 6. Keyword overlap check
    matched_keywords = []
    text_preview = (doc.get("text_preview") or "").lower()
    filename_lower = doc.get("filename", "").lower()
    
    for word in q_words:
        if word in filename_lower:
            matched_keywords.append(f'"{word}" in filename')
        elif word in text_preview:
            matched_keywords.append(f'"{word}" in text')

    if matched_keywords:
        reasons.append(f"Keyword match: {', '.join(matched_keywords[:3])}")

    # Fallback explanation if semantic similarity is primary driver
    if not reasons and semantic_score >= 0.65:
        reasons.append(f"High semantic content similarity ({int(semantic_score * 100)}%) to your query")

    # Calculate integer percentages
    sem_pct = int(round(semantic_score * 100))
    lex_pct = int(round(lexical_score * 100))

    return {
        "semantic_similarity": sem_pct,
        "keyword_match": lex_pct,
        "document_type_match": doc_type_matched,
        "semester_match": semester_matched,
        "year_match": year_matched,
        "entity_match": entity_matched,
        "reasons": reasons
    }
