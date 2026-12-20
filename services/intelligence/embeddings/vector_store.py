import os
import re
import json
import hashlib
import logging
import threading
from typing import List, Tuple, Dict, Optional
from pathlib import Path
import numpy as np

from services.intelligence.config import EMBEDDINGS_DIR, EMBEDDING_MODEL_NAME, EMBEDDING_DIM

logger = logging.getLogger("docmind.vector_store")

class VectorStore:
    def __init__(self, storage_dir: Path = EMBEDDINGS_DIR):
        self.storage_dir = Path(storage_dir)
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        self.matrix_path = self.storage_dir / "vectors.npy"
        self.ids_path = self.storage_dir / "doc_ids.json"

        self._lock = threading.RLock()
        self._model = None
        self._model_loading = False
        self._model_failed = False
        self._doc_ids: List[int] = []
        self._vectors: Optional[np.ndarray] = None
        self._id_to_idx: Dict[int, int] = {}

        self._load_index()

    def warm_up_async(self):
        """Loads SentenceTransformer in a background thread so startup & initial scanning never hang."""
        if self._model is not None or self._model_loading or self._model_failed:
            return
        self._model_loading = True

        def _loader():
            try:
                logger.info(f"Pre-loading SentenceTransformer in background: {EMBEDDING_MODEL_NAME}...")
                from sentence_transformers import SentenceTransformer
                model = SentenceTransformer(EMBEDDING_MODEL_NAME)
                with self._lock:
                    self._model = model
                logger.info("SentenceTransformer loaded and ready.")
            except Exception as e:
                logger.warning(f"SentenceTransformer unavailable ({e}); using fast local vector fallback.")
                self._model_failed = True
            finally:
                self._model_loading = False

        threading.Thread(target=_loader, daemon=True).start()

    def _fast_fallback_embed(self, text: str) -> np.ndarray:
        """
        Instant, zero-dependency 384-D normalized n-gram hash projection fallback.
        Guarantees scanning & search NEVER stall or crash while PyTorch warms up or offline.
        """
        vec = np.zeros(EMBEDDING_DIM, dtype=np.float32)
        tokens = re.findall(r"[a-z0-9]{2,}", text.lower()[:4000])
        if not tokens:
            return vec
        for tok in tokens:
            h = int(hashlib.md5(tok.encode("utf-8")).hexdigest(), 16)
            idx = h % EMBEDDING_DIM
            sign = 1.0 if ((h >> 16) & 1) == 0 else -1.0
            vec[idx] += sign
        norm = float(np.linalg.norm(vec))
        if norm > 0:
            vec /= norm
        return vec

    def _load_index(self):
        with self._lock:
            if self.ids_path.exists() and self.matrix_path.exists():
                try:
                    with open(self.ids_path, "r", encoding="utf-8") as f:
                        self._doc_ids = json.load(f)
                    loaded = np.load(self.matrix_path)
                    if loaded.ndim == 2 and loaded.shape[0] == len(self._doc_ids) and loaded.shape[1] == EMBEDDING_DIM:
                        self._vectors = loaded.astype(np.float32)
                        self._id_to_idx = {doc_id: idx for idx, doc_id in enumerate(self._doc_ids)}
                        logger.info(f"Loaded {len(self._doc_ids)} vectors from disk index.")
                        return
                except Exception as e:
                    logger.warning(f"Could not load vector index from disk: {e}. Starting fresh.")
            self._doc_ids = []
            self._vectors = np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
            self._id_to_idx = {}

    def save_index(self):
        with self._lock:
            try:
                with open(self.ids_path, "w", encoding="utf-8") as f:
                    json.dump(self._doc_ids, f)
                if self._vectors is not None and len(self._vectors) > 0:
                    np.save(self.matrix_path, self._vectors)
                elif self.matrix_path.exists():
                    self.matrix_path.unlink()
            except Exception as e:
                logger.error(f"Error saving vector index: {e}")

    def embed_text(self, text: str) -> np.ndarray:
        # Use SentenceTransformer if loaded; otherwise kick off async load and use instant fallback
        if self._model is not None:
            try:
                emb = self._model.encode(text[:2000], convert_to_numpy=True, normalize_embeddings=True)
                return emb.astype(np.float32)
            except Exception as e:
                logger.warning(f"SentenceTransformer encode error: {e}")
        else:
            self.warm_up_async()
        return self._fast_fallback_embed(text)

    def add_or_update(self, doc_id: int, text_to_embed: str, persist: bool = True):
        if not text_to_embed.strip():
            return
        vector = self.embed_text(text_to_embed)

        with self._lock:
            if doc_id in self._id_to_idx:
                idx = self._id_to_idx[doc_id]
                self._vectors[idx] = vector
            else:
                if self._vectors is None or len(self._vectors) == 0:
                    self._vectors = np.expand_dims(vector, axis=0)
                else:
                    self._vectors = np.vstack([self._vectors, vector])
                self._doc_ids.append(doc_id)
                self._id_to_idx[doc_id] = len(self._doc_ids) - 1

            if persist:
                self.save_index()

    def remove(self, doc_id: int):
        with self._lock:
            if doc_id not in self._id_to_idx:
                return
            idx = self._id_to_idx[doc_id]
            self._doc_ids.pop(idx)
            self._vectors = np.delete(self._vectors, idx, axis=0)
            self._id_to_idx = {did: i for i, did in enumerate(self._doc_ids)}
            self.save_index()

    def search_semantic(self, query: str, top_k: int = 50, candidate_ids: Optional[List[int]] = None) -> List[Tuple[int, float]]:
        with self._lock:
            if not self._doc_ids or self._vectors is None or len(self._vectors) == 0:
                return []
            vectors_snapshot = self._vectors
            ids_snapshot = list(self._doc_ids)

        query_vec = self.embed_text(query)
        sims = np.dot(vectors_snapshot, query_vec)

        results = []
        for idx, doc_id in enumerate(ids_snapshot):
            if candidate_ids is not None and doc_id not in candidate_ids:
                continue
            score = float(sims[idx])
            norm_score = max(0.0, min(1.0, (score + 1.0) / 2.0))
            if norm_score >= 0.55:
                results.append((doc_id, round(norm_score, 4)))

        results.sort(key=lambda x: x[1], reverse=True)
        return results[:top_k]

    def clear(self):
        with self._lock:
            self._doc_ids = []
            self._vectors = np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
            self._id_to_idx = {}
            if self.ids_path.exists():
                self.ids_path.unlink()
            if self.matrix_path.exists():
                self.matrix_path.unlink()

vector_store = VectorStore()
