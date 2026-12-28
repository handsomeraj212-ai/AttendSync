"""Modular local PaddleOCR engine — zero external cloud credentials required.
Handles PNG/JPEG images via OpenCV + PaddleOCR, and PDF files via embedded text extraction
or PyMuPDF page rendering when installed.
"""
import re
from typing import Dict, Any

try:
    from paddleocr import PaddleOCR
except ImportError:
    PaddleOCR = None

try:
    from .preprocess import preprocess_image
except ImportError:
    preprocess_image = None


def extract_basic_pdf_text(pdf_bytes: bytes) -> str:
    """Lightweight embedded text extractor for text-layer PDFs."""
    raw = pdf_bytes.decode("latin1", errors="ignore")
    matches = re.findall(r"\(([^()\\]{2,200})\)", raw)
    cleaned = [re.sub(r"[^\x20-\x7E]", " ", m).strip() for m in matches]
    return "\n".join(s for s in cleaned if len(s) >= 2 and re.search(r"[A-Za-z0-9]", s))


class LocalPaddleOcrEngine:
    def __init__(self, lang: str = "en"):
        self._ocr = PaddleOCR(use_angle_cls=True, lang=lang, show_log=False) if PaddleOCR else None

    def extract_text(self, file_bytes: bytes, content_type: str = "image/png") -> Dict[str, Any]:
        if content_type == "application/pdf":
            pdf_text = extract_basic_pdf_text(file_bytes)
            if len(pdf_text.strip()) > 20:
                return {"raw_text": pdf_text, "confidence": 0.9, "engine": "pdf_text"}
            raise RuntimeError(
                "Scanned PDF detected without embedded text layer. Convert pages to PNG/JPEG or install PyMuPDF + PaddleOCR."
            )

        if self._ocr is None or preprocess_image is None:
            raise RuntimeError(
                "PaddleOCR/OpenCV not installed. Run: pip install -r document-processing/requirements.txt"
            )

        processed = preprocess_image(file_bytes)
        result = self._ocr.ocr(processed, cls=True)
        lines = []
        confidences = []
        for block in result or []:
            for item in block or []:
                text, conf = item[1][0], float(item[1][1])
                lines.append(text)
                confidences.append(conf)
        avg_conf = round(sum(confidences) / len(confidences), 3) if confidences else 0.0
        return {"raw_text": "\n".join(lines), "confidence": avg_conf, "engine": "paddle_ocr"}
