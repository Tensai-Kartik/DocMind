import logging
from typing import List, Dict, Any, Optional
from services.intelligence.db.database import db
from services.intelligence.embeddings.vector_store import vector_store
from services.intelligence.search.query_parser import parse_search_query
from services.intelligence.search.explainability import generate_search_explanation
from services.intelligence.config import (
    DEFAULT_SEMANTIC_WEIGHT,
    DEFAULT_LEXICAL_WEIGHT,
    DEFAULT_METADATA_WEIGHT
)

logger = logging.getLogger("docmind.search")

class HybridSearchEngine:
    def __init__(
        self,
        semantic_weight: float = DEFAULT_SEMANTIC_WEIGHT,
        lexical_weight: float = DEFAULT_LEXICAL_WEIGHT,
        metadata_weight: float = DEFAULT_METADATA_WEIGHT
    ):
        self.semantic_weight = semantic_weight
        self.lexical_weight = lexical_weight
        self.metadata_weight = metadata_weight

    def search(
        self,
        query: str,
        mode: str = "hybrid",
        filters: Optional[Dict[str, Any]] = None,
        top_k: int = 30,
        session_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Executes hybrid, semantic, or lexical search with FTS5 + SQL substring + dense vector fusion.
        """
        parsed = parse_search_query(query)
        clean_q = parsed["clean_query"] or query.strip()
        active_filters = {**parsed["filters"], **(filters or {})}

        if not query.strip():
            all_docs = db.get_all_documents(session_id=session_id)
            filtered = [d for d in all_docs if self._passes_filters(d, active_filters)]
            return [
                {
                    **doc,
                    "is_recent": True,
                    "score": 100,
                    "match_score": 100,
                    "text_snippet": doc.get("text_preview", ""),
                    "snippet": doc.get("text_preview", ""),
                    "explanation": {"reasons": ["Indexed local document"]}
                }
                for doc in filtered[:top_k]
            ]

        # 1. Lexical Retrieval (FTS5 BM25 + SQL Substring fallback for partial names/codes)
        lexical_candidates: Dict[int, Dict[str, Any]] = {}
        if mode in {"hybrid", "lexical"}:
            try:
                fts_results = db.search_fts(clean_q, limit=60, session_id=session_id)
                for r in fts_results:
                    lexical_candidates[r["id"]] = {
                        "doc": r,
                        "lexical_score": r.get("lexical_score", 0.6),
                        "snippet": r.get("snippet", "")
                    }
            except Exception as fts_err:
                logger.warning(f"FTS search error: {fts_err}")

            # Always augment with case-insensitive substring search (handles "potter" in "harrypotter.pdf", course codes, etc.)
            try:
                sub_results = db.search_substring(clean_q, limit=60, session_id=session_id)
                for r in sub_results:
                    doc_id = r["id"]
                    sub_score = r.get("lexical_score", 0.5)
                    if doc_id in lexical_candidates:
                        lexical_candidates[doc_id]["lexical_score"] = max(lexical_candidates[doc_id]["lexical_score"], sub_score)
                    else:
                        lexical_candidates[doc_id] = {
                            "doc": r,
                            "lexical_score": sub_score,
                            "snippet": r.get("text_preview", "")
                        }
            except Exception as sub_err:
                logger.warning(f"Substring search error: {sub_err}")

        # 2. Semantic Retrieval (Vector Store - wrapped safely so it NEVER crashes search)
        semantic_candidates: Dict[int, float] = {}
        if mode in {"hybrid", "semantic"}:
            try:
                vec_results = vector_store.search_semantic(clean_q, top_k=60)
                for doc_id, score in vec_results:
                    semantic_candidates[doc_id] = score
            except Exception as sem_err:
                logger.warning(f"Semantic search skipped: {sem_err}")

        # 3. Candidate Union
        all_candidate_ids = set(lexical_candidates.keys()) | set(semantic_candidates.keys())

        ranked_results = []
        for doc_id in all_candidate_ids:
            doc = lexical_candidates.get(doc_id, {}).get("doc")
            if not doc:
                doc = db.get_document_by_id(doc_id)
            if not doc:
                continue

            if session_id and doc.get("session_id") != session_id:
                continue
            if not session_id and doc.get("is_web_temp"):
                continue

            if not self._passes_filters(doc, active_filters):
                continue

            lex_score = lexical_candidates.get(doc_id, {}).get("lexical_score", 0.0)
            sem_score = semantic_candidates.get(doc_id, 0.0)
            meta_score = self._compute_metadata_score(doc, clean_q, active_filters)

            if mode == "semantic":
                final_score = sem_score
            elif mode == "lexical":
                final_score = max(lex_score, meta_score * 0.8)
            else:  # hybrid
                # Calibrated fusion: strong lexical or metadata hits shouldn't be dragged down when vector store is warming up
                weighted = (
                    (self.semantic_weight * sem_score) +
                    (self.lexical_weight * lex_score) +
                    (self.metadata_weight * meta_score)
                )
                final_score = max(weighted, lex_score * 0.92, meta_score * 0.85)

            final_score = max(0.10, min(0.99, final_score))
            match_pct = int(round(final_score * 100))

            explanation = generate_search_explanation(
                query=query,
                doc=doc,
                semantic_score=sem_score,
                lexical_score=lex_score,
                metadata_score=meta_score
            )

            snippet = lexical_candidates.get(doc_id, {}).get("snippet", "") or doc.get("text_preview", "")
            full_text = db.get_document_full_text(doc_id) or doc.get("text_preview", "")

            ranked_results.append({
                **doc,
                "score": match_pct,
                "match_score": match_pct,
                "snippet": snippet,
                "text_snippet": snippet,
                "text_content": full_text[:15000],
                "explanation": explanation
            })

        ranked_results.sort(key=lambda x: x["score"], reverse=True)
        return ranked_results[:top_k]

    def _passes_filters(self, doc: Dict[str, Any], filters: Dict[str, Any]) -> bool:
        if "extension" in filters and filters["extension"]:
            req_ext = str(filters["extension"]).lower().strip()
            doc_ext = (doc.get("extension") or "").lower()
            if req_ext in {"pdf", ".pdf"}:
                if doc_ext != ".pdf": return False
            elif req_ext in {"word", "docx", ".docx", ".doc"}:
                if doc_ext not in {".docx", ".doc"}: return False
            elif req_ext in {"slides", "pptx", ".pptx", ".ppt"}:
                if doc_ext not in {".pptx", ".ppt"}: return False
            elif req_ext in {"sheets", "csv", "xlsx", ".xlsx", ".csv", ".xls"}:
                if doc_ext not in {".xlsx", ".xls", ".csv"}: return False
            elif req_ext in {"images", "image", "img", ".png", ".jpg", ".jpeg", ".webp"}:
                if doc_ext not in {".png", ".jpg", ".jpeg", ".webp", ".gif"}: return False
            elif req_ext in {"text", "txt", ".txt", ".md"}:
                if doc_ext not in {".txt", ".md"}: return False
            else:
                if not req_ext.startswith("."): req_ext = f".{req_ext}"
                if doc_ext != req_ext: return False
        if "category" in filters and (doc.get("category") or "").lower() != filters["category"].lower():
            return False
        if "document_type" in filters and (doc.get("document_type") or "").lower() != filters["document_type"].lower():
            return False
        if "semester" in filters and doc.get("semester") != filters["semester"]:
            return False
        if "academic_year" in filters and doc.get("academic_year") != filters["academic_year"]:
            return False
        return True

    def _compute_metadata_score(self, doc: Dict[str, Any], query: str, filters: Dict[str, Any]) -> float:
        score = 0.0
        q_lower = query.lower()
        terms = [t for t in q_lower.split() if len(t) >= 2]

        fn = (doc.get("filename") or "").lower()
        subj = (doc.get("subject") or "").lower()
        dtype = (doc.get("document_type") or "").lower()
        cat = (doc.get("category") or "").lower()

        if q_lower in fn or (terms and all(t in fn for t in terms)):
            score += 0.55
        if subj and (q_lower in subj or subj in q_lower):
            score += 0.45
        if dtype and (dtype in q_lower or q_lower in dtype):
            score += 0.35
        if cat and cat in q_lower:
            score += 0.20
        if doc.get("semester") is not None and f"sem {doc['semester']}" in q_lower:
            score += 0.20

        return min(1.0, score)

search_engine = HybridSearchEngine()
