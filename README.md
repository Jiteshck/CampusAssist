# CampusAssist document ingestion

This repository starts the first CampusAssist pipeline stage:

`PDF -> page-level text/OCR -> normalized text + metadata -> JSON`

It deliberately stops before chunking, embeddings, or a vector database.

## Setup

1. Install Python 3.10 or newer.
2. Install the Python packages:

   ```powershell
   python -m pip install -r requirements.txt
   ```

3. Install [Tesseract OCR](https://github.com/UB-Mannheim/tesseract/wiki) and ensure `tesseract.exe` is on `PATH`. On Windows, alternatively set `TESSERACT_CMD` to its full path for the current terminal:

   ```powershell
   $env:TESSERACT_CMD = 'C:\Program Files\Tesseract-OCR\tesseract.exe'
   ```

Place source PDFs under `data/raw/` (subfolders are supported). The source files are never changed.

## Run

```powershell
python -m campusassist_ingestion data/raw --output-dir data/processed --recursive
```

Each PDF produces `data/processed/<document-id>.json`. The output is page-oriented and preserves the source path, page number, extraction method, cleaned/raw text, document metadata, PDF properties, and image counts. It is intentionally suitable as the input to a later chunking stage.

Useful options:

```powershell
# Inspect a single PDF and print its JSON instead of saving it
python -m campusassist_ingestion data/raw/student/DOC002_Student-Manual-2026.pdf --print-json

# Improve OCR for small text/tables (slower)
python -m campusassist_ingestion data/raw --ocr-dpi 300 --ocr-psm 6

# Do not invoke OCR; useful for a quick PyMuPDF-only audit
python -m campusassist_ingestion data/raw --no-ocr
```

## OCR behaviour

PyMuPDF is always tried first. A page is considered scanned/low-text when it has fewer than 40 alphanumeric characters; that page is rendered and sent to Tesseract. If OCR is unavailable or fails, the output remains valid and records the page-level warning. A document is classified as `text`, `scanned`, `hybrid`, or `empty` from its page methods.

## Create chunks

After ingestion, convert the approved core records into one JSONL dataset for later embeddings:

```powershell
python -m campusassist_ingestion.chunking data/processed/core --output data/chunks/core_chunks.jsonl
```

Chunks are created per page, so they never lose their page citation. By default they contain up to 1,500 characters with a 250-character overlap and keep document ID, source hash, category hint, page number, and the extraction method. No embedding model or database is used at this stage.

## Free online search stack

CampusAssist uses the free open-source `sentence-transformers/all-MiniLM-L6-v2` model (384 dimensions) with Supabase pgvector and a FastAPI backend.

1. Create a free Supabase project, then run [`database/migrations/001_document_chunks.sql`](database/migrations/001_document_chunks.sql) in its SQL Editor.
2. Copy `.env.example` to `.env` and set `SUPABASE_DB_URL` to the project’s **Session pooler** connection string. Never commit `.env`.
3. Install and index chunks:

   ```powershell
   python -m pip install -r requirements.txt
   python -m backend.index_chunks --input data/chunks/core_chunks.jsonl
   ```

4. Run the API locally:

   ```powershell
   python -m uvicorn backend.main:app --reload
   ```

Open `http://127.0.0.1:8000/docs` and use `POST /search` to test it. For a free Render deployment use `pip install -r requirements.txt` as the build command and `uvicorn backend.main:app --host 0.0.0.0 --port $PORT` as the start command. Add all `.env` values in Render’s environment-variable dashboard.
