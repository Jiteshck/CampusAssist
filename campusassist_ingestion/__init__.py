"""Page-level PDF ingestion for CampusAssist."""

from .pipeline import IngestionConfig, ingest_path, ingest_pdf

__all__ = ["IngestionConfig", "ingest_path", "ingest_pdf"]

