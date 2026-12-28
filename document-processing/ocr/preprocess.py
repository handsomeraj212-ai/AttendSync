"""Local image preprocessing for PaddleOCR document scanning."""
import cv2
import numpy as np


def preprocess_image(image_bytes: bytes) -> np.ndarray:
    """Apply grayscale conversion, denoising, contrast enhancement, and deskewing."""
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode uploaded image.")

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    denoised = cv2.fastNlMeansDenoising(gray, h=10)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(denoised)

    # Estimate skew angle from non-background pixels
    coords = np.column_stack(np.where(enhanced < 200))
    if len(coords) > 100:
        angle = cv2.minAreaRect(coords)[-1]
        if angle < -45:
            angle = -(90 + angle)
        else:
            angle = -angle
        if 0.5 < abs(angle) < 15:
            h, w = enhanced.shape[:2]
            matrix = cv2.getRotationMatrix2D((w // 2, h // 2), angle, 1.0)
            enhanced = cv2.warpAffine(
                enhanced, matrix, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE
            )

    return cv2.cvtColor(enhanced, cv2.COLOR_GRAY2BGR)
