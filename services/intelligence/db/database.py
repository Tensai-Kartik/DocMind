import sqlite3
import json
import logging
from typing import List, Dict, Any, Optional
from pathlib import Path
from datetime import datetime

from services.intelligence.config import DB_PATH

logger = logging.getLogger("docmind.db")

class Database:
    def __init__(self, db_path: Path = DB_PATH):
        self.db_path = str(db_path)
        self.init_db()

    def get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=30.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA synchronous = NORMAL;")
        return conn

    def init_db(self):
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            # Locations table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS locations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                path TEXT UNIQUE NOT NULL,
                label TEXT,
                file_count INTEGER DEFAULT 0,
                last_scanned_at TEXT,
                is_active INTEGER DEFAULT 1,
                status TEXT DEFAULT 'idle'
            );
            """)

            # Documents table (Metadata only, original file stays in place!)
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                path TEXT UNIQUE NOT NULL,
                filename TEXT NOT NULL,
                extension TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                sha256_hash TEXT NOT NULL,
                created_at TEXT,
                modified_at TEXT,
                indexed_at TEXT NOT NULL,
                document_type TEXT,
                category TEXT,
                subcategory TEXT,
                subject TEXT,
                semester INTEGER,
                academic_year TEXT,
                institution TEXT,
                organization TEXT,
                amount TEXT,
                keywords_json TEXT,
                topics_json TEXT,
                ocr_applied INTEGER DEFAULT 0,
                ocr_confidence REAL DEFAULT 0.0,
                text_preview TEXT,
                is_web_temp INTEGER DEFAULT 0,
                session_id TEXT
            );
            """)

            # Indexes for fast lookup
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_docs_hash ON documents(sha256_hash);")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_docs_category ON documents(category);")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_docs_doc_type ON documents(document_type);")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_docs_session ON documents(session_id);")

            # FTS5 lexical index
            cursor.execute("""
            CREATE VIRTUAL TABLE IF NOT EXISTS document_fts USING fts5(
                doc_id UNINDEXED,
                filename,
                content,
                subject,
                category,
                subcategory,
                keywords,
                tokenize = 'porter unicode61'
            );
            """)

            # Settings table
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """)

            # Sort history table for Undo
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS sort_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_id TEXT NOT NULL,
                applied_at TEXT NOT NULL,
                source_path TEXT NOT NULL,
                destination_path TEXT NOT NULL,
                undone INTEGER DEFAULT 0
            );
            """)

            # Audit and Activity Log for Summarizer
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS activity_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action_type TEXT NOT NULL,
                target_path TEXT NOT NULL,
                details_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """)

            conn.commit()

    # --- Location Management ---
    def add_location(self, path: str, label: Optional[str] = None) -> Dict[str, Any]:
        norm_path = str(Path(path).resolve())
        if not label:
            label = Path(norm_path).name or norm_path
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "INSERT INTO locations (path, label, last_scanned_at, status) VALUES (?, ?, ?, ?) "
                "ON CONFLICT(path) DO UPDATE SET label = excluded.label, is_active = 1",
                (norm_path, label, None, "idle")
            )
            conn.commit()
            return self.get_location_by_path(norm_path)

    def get_locations(self) -> List[Dict[str, Any]]:
        with self.get_connection() as conn:
            cursor = conn.cursor()
            rows = cursor.execute("SELECT * FROM locations WHERE is_active = 1 ORDER BY id ASC").fetchall()
            return [dict(r) for r in rows]

    def get_location_by_path(self, path: str) -> Optional[Dict[str, Any]]:
        norm_path = str(Path(path).resolve())
        with self.get_connection() as conn:
            cursor = conn.cursor()
            row = cursor.execute("SELECT * FROM locations WHERE path = ?", (norm_path,)).fetchone()
            return dict(row) if row else None

    def update_location_scan_stats(self, path: str, file_count: int, status: str = "idle"):
        norm_path = str(Path(path).resolve())
        now_str = datetime.now().isoformat()
        with self.get_connection() as conn:
            conn.execute(
                "UPDATE locations SET file_count = ?, last_scanned_at = ?, status = ? WHERE path = ?",
                (file_count, now_str, status, norm_path)
            )
            conn.commit()

    def remove_location(self, loc_id: int):
        with self.get_connection() as conn:
            # Mark inactive or delete
            row = conn.execute("SELECT path FROM locations WHERE id = ?", (loc_id,)).fetchone()
            if row:
                loc_path = row["path"]
                conn.execute("DELETE FROM locations WHERE id = ?", (loc_id,))
                # Remove documents under this location
                self._remove_documents_under_prefix(conn, loc_path)
                conn.commit()

    def _remove_documents_under_prefix(self, conn: sqlite3.Connection, prefix: str):
        rows = conn.execute("SELECT id FROM documents WHERE path LIKE ?", (f"{prefix}%",)).fetchall()
        doc_ids = [r["id"] for r in rows]
        if doc_ids:
            placeholders = ",".join("?" * len(doc_ids))
            conn.execute(f"DELETE FROM documents WHERE id IN ({placeholders})", doc_ids)
            conn.execute(f"DELETE FROM document_fts WHERE doc_id IN ({placeholders})", doc_ids)

    # --- Document Management ---
    def get_document_by_path(self, path: str) -> Optional[Dict[str, Any]]:
        with self.get_connection() as conn:
            row = conn.execute("SELECT * FROM documents WHERE path = ?", (path,)).fetchone()
            return dict(row) if row else None

    def get_document_by_hash(self, sha256_hash: str) -> Optional[Dict[str, Any]]:
        with self.get_connection() as conn:
            row = conn.execute("SELECT * FROM documents WHERE sha256_hash = ? LIMIT 1", (sha256_hash,)).fetchone()
            return dict(row) if row else None

    def get_document_by_id(self, doc_id: int) -> Optional[Dict[str, Any]]:
        with self.get_connection() as conn:
            row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
            return dict(row) if row else None

    def get_all_documents(self, session_id: Optional[str] = None) -> List[Dict[str, Any]]:
        with self.get_connection() as conn:
            if session_id:
                rows = conn.execute("SELECT * FROM documents WHERE session_id = ? ORDER BY id DESC", (session_id,)).fetchall()
            else:
                rows = conn.execute("SELECT * FROM documents WHERE is_web_temp = 0 ORDER BY id DESC").fetchall()
            return [dict(r) for r in rows]

    def insert_or_update_document(self, doc: Dict[str, Any], full_text: str = "") -> int:
        now_str = datetime.now().isoformat()
        with self.get_connection() as conn:
            cursor = conn.cursor()
            existing = cursor.execute("SELECT id FROM documents WHERE path = ?", (doc["path"],)).fetchone()

            keywords_json = json.dumps(doc.get("keywords", []))
            topics_json = json.dumps(doc.get("topics", []))

            if existing:
                doc_id = existing["id"]
                cursor.execute("""
                UPDATE documents SET
                    filename = ?, extension = ?, size_bytes = ?, sha256_hash = ?,
                    created_at = ?, modified_at = ?, indexed_at = ?,
                    document_type = ?, category = ?, subcategory = ?,
                    subject = ?, semester = ?, academic_year = ?,
                    institution = ?, organization = ?, amount = ?,
                    keywords_json = ?, topics_json = ?,
                    ocr_applied = ?, ocr_confidence = ?, text_preview = ?,
                    is_web_temp = ?, session_id = ?
                WHERE id = ?
                """, (
                    doc["filename"], doc["extension"], doc["size_bytes"], doc["sha256_hash"],
                    doc.get("created_at"), doc.get("modified_at"), now_str,
                    doc.get("document_type"), doc.get("category"), doc.get("subcategory"),
                    doc.get("subject"), doc.get("semester"), doc.get("academic_year"),
                    doc.get("institution"), doc.get("organization"), doc.get("amount"),
                    keywords_json, topics_json,
                    1 if doc.get("ocr_applied") else 0, doc.get("ocr_confidence", 0.0),
                    doc.get("text_preview", "")[:500],
                    1 if doc.get("is_web_temp") else 0, doc.get("session_id"),
                    doc_id
                ))
                # Update FTS5
                cursor.execute("DELETE FROM document_fts WHERE doc_id = ?", (str(doc_id),))
            else:
                cursor.execute("""
                INSERT INTO documents (
                    path, filename, extension, size_bytes, sha256_hash,
                    created_at, modified_at, indexed_at,
                    document_type, category, subcategory,
                    subject, semester, academic_year,
                    institution, organization, amount,
                    keywords_json, topics_json,
                    ocr_applied, ocr_confidence, text_preview,
                    is_web_temp, session_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    doc["path"], doc["filename"], doc["extension"], doc["size_bytes"], doc["sha256_hash"],
                    doc.get("created_at"), doc.get("modified_at"), now_str,
                    doc.get("document_type"), doc.get("category"), doc.get("subcategory"),
                    doc.get("subject"), doc.get("semester"), doc.get("academic_year"),
                    doc.get("institution"), doc.get("organization"), doc.get("amount"),
                    keywords_json, topics_json,
                    1 if doc.get("ocr_applied") else 0, doc.get("ocr_confidence", 0.0),
                    doc.get("text_preview", "")[:500],
                    1 if doc.get("is_web_temp") else 0, doc.get("session_id")
                ))
                doc_id = cursor.lastrowid

            # Insert into FTS5
            kw_str = " ".join(doc.get("keywords", []))
            cursor.execute("""
            INSERT INTO document_fts (doc_id, filename, content, subject, category, subcategory, keywords)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (
                str(doc_id),
                doc["filename"],
                full_text[:50000],
                doc.get("subject") or "",
                doc.get("category") or "",
                doc.get("subcategory") or "",
                kw_str
            ))

            conn.commit()
            return doc_id

    def update_document_path(self, old_path: str, new_path: str, new_filename: str):
        with self.get_connection() as conn:
            conn.execute(
                "UPDATE documents SET path = ?, filename = ? WHERE path = ?",
                (new_path, new_filename, old_path)
            )
            # Update FTS filename
            row = conn.execute("SELECT id FROM documents WHERE path = ?", (new_path,)).fetchone()
            if row:
                conn.execute(
                    "UPDATE document_fts SET filename = ? WHERE doc_id = ?",
                    (new_filename, str(row["id"]))
                )
            conn.commit()

    def remove_document_by_path(self, path: str):
        with self.get_connection() as conn:
            row = conn.execute("SELECT id FROM documents WHERE path = ?", (path,)).fetchone()
            if row:
                doc_id = row["id"]
                conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
                conn.execute("DELETE FROM document_fts WHERE doc_id = ?", (str(doc_id),))
                conn.commit()

    def remove_documents_by_session(self, session_id: str):
        with self.get_connection() as conn:
            rows = conn.execute("SELECT id FROM documents WHERE session_id = ?", (session_id,)).fetchall()
            doc_ids = [r["id"] for r in rows]
            if doc_ids:
                placeholders = ",".join("?" * len(doc_ids))
                conn.execute(f"DELETE FROM documents WHERE id IN ({placeholders})", doc_ids)
                conn.execute(f"DELETE FROM document_fts WHERE doc_id IN ({placeholders})", doc_ids)
                conn.commit()

    # --- FTS Lexical Search ---
    def search_fts(self, query: str, limit: int = 50, session_id: Optional[str] = None) -> List[Dict[str, Any]]:
        # Sanitize query for FTS5
        clean_terms = [t.strip('\'"*:()^~') for t in query.split() if t.strip('\'"*:()^~')]
        if not clean_terms:
            return []
        
        # Use prefix match on each token with OR/NEAR
        fts_match_query = " OR ".join([f'"{t}"*' for t in clean_terms])
        
        with self.get_connection() as conn:
            cursor = conn.cursor()
            sql = """
            SELECT 
                d.*,
                fts.rank AS bm25_rank,
                snippet(document_fts, 2, '<mark>', '</mark>', '...', 20) AS snippet
            FROM document_fts fts
            JOIN documents d ON d.id = CAST(fts.doc_id AS INTEGER)
            WHERE document_fts MATCH ?
            """
            params = [fts_match_query]
            if session_id:
                sql += " AND d.session_id = ?"
                params.append(session_id)
            else:
                sql += " AND d.is_web_temp = 0"
            sql += " ORDER BY fts.rank ASC LIMIT ?"
            params.append(limit)
            
            try:
                rows = cursor.execute(sql, params).fetchall()
                results = []
                for r in rows:
                    res = dict(r)
                    # Normalize BM25 score (FTS5 rank is negative, closer to 0 is better or lower is better)
                    raw_rank = abs(float(res.get("bm25_rank", 1.0)))
                    lexical_score = max(0.1, min(1.0, 1.0 / (1.0 + raw_rank * 0.1)))
                    res["lexical_score"] = round(lexical_score, 4)
                    results.append(res)
                return results
            except Exception as e:
                logger.warning(f"FTS search error: {e}")
                return []

    def search_substring(self, query: str, limit: int = 50, session_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Case-insensitive SQL LIKE fallback across filename, subject, type, category, keywords, and preview."""
        terms = [t.strip().lower() for t in query.split() if len(t.strip()) >= 2]
        if not terms:
            return []

        with self.get_connection() as conn:
            cursor = conn.cursor()
            or_clauses = []
            params: List[Any] = []
            for t in terms[:6]:
                like_val = f"%{t}%"
                or_clauses.append(
                    "(LOWER(COALESCE(filename, '')) LIKE ? OR LOWER(COALESCE(subject, '')) LIKE ? OR "
                    "LOWER(COALESCE(document_type, '')) LIKE ? OR LOWER(COALESCE(category, '')) LIKE ? OR "
                    "LOWER(COALESCE(subcategory, '')) LIKE ? OR LOWER(COALESCE(text_preview, '')) LIKE ? OR "
                    "LOWER(COALESCE(keywords_json, '')) LIKE ?)"
                )
                params.extend([like_val] * 7)

            sql = f"SELECT * FROM documents WHERE ({' OR '.join(or_clauses)})"
            if session_id:
                sql += " AND session_id = ?"
                params.append(session_id)
            else:
                sql += " AND is_web_temp = 0"
            sql += " ORDER BY id DESC LIMIT ?"
            params.append(limit)

            try:
                rows = cursor.execute(sql, params).fetchall()
                results = []
                q_low = query.strip().lower()
                for r in rows:
                    res = dict(r)
                    hay = " ".join([
                        str(res.get("filename") or ""),
                        str(res.get("subject") or ""),
                        str(res.get("document_type") or ""),
                        str(res.get("category") or ""),
                        str(res.get("subcategory") or ""),
                        str(res.get("text_preview") or ""),
                        str(res.get("keywords_json") or "")
                    ]).lower()
                    matched_terms = sum(1 for t in terms if t in hay)
                    ratio = matched_terms / len(terms)
                    if q_low in hay:
                        ratio = min(1.0, ratio + 0.25)
                    res["lexical_score"] = round(max(0.2, min(0.95, ratio)), 4)
                    results.append(res)
                return results
            except Exception as e:
                logger.warning(f"Substring search error: {e}")
                return []

    def get_document_full_text(self, doc_id: int) -> str:
        with self.get_connection() as conn:
            row = conn.execute("SELECT content FROM document_fts WHERE doc_id = ? LIMIT 1", (str(doc_id),)).fetchone()
            return row["content"] if row and row["content"] else ""

    # --- Duplicate Detection Queries ---
    def find_exact_duplicate_groups(self, session_id: Optional[str] = None) -> List[Dict[str, Any]]:
        with self.get_connection() as conn:
            cursor = conn.cursor()
            query = """
            SELECT sha256_hash, COUNT(*) as copy_count, SUM(size_bytes) as total_size, size_bytes
            FROM documents
            WHERE 1=1
            """
            params = []
            if session_id:
                query += " AND session_id = ?"
                params.append(session_id)
            else:
                query += " AND is_web_temp = 0"
            query += " GROUP BY sha256_hash HAVING COUNT(*) > 1 ORDER BY copy_count DESC, total_size DESC"

            groups = cursor.execute(query, params).fetchall()
            duplicate_groups = []
            for g in groups:
                hash_val = g["sha256_hash"]
                copy_count = g["copy_count"]
                single_size = g["size_bytes"]
                recoverable_bytes = single_size * (copy_count - 1)
                
                # Fetch all files in this group
                files_query = "SELECT * FROM documents WHERE sha256_hash = ?"
                f_params = [hash_val]
                if session_id:
                    files_query += " AND session_id = ?"
                    f_params.append(session_id)
                else:
                    files_query += " AND is_web_temp = 0"
                files_rows = cursor.execute(files_query, f_params).fetchall()
                
                duplicate_groups.append({
                    "hash": hash_val,
                    "copy_count": copy_count,
                    "single_size_bytes": single_size,
                    "recoverable_bytes": recoverable_bytes,
                    "recoverable_mb": round(recoverable_bytes / (1024 * 1024), 2),
                    "files": [dict(f) for f in files_rows]
                })
            return duplicate_groups

    # --- Settings ---
    def get_setting(self, key: str, default: str = "") -> str:
        with self.get_connection() as conn:
            row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
            return row["value"] if row else default

    def set_setting(self, key: str, value: str):
        with self.get_connection() as conn:
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (key, value)
            )
            conn.commit()

    def get_all_settings(self) -> Dict[str, str]:
        with self.get_connection() as conn:
            rows = conn.execute("SELECT key, value FROM settings").fetchall()
            return {r["key"]: r["value"] for r in rows}

    # --- Sort History ---
    def record_sort_action(self, batch_id: str, source_path: str, dest_path: str):
        with self.get_connection() as conn:
            conn.execute(
                "INSERT INTO sort_history (batch_id, applied_at, source_path, destination_path) VALUES (?, ?, ?, ?)",
                (batch_id, datetime.now().isoformat(), source_path, dest_path)
            )
            conn.commit()

    def get_last_sort_batch(self) -> List[Dict[str, Any]]:
        with self.get_connection() as conn:
            latest = conn.execute("SELECT batch_id FROM sort_history WHERE undone = 0 ORDER BY id DESC LIMIT 1").fetchone()
            if not latest:
                return []
            batch_id = latest["batch_id"]
            rows = conn.execute("SELECT * FROM sort_history WHERE batch_id = ? AND undone = 0", (batch_id,)).fetchall()
            return [dict(r) for r in rows]

    def mark_sort_batch_undone(self, batch_id: str):
        with self.get_connection() as conn:
            conn.execute("UPDATE sort_history SET undone = 1 WHERE batch_id = ?", (batch_id,))
            conn.commit()

    # --- Activity & Audit Log for Summarizer ---
    def log_activity(self, action_type: str, target_path: str, details: Dict[str, Any]):
        try:
            with self.get_connection() as conn:
                conn.execute(
                    "INSERT INTO activity_history (action_type, target_path, details_json, created_at) VALUES (?, ?, ?, ?)",
                    (action_type, target_path, json.dumps(details), datetime.now().isoformat())
                )
                conn.commit()
        except Exception as e:
            logger.warning(f"Could not log activity: {e}")

    def get_activity_history(self, limit: int = 100) -> List[Dict[str, Any]]:
        with self.get_connection() as conn:
            rows = conn.execute(
                "SELECT * FROM activity_history ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
            result = []
            for r in rows:
                item = dict(r)
                try:
                    item["details"] = json.loads(item["details_json"])
                except Exception:
                    item["details"] = {}
                result.append(item)
            return result

    def get_activity_stats(self) -> Dict[str, Any]:
        with self.get_connection() as conn:
            total_docs = conn.execute("SELECT COUNT(*) as c FROM documents WHERE is_web_temp = 0").fetchone()["c"]
            renamed_count = conn.execute("SELECT COUNT(*) as c FROM activity_history WHERE action_type = 'rename'").fetchone()["c"]
            sorted_count = conn.execute("SELECT COUNT(*) as c FROM activity_history WHERE action_type = 'sort'").fetchone()["c"]
            duplicates_resolved = conn.execute("SELECT COUNT(*) as c FROM activity_history WHERE action_type = 'duplicate_resolved'").fetchone()["c"]

            cat_rows = conn.execute(
                "SELECT category, COUNT(*) as c FROM documents WHERE is_web_temp = 0 GROUP BY category ORDER BY c DESC"
            ).fetchall()
            categories = {r["category"] or "Other": r["c"] for r in cat_rows}

            ext_rows = conn.execute(
                "SELECT extension, COUNT(*) as c FROM documents WHERE is_web_temp = 0 GROUP BY extension ORDER BY c DESC"
            ).fetchall()
            extensions = {r["extension"] or ".other": r["c"] for r in ext_rows}

            return {
                "total_documents": total_docs,
                "renamed_count": renamed_count,
                "sorted_count": sorted_count,
                "duplicates_resolved": duplicates_resolved,
                "categories": categories,
                "extensions": extensions
            }

db = Database()
