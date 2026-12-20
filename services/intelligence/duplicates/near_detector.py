import difflib
import logging
from typing import List, Dict, Any, Optional
from services.intelligence.db.database import db

logger = logging.getLogger("docmind.near_duplicates")

def compute_text_shingle_similarity(text1: str, text2: str) -> float:
    if not text1 or not text2:
        return 0.0
    # Clean words
    words1 = text1.lower().split()
    words2 = text2.lower().split()
    if not words1 or not words2:
        return 0.0

    # Shingles of length 3
    s1 = set(tuple(words1[i:i+3]) for i in range(max(1, len(words1) - 2)))
    s2 = set(tuple(words2[i:i+3]) for i in range(max(1, len(words2) - 2)))

    intersection = len(s1.intersection(s2))
    union = len(s1.union(s2))
    if union == 0:
        return 0.0
    return float(intersection) / float(union)

def get_near_duplicates(session_id: Optional[str] = None, min_similarity: float = 0.70) -> List[Dict[str, Any]]:
    docs = db.get_all_documents(session_id=session_id)
    near_pairs = []
    seen_hashes = set()

    # Filter out empty texts and pair up candidates
    valid_docs = [d for d in docs if (d.get("text_preview") or "").strip()]

    for i in range(len(valid_docs)):
        for j in range(i + 1, len(valid_docs)):
            d1 = valid_docs[i]
            d2 = valid_docs[j]

            # If identical SHA-256, it's an exact duplicate, not near-duplicate
            if d1["sha256_hash"] == d2["sha256_hash"]:
                continue

            # Quick heuristic: same category or same subject or same type
            same_type = (d1.get("document_type") and d1.get("document_type") == d2.get("document_type"))
            same_cat = (d1.get("category") and d1.get("category") == d2.get("category"))
            same_subj = (d1.get("subject") and d1.get("subject") == d2.get("subject"))

            # Calculate similarity
            t1 = d1.get("text_preview", "")
            t2 = d2.get("text_preview", "")
            
            # SequenceMatcher ratio for robust character/word similarity
            matcher = difflib.SequenceMatcher(None, t1[:1000], t2[:1000])
            sim = matcher.ratio()

            # Boost slightly if same subject/type metadata
            if same_subj:
                sim = min(0.99, sim + 0.10)
            elif same_type:
                sim = min(0.99, sim + 0.05)

            if sim >= min_similarity:
                sim_pct = round(sim * 100, 1)

                # Generate diff snippet for the Compare interface
                lines1 = [l.strip() for l in t1.splitlines() if l.strip()]
                lines2 = [l.strip() for l in t2.splitlines() if l.strip()]
                diff = list(difflib.unified_diff(lines1[:10], lines2[:10], lineterm="", fromfile=d1["filename"], tofile=d2["filename"]))

                near_pairs.append({
                    "id": f"{d1['id']}_{d2['id']}",
                    "similarity": sim_pct,
                    "doc1": d1,
                    "doc2": d2,
                    "diff": diff[:15],
                    "comparison": {
                        "size_diff_bytes": abs(d1["size_bytes"] - d2["size_bytes"]),
                        "same_subject": bool(same_subj),
                        "same_type": bool(same_type),
                        "ocr_performed": bool(d1.get("ocr_applied") or d2.get("ocr_applied"))
                    }
                })

    near_pairs.sort(key=lambda x: x["similarity"], reverse=True)
    return near_pairs
