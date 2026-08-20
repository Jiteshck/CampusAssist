"""Extract PDF text page by page, using Tesseract only where it is needed."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

try:
    import pymupdf as fitz
except ImportError as exc:  # pragma: no cover - gives a friendly CLI error
    raise RuntimeError("PyMuPDF is required. Install dependencies with: py -m pip install -r requirements.txt") from exc


SCHEMA_VERSION = "1.0"
# Underscores are word characters to Python's \b, so use an alphanumeric
# boundary and correctly recognize names such as DOC006_Student-Assistance.pdf.
DOCUMENT_ID_PATTERN = re.compile(r"(?<![A-Za-z0-9])(DOC\d{3,})(?!\d)", re.IGNORECASE)
MIN_TEXT_ALNUM = 40


@dataclass(frozen=True)
class IngestionConfig:
    """Parameters controlling OCR selection and PDF rendering."""

    enable_ocr: bool = True
    ocr_dpi: int = 250
    ocr_language: str = "eng"
    ocr_page_segmentation_mode: int = 6
    min_text_alnum: int = MIN_TEXT_ALNUM


def clean_text(text: str) -> str:
    """Normalize extraction artefacts without discarding headings or line breaks."""
    text = text.replace("\u00a0", " ").replace("\u00ad", "")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    # Join only a hyphenated word split across an extracted line.
    text = re.sub(r"(?<=[A-Za-z])-[ \t]*\n[ \t]*(?=[a-z])", "", text)
    text = re.sub(r"[^\S\n]+", " ", text)
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _count_alphanumeric(text: str) -> int:
    return sum(character.isalnum() for character in text)


def _document_id(pdf_path: Path) -> str:
    match = DOCUMENT_ID_PATTERN.search(pdf_path.stem)
    return match.group(1).upper() if match else pdf_path.stem


def _title_hint(pdf_path: Path) -> str:
    title = DOCUMENT_ID_PATTERN.sub("", pdf_path.stem)
    return re.sub(r"[_-]+", " ", title).strip()


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def _ocr_page(page: fitz.Page, config: IngestionConfig) -> str:
    """Render one PDF page and pass it to Tesseract."""
    try:
        import pytesseract
        from PIL import Image
    except ImportError as exc:
        raise RuntimeError("OCR dependencies are missing; install pytesseract and Pillow.") from exc

    tesseract_cmd = os.environ.get("TESSERACT_CMD")
    if tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = tesseract_cmd

    scale = config.ocr_dpi / 72
    pixmap = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
    image = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
    return pytesseract.image_to_string(
        image,
        lang=config.ocr_language,
        config=f"--psm {config.ocr_page_segmentation_mode}",
    )


def _page_record(page: fitz.Page, page_number: int, config: IngestionConfig) -> dict[str, Any]:
    raw_text = page.get_text("text", sort=True)
    warnings: list[str] = []
    extraction_method = "pymupdf"
    needs_ocr = _count_alphanumeric(raw_text) < config.min_text_alnum

    if needs_ocr and config.enable_ocr:
        try:
            ocr_text = _ocr_page(page, config)
            if _count_alphanumeric(ocr_text) > _count_alphanumeric(raw_text):
                raw_text = ocr_text
                extraction_method = "tesseract_ocr"
            else:
                warnings.append("OCR returned no more usable text than PyMuPDF.")
        except Exception as exc:  # preserve the rest of the document
            extraction_method = "pymupdf_low_text"
            warnings.append(f"OCR unavailable or failed: {exc}")
    elif needs_ocr:
        extraction_method = "pymupdf_low_text"
        warnings.append("Page appears scanned/low-text; OCR was disabled.")

    image_count = len(page.get_images(full=True))
    return {
        "page_number": page_number,
        "extraction_method": extraction_method,
        "requires_ocr": needs_ocr,
        "raw_text": raw_text,
        "cleaned_text": clean_text(raw_text),
        "text_characters": len(raw_text),
        "image_count": image_count,
        "page_size_points": {"width": round(page.rect.width, 2), "height": round(page.rect.height, 2)},
        "warnings": warnings,
    }


def _document_kind(pages: list[dict[str, Any]]) -> str:
    ocr_pages = sum(page["extraction_method"] == "tesseract_ocr" for page in pages)
    text_pages = sum(page["extraction_method"] == "pymupdf" for page in pages)
    usable_pages = sum(bool(page["cleaned_text"]) for page in pages)
    if not usable_pages:
        return "empty"
    if ocr_pages and text_pages:
        return "hybrid"
    if ocr_pages:
        return "scanned"
    if any(page["requires_ocr"] for page in pages):
        return "scanned_or_unreadable"
    return "text"


def ingest_pdf(pdf_path: Path, config: IngestionConfig | None = None) -> dict[str, Any]:
    """Return a JSON-serializable document record for one PDF."""
    config = config or IngestionConfig()
    pdf_path = pdf_path.resolve()
    if not pdf_path.is_file() or pdf_path.suffix.lower() != ".pdf":
        raise ValueError(f"Not a PDF file: {pdf_path}")

    with fitz.open(pdf_path) as document:
        if document.needs_pass:
            raise ValueError(f"Password-protected PDF cannot be processed: {pdf_path.name}")
        pages = [_page_record(page, index + 1, config) for index, page in enumerate(document)]
        pdf_metadata = {key: value for key, value in document.metadata.items() if value}
        encrypted = document.is_encrypted

    return {
        "schema_version": SCHEMA_VERSION,
        "document_id": _document_id(pdf_path),
        "document_title_hint": _title_hint(pdf_path),
        "source_category_hint": pdf_path.parent.name,
        "source": {
            "file_name": pdf_path.name,
            "file_path": str(pdf_path),
            "file_size_bytes": pdf_path.stat().st_size,
            "sha256": _sha256(pdf_path),
        },
        "ingested_at": datetime.now(timezone.utc).isoformat(),
        "pdf_metadata": pdf_metadata,
        "pdf_properties": {"page_count": len(pages), "is_encrypted": encrypted},
        "classification": _document_kind(pages),
        "ingestion_config": asdict(config),
        "pages": pages,
    }


def _pdf_files(input_path: Path, recursive: bool) -> Iterable[Path]:
    if input_path.is_file():
        yield input_path
    else:
        pattern = "**/*.pdf" if recursive else "*.pdf"
        yield from sorted(input_path.glob(pattern))


def ingest_path(input_path: Path, output_dir: Path, config: IngestionConfig | None = None, recursive: bool = False) -> list[Path]:
    """Ingest one PDF or a folder and write one JSON document per source PDF."""
    input_path = input_path.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for pdf_path in _pdf_files(input_path, recursive):
        record = ingest_pdf(pdf_path, config)
        output_path = output_dir / f"{record['document_id']}.json"
        output_path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        written.append(output_path)
    return written


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Extract and OCR PDFs into CampusAssist page-level JSON.")
    parser.add_argument("input", type=Path, help="A PDF file or a folder containing PDFs")
    parser.add_argument("--output-dir", type=Path, default=Path("data/processed"))
    parser.add_argument("--recursive", action="store_true", help="Search input folders recursively")
    parser.add_argument("--no-ocr", action="store_true", help="Never render low-text pages for Tesseract")
    parser.add_argument("--ocr-dpi", type=int, default=250)
    parser.add_argument("--ocr-language", default="eng")
    parser.add_argument("--ocr-psm", type=int, default=6, choices=range(0, 14))
    parser.add_argument("--print-json", action="store_true", help="Print one PDF record instead of writing it")
    args = parser.parse_args(argv)
    config = IngestionConfig(
        enable_ocr=not args.no_ocr,
        ocr_dpi=args.ocr_dpi,
        ocr_language=args.ocr_language,
        ocr_page_segmentation_mode=args.ocr_psm,
    )
    try:
        if args.print_json:
            if not args.input.is_file():
                parser.error("--print-json requires a single PDF file.")
            print(json.dumps(ingest_pdf(args.input, config), ensure_ascii=False, indent=2))
            return
        written = ingest_path(args.input, args.output_dir, config, args.recursive)
        if not written:
            parser.error(f"No PDFs found in {args.input}")
        print(f"Created {len(written)} processed document record(s) in {args.output_dir}")
    except (RuntimeError, ValueError, fitz.FileDataError) as exc:
        print(f"Ingestion failed: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc


if __name__ == "__main__":
    main()
