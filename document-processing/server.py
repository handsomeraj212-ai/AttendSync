"""Local FastAPI server for on-premise PaddleOCR permission letter extraction.
Run locally: uvicorn server:app --host 127.0.0.1 --port 8001
"""
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from ocr.paddle_engine import LocalPaddleOcrEngine
from parsers.letter_parser import parse_permission_letter
from validation.schema_validator import validate_extracted_fields

app = FastAPI(title="AttendSync AI Local PaddleOCR Service", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

engine = LocalPaddleOcrEngine()


@app.get("/health")
def health():
    return {
        "status": "ok",
        "engine": "paddleocr-local",
        "paddleocr_installed": engine._ocr is not None,
    }


@app.post("/ocr")
async def run_ocr(file: UploadFile = File(...)):
    if file.content_type not in {"image/png", "image/jpeg", "application/pdf"}:
        raise HTTPException(status_code=400, detail="Only PNG, JPEG, and PDF files are supported.")
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 8 MB limit.")
    try:
        ocr_result = engine.extract_text(data, content_type=file.content_type)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    parsed = parse_permission_letter(ocr_result["raw_text"])
    warnings = validate_extracted_fields(parsed["fields"])
    return {
        "raw_text": ocr_result["raw_text"],
        "confidence": ocr_result["confidence"],
        "engine": ocr_result.get("engine", "paddle_ocr"),
        "fields": parsed["fields"],
        "uncertain_fields": parsed["uncertain_fields"],
        "warnings": warnings,
    }
