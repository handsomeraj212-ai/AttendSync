"""Automated Python verification for the local document-processing pipeline
using synthetic permission letters (no real student records).
Run: python document-processing/test_pipeline.py
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from ocr.paddle_engine import extract_basic_pdf_text
from ocr.preprocess import preprocess_image
from parsers.letter_parser import parse_permission_letter
from validation.schema_validator import validate_extracted_fields


class TestDocumentProcessingPipeline(unittest.TestCase):
    def test_complete_synthetic_letter_parsing(self):
        letter = (
            "ADITYA UNIVERSITY - OFFICE OF DEAN STUDENT AFFAIRS\n"
            "Ref No: AU/ECE/2026/PERM-301\n"
            "Date: 2026-12-27\n"
            "Approved By: Dean - Student Affairs\n"
            "Subject: National Embedded Systems Hackathon\n"
            "Permission Dates: 2026-12-28 to 2026-12-30\n"
            "Timings: 09:00 to 16:00\n"
            "Students: DEMO001, demo002, DEMO003, DEMO001\n"
        )
        parsed = parse_permission_letter(letter)
        fields = parsed["fields"]
        self.assertEqual(fields["reference_no"], "AU/ECE/2026/PERM-301")
        self.assertEqual(fields["authority"], "Dean - Student Affairs")
        self.assertEqual(fields["reason"], "National Embedded Systems Hackathon")
        self.assertEqual(fields["approval_date"], "2026-12-27")
        self.assertEqual(fields["start_date"], "2026-12-28")
        self.assertEqual(fields["end_date"], "2026-12-30")
        self.assertEqual(fields["start_time"], "09:00")
        self.assertEqual(fields["end_time"], "16:00")
        self.assertEqual(fields["rolls"], ["DEMO001", "DEMO002", "DEMO003"])
        self.assertEqual(parsed["uncertain_fields"], [])
        self.assertEqual(validate_extracted_fields(fields), [])

    def test_incomplete_letter_never_invents_fields(self):
        letter = "ADITYA UNIVERSITY\nApproved By: Principal\nNo dates or roll numbers."
        parsed = parse_permission_letter(letter)
        self.assertNotIn("rolls", parsed["fields"])
        self.assertIn("rolls", parsed["uncertain_fields"])
        self.assertIn("start_date", parsed["uncertain_fields"])
        warnings = validate_extracted_fields(parsed["fields"])
        self.assertTrue(len(warnings) >= 5)

    def test_synthetic_pdf_text_extraction_round_trip(self):
        synthetic_pdf = (
            b"%PDF-1.4\n1 0 obj << /Length 160 >> stream\n"
            b"BT (Ref No: AU/CSE/2026/PERM-777) Tj (Approved By: Principal) Tj "
            b"(Subject: AI Robotics Expo) Tj (2026-12-27) Tj (2026-12-28) Tj "
            b"(09:00) Tj (12:00) Tj (DEMO051 DEMO052) Tj ET\n"
            b"endstream endobj\n%%EOF"
        )
        text = extract_basic_pdf_text(synthetic_pdf)
        parsed = parse_permission_letter(text)
        self.assertEqual(parsed["fields"]["reference_no"], "AU/CSE/2026/PERM-777")
        self.assertEqual(parsed["fields"]["rolls"], ["DEMO051", "DEMO052"])

    def test_opencv_preprocessing_on_synthetic_letter_image(self):
        import cv2
        import numpy as np

        canvas = np.full((320, 640, 3), 255, dtype=np.uint8)
        cv2.putText(canvas, "ADITYA UNIVERSITY PERMISSION", (20, 60), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (20, 20, 20), 2)
        cv2.putText(canvas, "Ref No: AU/ECE/2026/PERM-505", (20, 120), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (20, 20, 20), 2)
        cv2.putText(canvas, "Rolls: DEMO001 DEMO002 DEMO003", (20, 180), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (20, 20, 20), 2)
        ok, encoded = cv2.imencode(".png", canvas)
        self.assertTrue(ok)
        processed = preprocess_image(encoded.tobytes())
        self.assertEqual(processed.shape, (320, 640, 3))

    def test_fastapi_server_health_and_pdf_ocr_endpoint(self):
        try:
            from fastapi.testclient import TestClient
            from server import app
        except Exception as exc:
            self.skipTest(f"FastAPI TestClient/httpx unavailable: {exc}")

        client = TestClient(app)
        health = client.get("/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")

        synthetic_pdf = (
            b"%PDF-1.4\n1 0 obj << /Length 160 >> stream\n"
            b"BT (Ref No: AU/ECE/2026/PERM-888) Tj (Approved By: Dean - Student Affairs) Tj "
            b"(Subject: Smart Grid Seminar) Tj (2026-12-27) Tj (2026-12-28) Tj "
            b"(09:00) Tj (11:00) Tj (DEMO001 DEMO002) Tj ET\n"
            b"endstream endobj\n%%EOF"
        )
        resp = client.post(
            "/ocr",
            files={"file": ("synthetic-letter.pdf", synthetic_pdf, "application/pdf")},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["fields"]["reference_no"], "AU/ECE/2026/PERM-888")
        self.assertEqual(body["fields"]["rolls"], ["DEMO001", "DEMO002"])

        bad = client.post(
            "/ocr",
            files={"file": ("malware.exe", b"MZ", "application/octet-stream")},
        )
        self.assertEqual(bad.status_code, 400)


if __name__ == "__main__":
    unittest.main(verbosity=2)
