import re
from typing import Dict, Any, List

def parse_search_query(raw_query: str) -> Dict[str, Any]:
    """
    Extracts structured filters and cleans the query for semantic and lexical engines.
    Supports inline syntax like:
      - type:pdf
      - category:financial
      - sem:5
      - year:2026
    """
    filters = {}
    clean_parts = []

    tokens = raw_query.strip().split()
    for token in tokens:
        if ":" in token:
            key, val = token.split(":", 1)
            key_lower = key.lower()
            val_lower = val.lower().strip()
            if key_lower in {"type", "ext"}:
                filters["extension"] = f".{val_lower.lstrip('.')}"
            elif key_lower in {"category", "cat"}:
                filters["category"] = val.capitalize()
            elif key_lower in {"subcat", "subcategory", "doctype"}:
                filters["document_type"] = val
            elif key_lower in {"sem", "semester"}:
                try:
                    filters["semester"] = int(val_lower)
                except ValueError:
                    pass
            elif key_lower in {"year", "yr"}:
                filters["academic_year"] = val
            else:
                clean_parts.append(token)
        else:
            clean_parts.append(token)

    cleaned_query = " ".join(clean_parts).strip()
    return {
        "raw_query": raw_query,
        "clean_query": cleaned_query or raw_query,
        "filters": filters
    }
