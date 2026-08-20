from __future__ import annotations

import argparse
import json
from pathlib import Path

from .config import get_settings
from .embeddings import embed_texts
from .vector_store import upsert_chunks


def load_chunks(path: Path) -> list[dict]:
    with path.open(encoding="utf-8") as source:
        return [json.loads(line) for line in source if line.strip()]


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Embed CampusAssist chunks and upload them to Supabase pgvector.")
    parser.add_argument("--input", type=Path, default=Path("data/chunks/core_chunks.jsonl"))
    parser.add_argument("--batch-size", type=int, default=32)
    args = parser.parse_args(argv)
    if args.batch_size <= 0:
        parser.error("--batch-size must be positive")
    settings = get_settings()
    chunks = load_chunks(args.input)
    if not chunks:
        parser.error(f"No chunks found in {args.input}")
    uploaded = 0
    for start in range(0, len(chunks), args.batch_size):
        batch = chunks[start : start + args.batch_size]
        embeddings = embed_texts([chunk["text"] for chunk in batch], settings.embedding_model)
        for chunk, embedding in zip(batch, embeddings, strict=True):
            if len(embedding) != settings.embedding_dimensions:
                raise RuntimeError(f"Embedding has {len(embedding)} dimensions; expected {settings.embedding_dimensions}.")
            chunk["embedding"] = embedding
            chunk["document_title"] = chunk.pop("document_title_hint", "")
            chunk["category"] = chunk.pop("source_category_hint", "")
        uploaded += upsert_chunks(settings.supabase_db_url, batch)
        print(f"Uploaded {uploaded}/{len(chunks)} chunks")
    print(f"Completed: {uploaded} chunks stored in Supabase.")


if __name__ == "__main__":
    main()
