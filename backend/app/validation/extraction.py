import logging
from pathlib import Path

import pdfplumber
from pdfminer.pdfdocument import PDFEncryptionError, PDFTextExtractionNotAllowedError
from pdfminer.pdfparser import PDFSyntaxError

logger = logging.getLogger(__name__)


def _ocr_pdf(path: Path) -> str:
    try:
        import pytesseract
        from pdf2image import convert_from_path
        from pdf2image.exceptions import PDFInfoNotInstalledError, PDFPageCountError, PDFPopplerTimeoutError
    except ImportError:
        logger.info("Optional PDF OCR dependencies are unavailable; skipping OCR")
        return ""

    try:
        pages = convert_from_path(str(path))
        return "\n".join(pytesseract.image_to_string(page) for page in pages).strip()
    except (
        OSError,
        RuntimeError,
        PDFInfoNotInstalledError,
        PDFPageCountError,
        PDFPopplerTimeoutError,
        pytesseract.TesseractError,
    ) as error:
        logger.info("PDF OCR skipped because the optional OCR engine is unavailable: %s", error)
        return ""


def _ocr_image(path: Path) -> str:
    try:
        import pytesseract
        from PIL import Image
    except ImportError:
        logger.info("Optional image OCR dependencies are unavailable; skipping OCR")
        return ""

    try:
        with Image.open(path) as image:
            return pytesseract.image_to_string(image).strip()
    except (OSError, RuntimeError, pytesseract.TesseractError) as error:
        logger.info("Image OCR skipped because the optional OCR engine is unavailable: %s", error)
        return ""


def extract_document_text(path: str | Path, mime_type: str) -> str:
    """Extract selectable PDF text and use OCR only when its runtime is available."""
    file_path = Path(path)
    if file_path.suffix.lower() == ".pdf" or mime_type == "application/pdf":
        try:
            with pdfplumber.open(file_path) as pdf:
                text = "\n".join(page.extract_text() or "" for page in pdf.pages).strip()
        except (
            OSError,
            ValueError,
            PDFSyntaxError,
            PDFEncryptionError,
            PDFTextExtractionNotAllowedError,
        ) as error:
            logger.info("PDF text extraction could not read the uploaded file: %s", error)
            text = ""
        return text or _ocr_pdf(file_path)

    if mime_type.startswith("image/") or file_path.suffix.lower() in {".png", ".jpg", ".jpeg"}:
        return _ocr_image(file_path)
    return ""
