import os
from pathlib import Path

# Base Paths
BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / "docmind.db"
EMBEDDINGS_DIR = DATA_DIR / "embeddings"
EMBEDDINGS_DIR.mkdir(parents=True, exist_ok=True)

TEMP_UPLOADS_DIR = DATA_DIR / "temp_uploads"
TEMP_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

DEMO_DOCS_DIR = DATA_DIR / "demo_docs"
DEMO_DOCS_DIR.mkdir(parents=True, exist_ok=True)

# Search & Ranking Defaults
DEFAULT_SEMANTIC_WEIGHT = 0.55
DEFAULT_LEXICAL_WEIGHT = 0.35
DEFAULT_METADATA_WEIGHT = 0.10

# Embedding Model
EMBEDDING_MODEL_NAME = "all-MiniLM-L6-v2"
EMBEDDING_DIM = 384

# Batch & Performance Defaults
DEFAULT_BATCH_SIZE = 32
MAX_TEXT_EXTRACT_CHARS = 100_000
OCR_CONFIDENCE_THRESHOLD = 0.40

# Default Rename Template
DEFAULT_RENAME_TEMPLATE = "{subject}_{document_type}_{semester}_{year}"

# Supported File Extensions
SUPPORTED_EXTENSIONS = {
    ".pdf", ".docx", ".doc", ".pptx", ".ppt",
    ".xlsx", ".xls", ".txt", ".md", ".csv",
    ".jpg", ".jpeg", ".png", ".webp"
}

# Image Extensions that use OCR
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
