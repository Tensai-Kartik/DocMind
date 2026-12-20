import os
import shutil
import uuid
import logging
from typing import List, Dict, Any, Optional
from pathlib import Path
from collections import defaultdict

from services.intelligence.db.database import db

logger = logging.getLogger("docmind.sort")

class SortOrganizer:
    def generate_sort_plan(self, target_folder: Optional[str] = None, session_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Generates a structured sorting plan without modifying any files.
        Builds the visual tree preview matching the design specification.
        """
        docs = db.get_all_documents(session_id=session_id)
        if not docs:
            return {
                "total_files": 0,
                "folder_counts": {},
                "tree_preview": [],
                "planned_moves": [],
                "conflicts": []
            }

        # Determine root directory for organization
        if target_folder:
            root_dir = Path(target_folder).resolve()
        else:
            # Use parent directory of first document, or a common ancestor
            first_path = Path(docs[0]["path"]).resolve()
            root_dir = first_path.parent

        planned_moves = []
        folder_counts = defaultdict(int)
        tree_preview = defaultdict(lambda: defaultdict(list))
        conflicts = []

        for doc in docs:
            current_path = Path(doc["path"]).resolve()
            cat = doc.get("category") or "Other"
            subcat = doc.get("subcategory") or doc.get("document_type") or "General"

            # Destination directory structure: root / Category / Subcategory
            if subcat and subcat != "General":
                dest_dir = root_dir / cat / subcat
            else:
                dest_dir = root_dir / cat

            dest_file_path = dest_dir / doc["filename"]

            # Conflict detection: does dest_file_path already exist and is not current_path?
            has_conflict = dest_file_path.exists() and dest_file_path != current_path
            if has_conflict:
                conflicts.append({
                    "filename": doc["filename"],
                    "current_path": str(current_path),
                    "destination_path": str(dest_file_path),
                    "reason": "A file with this name already exists in target folder."
                })

            planned_moves.append({
                "document_id": doc["id"],
                "filename": doc["filename"],
                "category": cat,
                "subcategory": subcat,
                "current_path": str(current_path),
                "destination_dir": str(dest_dir),
                "destination_path": str(dest_file_path),
                "has_conflict": has_conflict
            })

            folder_counts[cat] += 1
            tree_preview[cat][subcat].append({
                "id": doc["id"],
                "filename": doc["filename"],
                "path": str(current_path),
                "extension": doc.get("extension", ""),
                "category": cat,
                "subcategory": subcat,
                "document_type": doc.get("document_type", subcat),
                "subject": doc.get("subject", ""),
                "text_snippet": doc.get("text_preview", ""),
                "size_bytes": doc["size_bytes"]
            })

        # Format visual tree structure for UI
        formatted_tree = []
        for cat_name, subcats in tree_preview.items():
            cat_node = {
                "name": cat_name,
                "count": folder_counts[cat_name],
                "subcategories": []
            }
            for subcat_name, files in subcats.items():
                cat_node["subcategories"].append({
                    "name": subcat_name,
                    "count": len(files),
                    "files": files
                })
            formatted_tree.append(cat_node)

        # Sort categories by file count descending
        formatted_tree.sort(key=lambda x: x["count"], reverse=True)

        return {
            "root_directory": str(root_dir),
            "total_files": len(docs),
            "folder_counts": dict(folder_counts),
            "tree_preview": formatted_tree,
            "planned_moves": planned_moves,
            "conflicts": conflicts
        }

    def apply_sort_plan(self, moves: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Safely executes file moves, creates directories as needed,
        and logs to sort_history table to enable complete undo.
        """
        batch_id = str(uuid.uuid4())[:8]
        success_count = 0
        failed_moves = []

        for move in moves:
            src = Path(move["current_path"]).resolve()
            dst = Path(move["destination_path"]).resolve()

            if not src.exists():
                failed_moves.append({"path": str(src), "error": "Source file does not exist"})
                continue

            if dst == src:
                continue

            try:
                # Ensure destination folder exists
                dst.parent.mkdir(parents=True, exist_ok=True)

                # Move file safely
                shutil.move(str(src), str(dst))

                # Update database index
                db.update_document_path(str(src), str(dst), dst.name)

                # Record in sort_history for undo
                db.record_sort_action(batch_id=batch_id, source_path=str(src), dest_path=str(dst))
                # Log activity audit trail
                db.log_activity("sort", str(dst), {
                    "source_path": str(src),
                    "destination_path": str(dst),
                    "category": move.get("category", ""),
                    "subcategory": move.get("subcategory", ""),
                    "filename": dst.name
                })
                success_count += 1
            except Exception as e:
                logger.error(f"Failed to move {src} -> {dst}: {e}")
                failed_moves.append({"path": str(src), "error": str(e)})

        return {
            "batch_id": batch_id,
            "success_count": success_count,
            "failed_count": len(failed_moves),
            "failures": failed_moves
        }

    def undo_last_sort(self) -> Dict[str, Any]:
        """
        Reverses the most recent sorting batch safely.
        """
        history_rows = db.get_last_sort_batch()
        if not history_rows:
            return {"success": False, "message": "No sort actions available to undo."}

        batch_id = history_rows[0]["batch_id"]
        restored = 0
        errors = []

        for row in history_rows:
            original_src = Path(row["source_path"]).resolve()
            moved_dst = Path(row["destination_path"]).resolve()

            if moved_dst.exists():
                try:
                    original_src.parent.mkdir(parents=True, exist_ok=True)
                    shutil.move(str(moved_dst), str(original_src))
                    db.update_document_path(str(moved_dst), str(original_src), original_src.name)
                    restored += 1
                except Exception as e:
                    errors.append(f"Failed to restore {moved_dst.name}: {e}")

        db.mark_sort_batch_undone(batch_id)
        return {
            "success": True,
            "restored_count": restored,
            "errors": errors
        }

organizer = SortOrganizer()
