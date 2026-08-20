"""Convert page-level CampusAssist ingestion records into traceable text chunks."""

from __future__ import annotations

import argparse
import json
import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Iterable


SCHEMA_VERSION = "1.0"
SENTENCE_BOUNDARY = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9])")


@dataclass(frozen=True)
class ChunkingConfig:
    """Character-based settings chosen to work without an embedding tokenizer."""

    max_characters: int = 1_500
    overlap_characters: int = 250
    min_characters: int = 150

    def __post_init__(self) -> None:
        if self.max_characters <= 0:
            raise ValueError("max_characters must be positive")
        if not 0 <= self.overlap_characters < self.max_characters:
            raise ValueError("overlap_characters must be at least 0 and smaller than max_characters")
        if self.min_characters <= 0:
            raise ValueError("min_characters must be positive")


def _split_long_text(text: str, max_characters: int) -> list[str]:
    """Split oversized text on sentence/whitespace boundaries where possible."""
    pieces: list[str] = []
    remaining = text.strip()
    while len(remaining) > max_characters:
        boundary = remaining.rfind(" ", 0, max_characters + 1)
        if boundary < max_characters // 2:
            boundary = max_characters
        pieces.append(remaining[:boundary].strip())
        remaining = remaining[boundary:].strip()
    if remaining:
        pieces.append(remaining)
    return pieces


def _units(text: str, max_characters: int) -> list[str]:
    """Return sentence-sized units that can be combined into chunks."""
    sentences = [sentence.strip() for sentence in SENTENCE_BOUNDARY.split(text) if sentence.strip()]
    units: list[str] = []
    for sentence in sentences or [text.strip()]:
        units.extend(_split_long_text(sentence, max_characters))
    return units


def chunk_text(text: str, config: ChunkingConfig) -> list[str]:
    """Chunk text at sentence boundaries with a bounded character overlap."""
    units = _units(text, config.max_characters)
    chunks: list[str] = []
    current = ""

    for unit in units:
        candidate = unit if not current else f"{current} {unit}"
        if len(candidate) <= config.max_characters:
            current = candidate
            continue
        if current:
            chunks.append(current)
        overlap = current[-config.overlap_characters :].strip() if current else ""
        current = f"{overlap} {unit}".strip() if overlap else unit
        if len(current) > config.max_characters:
            chunks.extend(_split_long_text(current, config.max_characters)[:-1])
            current = _split_long_text(current, config.max_characters)[-1]

    if current:
        chunks.append(current)

    # Keep a short final section attached to the previous chunk when possible.
    if len(chunks) > 1 and len(chunks[-1]) < config.min_characters:
        combined = f"{chunks[-2]} {chunks[-1]}"
        if len(combined) <= config.max_characters:
            chunks[-2] = combined
            chunks.pop()
    return chunks


def chunks_from_record(record: dict[str, Any], config: ChunkingConfig) -> list[dict[str, Any]]:
    """Create chunks from one page-level ingestion record; chunks never cross pages."""
    document_id = record["document_id"]
    chunks: list[dict[str, Any]] = []
    chunk_index = 0
    for page in record["pages"]:
        text = page.get("cleaned_text", "").strip()
        if not text:
            continue
        for page_chunk_index, text_chunk in enumerate(chunk_text(text, config), start=1):
            chunk_index += 1
            chunks.append(
                {
                    "schema_version": SCHEMA_VERSION,
                    "chunk_id": f"{document_id}-p{page['page_number']}-c{page_chunk_index}",
                    "document_id": document_id,
                    "document_title_hint": record.get("document_title_hint", ""),
                    "source_category_hint": record.get("source_category_hint", ""),
                    "source_file_name": record["source"]["file_name"],
                    "source_sha256": record["source"]["sha256"],
                    "page_number": page["page_number"],
                    "page_chunk_index": page_chunk_index,
                    "document_chunk_index": chunk_index,
                    "extraction_method": page["extraction_method"],
                    "text": text_chunk,
                    "character_count": len(text_chunk),
                }
            )
    return chunks


def _records(input_dir: Path) -> Iterable[tuple[Path, dict[str, Any]]]:
    for path in sorted(input_dir.glob("*.json")):
        with path.open(encoding="utf-8") as source:
            yield path, json.load(source)


def chunk_directory(input_dir: Path, output_path: Path, config: ChunkingConfig | None = None) -> dict[str, Any]:
    """Read ingestion JSON from a directory and write a single JSONL chunk dataset."""
    config = config or ChunkingConfig()
    all_chunks: list[dict[str, Any]] = []
    document_count = 0
    for _, record in _records(input_dir):
        document_count += 1
        all_chunks.extend(chunks_from_record(record, config))

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8") as destination:
        for chunk in all_chunks:
            destination.write(json.dumps(chunk, ensure_ascii=False) + "\n")

    return {
        "schema_version": SCHEMA_VERSION,
        "input_directory": str(input_dir),
        "output_file": str(output_path),
        "document_count": document_count,
        "chunk_count": len(all_chunks),
        "chunking_config": asdict(config),
    }


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Create page-aware CampusAssist chunks from ingestion JSON.")
    parser.add_argument("input_dir", type=Path, help="Directory containing page-level ingestion JSON files")
    parser.add_argument("--output", type=Path, default=Path("data/chunks/core_chunks.jsonl"))
    parser.add_argument("--max-characters", type=int, default=1_500)
    parser.add_argument("--overlap-characters", type=int, default=250)
    parser.add_argument("--min-characters", type=int, default=150)
    args = parser.parse_args(argv)
    config = ChunkingConfig(args.max_characters, args.overlap_characters, args.min_characters)
    summary = chunk_directory(args.input_dir, args.output, config)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
