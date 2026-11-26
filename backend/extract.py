import io, cv2, fitz, docx
import numpy as np

_engine = None
IMAGES = (".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff")

def _ocr(img_bytes: bytes) -> str:
    """OCR one image (bytes). The engine loads lazily; models download on first use."""
    global _engine
    if _engine is None:
        from rapidocr import RapidOCR
        _engine = RapidOCR()
    img = cv2.imdecode(np.frombuffer(img_bytes, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return ""
    out = _engine(img)
    return "\n".join(out.txts or [])

def extract_text(filename: str, data: bytes):
    """Returns (text, method) where method is 'text' or 'ocr'."""
    n = filename.lower()
    if n.endswith(".pdf"):
        parts, used_ocr = [], False
        for page in fitz.open(stream=data, filetype="pdf"):
            t = page.get_text().strip()
            if len(t) < 30:                      # no text layer -> scanned page
                t = _ocr(page.get_pixmap(dpi=200).tobytes("png"))
                used_ocr = True
            parts.append(t)
        return "\n".join(parts), "ocr" if used_ocr else "text"
    if n.endswith(".docx"):
        return "\n".join(p.text for p in docx.Document(io.BytesIO(data)).paragraphs), "text"
    if n.endswith(IMAGES):
        return _ocr(data), "ocr"
    return data.decode("utf-8", "ignore"), "text"
