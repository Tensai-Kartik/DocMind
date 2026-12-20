import logging
from typing import List, Dict, Any, Optional
from services.intelligence.db.database import db

logger = logging.getLogger("docmind.exact_duplicates")

def get_exact_duplicates(session_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Returns grouped exact duplicates with recoverable disk space calculation.
    """
    groups = db.find_exact_duplicate_groups(session_id=session_id)
    total_recoverable_bytes = sum(g["recoverable_bytes"] for g in groups)
    total_copies = sum(g["copy_count"] for g in groups)

    return {
        "groups_count": len(groups),
        "total_duplicate_files": total_copies,
        "total_recoverable_bytes": total_recoverable_bytes,
        "total_recoverable_mb": round(total_recoverable_bytes / (1024 * 1024), 2),
        "groups": groups
    }
