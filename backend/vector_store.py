from __future__ import annotations

from typing import Any, Iterable


def _connection(database_url: str):
    try:
        import psycopg
        from pgvector.psycopg import register_vector
    except ImportError as exc:
        raise RuntimeError("Install dependencies with: python -m pip install -r requirements.txt") from exc
    connection = psycopg.connect(database_url)
    register_vector(connection)
    return connection


def upsert_chunks(database_url: str, chunks: Iterable[dict[str, Any]]) -> int:
    rows = list(chunks)
    if not rows:
        return 0
    statement = """
        INSERT INTO public.document_chunks
          (chunk_id, document_id, document_title, category, source_file_name,
           source_sha256, page_number, extraction_method, text, character_count, embedding)
        VALUES
          (%(chunk_id)s, %(document_id)s, %(document_title)s, %(category)s, %(source_file_name)s,
           %(source_sha256)s, %(page_number)s, %(extraction_method)s, %(text)s, %(character_count)s, %(embedding)s)
        ON CONFLICT (chunk_id) DO UPDATE SET
          document_id = EXCLUDED.document_id,
          document_title = EXCLUDED.document_title,
          category = EXCLUDED.category,
          source_file_name = EXCLUDED.source_file_name,
          source_sha256 = EXCLUDED.source_sha256,
          page_number = EXCLUDED.page_number,
          extraction_method = EXCLUDED.extraction_method,
          text = EXCLUDED.text,
          character_count = EXCLUDED.character_count,
          embedding = EXCLUDED.embedding,
          updated_at = timezone('utc', now())
    """
    with _connection(database_url) as connection:
        with connection.cursor() as cursor:
            cursor.executemany(statement, rows)
    return len(rows)


def search_chunks(database_url: str, embedding: list[float], limit: int) -> list[dict[str, Any]]:
    try:
        from psycopg.rows import dict_row
    except ImportError as exc:
        raise RuntimeError(
            "Install dependencies with: python -m pip install -r requirements.txt"
        ) from exc

    with _connection(database_url) as connection:
        with connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute(
                """
                SELECT *
                FROM public.match_document_chunks(
                    %s::vector,
                    %s::integer
                )
                """,
                (embedding, limit),
            )
            return list(cursor.fetchall())
