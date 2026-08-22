# CampusAssist: AI-Powered Student Service Assistant

This repository contains the complete CampusAssist pipeline, from offline document ingestion to the React-based AI chat interface using Retrieval-Augmented Generation (RAG).

## Architecture

1. **Document Ingestion**: `PDF -> page-level text/OCR -> normalized text + metadata -> JSON`
2. **Chunking**: `JSON -> overlapping text chunks -> JSONL`
3. **Retrieval & Generation**: `FastAPI + Supabase (pgvector) + Google Gemini`
4. **Frontend Interface**: `React + Vite + Tailwind CSS`

---

## Part 1: Document Ingestion & Chunking

This stage processes official MIT-WPU PDFs. It deliberately isolates text extraction and chunking from the embedding and database stages.

### Setup

1. Install Python 3.10 or newer.

2. Install the Python packages:

   ```powershell
   python -m pip install -r requirements.txt
   ```

3. Install [Tesseract OCR](https://github.com/UB-Mannheim/tesseract/wiki) and ensure `tesseract.exe` is on `PATH`.

   On Windows, alternatively set `TESSERACT_CMD` to its full path for the current terminal:

   ```powershell
   $env:TESSERACT_CMD = 'C:\Program Files\Tesseract-OCR\tesseract.exe'
   ```

Place source PDFs under `data/raw/` (subfolders are supported). The source files are never changed.

### Run Ingestion

```powershell
python -m campusassist_ingestion data/raw --output-dir data/processed --recursive
```

Each PDF produces `data/processed/<document-id>.json`.

The output is page-oriented and preserves:

* Source path
* Page number
* Extraction method
* Cleaned text
* Raw text
* Document metadata
* PDF properties
* Image counts

The resulting records are intentionally suitable as the input to a later chunking stage.

### Useful Options

```powershell
# Inspect a single PDF and print its JSON instead of saving it
python -m campusassist_ingestion data/raw/student/DOC002_Student-Manual-2026.pdf --print-json

# Improve OCR for small text/tables (slower)
python -m campusassist_ingestion data/raw --ocr-dpi 300 --ocr-psm 6

# Do not invoke OCR; useful for a quick PyMuPDF-only audit
python -m campusassist_ingestion data/raw --no-ocr
```

### OCR Behaviour

PyMuPDF is always tried first.

A page is considered scanned/low-text when it contains fewer than 40 alphanumeric characters. That page is rendered and sent to Tesseract for OCR.

If OCR is unavailable or fails, the output remains valid and records the page-level warning.

A document is classified as one of:

* `text`
* `scanned`
* `hybrid`
* `empty`

The classification is based on the extraction methods used across its pages.

### Create Chunks

After ingestion, convert the approved core records into one JSONL dataset for later embeddings:

```powershell
python -m campusassist_ingestion.chunking data/processed/core --output data/chunks/core_chunks.jsonl
```

Chunks are created per page, so they never lose their page citation.

By default, chunks contain:

* Up to 1,500 characters
* 250-character overlap
* Document ID
* Source hash
* Category hint
* Page number
* Extraction method

No embedding model or database is used during this stage.

---

## Part 2: Backend — FastAPI, Supabase & Gemini

CampusAssist uses the free open-source `sentence-transformers/all-MiniLM-L6-v2` model for local embeddings.

The model produces **384-dimensional embeddings**, which are stored in **Supabase pgvector**.

Google Gemini is used for answer generation, with FastAPI providing the backend API.

### Technology Stack

* **Embeddings:** `sentence-transformers/all-MiniLM-L6-v2`
* **Vector Database:** Supabase PostgreSQL + pgvector
* **LLM:** Google Gemini
* **Backend:** FastAPI
* **API Server:** Uvicorn

### Setup & Indexing

1. Create a free Supabase project.

2. Run the database migration:

   `database/migrations/001_document_chunks.sql`

   Copy the SQL from that file into the Supabase SQL Editor and execute it.

3. Obtain a free API key from [Google AI Studio](https://aistudio.google.com/).

4. Copy `.env.example` to `.env`:

   ```powershell
   Copy-Item .env.example .env
   ```

5. Configure the environment variables:

   ```text
   SUPABASE_DB_URL=<your Supabase Session pooler connection string>
   GEMINI_API_KEY=<your Google Gemini API key>
   GEMINI_MODEL=<your configured Gemini model>
   ```

   `SUPABASE_DB_URL` should use the project's **Session pooler** connection string.

   **Never commit `.env` to the repository.**

6. Install dependencies if you have not already:

   ```powershell
   python -m pip install -r requirements.txt
   ```

7. Index the chunks into the vector database:

   ```powershell
   python -m backend.index_chunks --input data/chunks/core_chunks.jsonl
   ```

### Run the API Locally

Start the FastAPI development server:

```powershell
python -m uvicorn backend.main:app --reload
```

Open:

`http://127.0.0.1:8000/docs`

This opens the interactive Swagger UI.

The main endpoints include:

* `POST /search` — retrieve relevant document chunks
* `POST /chat` — generate an AI answer using retrieved context

---

## Part 3: Frontend — React UI

The CampusAssist frontend provides a modern, ChatGPT-like interface for interacting with the AI assistant.

It is built using:

* React
* Vite
* Tailwind CSS

The interface is designed to provide answers with source citations so students can trace responses back to the official MIT-WPU documents.

### Setup & Run

1. Navigate to the frontend directory:

   ```powershell
   cd frontend
   ```

2. Install Node dependencies:

   ```powershell
   npm install
   ```

3. Start the development server:

   ```powershell
   npm run dev
   ```

Open:

`http://localhost:5173`

The CampusAssist AI chat interface should now be available in your browser.

---

## End-to-End Pipeline

The complete MVP pipeline is:

```text
Official MIT-WPU PDFs
        |
        v
+----------------------+
| Document Ingestion   |
| PyMuPDF + Tesseract  |
+----------------------+
        |
        v
Page-level JSON
        |
        v
+----------------------+
| Page-level Chunking  |
+----------------------+
        |
        v
JSONL Chunks
        |
        v
+-------------------------------+
| Sentence Transformers        |
| all-MiniLM-L6-v2              |
| 384-dimensional embeddings   |
+-------------------------------+
        |
        v
+----------------------+
| Supabase pgvector   |
+----------------------+
        |
        v
+----------------------+
| FastAPI Backend      |
| Retrieval + RAG      |
+----------------------+
        |
        v
+----------------------+
| Google Gemini        |
| Answer Generation    |
+----------------------+
        |
        v
+----------------------+
| React + Vite +       |
| Tailwind Frontend    |
+----------------------+
        |
        v
Student
```

---

## Online Deployment — Render

For a free Render web service deployment:

### Build Command

```text
pip install -r requirements.txt
```

### Start Command

```text
uvicorn backend.main:app --host 0.0.0.0 --port $PORT
```

### Environment Variables

Add the required `.env` values directly in Render's environment-variable dashboard:

```text
SUPABASE_DB_URL
GEMINI_API_KEY
GEMINI_MODEL
```

Do not upload or commit the local `.env` file.

---

## Project Scope

The current MVP covers:

* Official MIT-WPU PDF ingestion
* Automatic OCR fallback for scanned pages
* Page-level metadata preservation
* Page-aware chunking
* Local semantic embeddings
* Supabase pgvector storage
* Semantic retrieval
* Gemini-powered RAG responses
* FastAPI backend
* React/Vite/Tailwind chat interface
* Source citations in the student-facing experience
* Local development and Render deployment

The system is intentionally designed so that additional student-service features can be added on top of the existing RAG foundation.

---

## Next Priority

With the MVP pipeline fully documented and working, the next priority should be **indexing the remaining core MIT-WPU documents** before building additional features.

The recommended order is:

1. **Index the remaining 10 core MIT-WPU PDFs**
2. Validate retrieval quality across different document categories
3. Test citation accuracy and answer grounding
4. Identify gaps in the current RAG pipeline
5. Then build the **Attendance Risk Calculator** as the next major student-service feature

This keeps the document and retrieval foundation comprehensive before adding more application-specific functionality.
