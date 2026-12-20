import os
import unittest
import tempfile
import shutil
from pathlib import Path
import pymupdf as fitz # PyMuPDF

from services.intelligence.extraction.pipeline import pipeline, compute_sha256
from services.intelligence.understanding.classification import classify_document
from services.intelligence.rename.engine import rename_engine, sanitize_filename
from services.intelligence.duplicates.exact_detector import get_exact_duplicates
from services.intelligence.indexer import indexer
from services.intelligence.db.database import db

class TestDocMind(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Create an isolated temporary directory for test documents
        cls.test_dir = Path(tempfile.mkdtemp(prefix="docmind_test_"))
        
        # 1. Create a sample test PDF
        cls.sample_pdf = cls.test_dir / "doc7327839.pdf"
        doc = fitz.open()
        page = doc.new_page()
        page.insert_text((50, 100), "TUITION FEE RECEIPT - Semester 5 - Academic Year 2025-26\nStudent Name: Kartik\nAmount Paid: 45000 INR\nStatus: Verified")
        doc.save(str(cls.sample_pdf))
        doc.close()

        # 2. Create duplicate copy
        cls.sample_copy = cls.test_dir / "copy.pdf"
        shutil.copy2(cls.sample_pdf, cls.sample_copy)

        # 3. Create a text file
        cls.sample_txt = cls.test_dir / "notes.txt"
        cls.sample_txt.write_text("Database Management Systems DBMS Question Papers Semester 5 2025", encoding="utf-8")

        # Scan the temporary test folder
        indexer.scan_location(str(cls.test_dir), force_reindex=True)

    @classmethod
    def tearDownClass(cls):
        # Clean up temporary test files
        shutil.rmtree(cls.test_dir, ignore_errors=True)
        # Clear database so production state remains 100% clean
        with db.get_connection() as conn:
            conn.execute("DELETE FROM document_fts")
            conn.execute("DELETE FROM documents")
            conn.execute("DELETE FROM locations")
            conn.execute("DELETE FROM sort_history")
            conn.commit()

    def test_pdf_extraction(self):
        res = pipeline.process_file(self.sample_pdf)
        self.assertIsNotNone(res)
        self.assertIn("TUITION FEE RECEIPT", res["text"].upper())
        self.assertEqual(res["extension"], ".pdf")

    def test_classification(self):
        text = "College of Engineering End Term Exam Semester 5 2026 Maximum Marks 100 Question Paper"
        cat, subcat = classify_document(text, "exam_paper.pdf")
        self.assertEqual(cat, "Academic")
        self.assertEqual(subcat, "Question Papers")

    def test_exact_duplicates_detection(self):
        ed = get_exact_duplicates()
        self.assertTrue(ed["groups_count"] >= 1)
        self.assertTrue(ed["total_duplicate_files"] >= 1)

    def test_rename_suggestion_generation(self):
        doc = db.get_document_by_path(str(self.sample_pdf))
        self.assertIsNotNone(doc)
        suggestion = rename_engine.generate_suggestion(dict(doc))
        self.assertTrue(len(suggestion["suggested_filename"]) > 0)
        self.assertTrue(suggestion["confidence"] >= 60)

    def test_sanitize_filename(self):
        raw = "Receipt: Sem 5 / 2026 *final*?.pdf"
        sanitized = sanitize_filename(raw)
        self.assertNotIn(":", sanitized)
        self.assertNotIn("/", sanitized)
        self.assertNotIn("*", sanitized)
        self.assertNotIn("?", sanitized)

if __name__ == "__main__":
    unittest.main()
