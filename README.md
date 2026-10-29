# CampusAssist: AI-Powered Student Service Assistant & Portal

This repository contains the complete CampusAssist pipeline, from offline document ingestion to the React-based AI chat interface using Retrieval-Augmented Generation (RAG), secure user authentication with Brevo email verification, Google OAuth, and deterministic academic tools.

## Architecture

1. **Document Ingestion**: `PDF -> page-level text/OCR -> normalized text + metadata -> JSON`
2. **Chunking**: `JSON -> overlapping text chunks -> JSONL`
3. **Retrieval & Generation**: `FastAPI + Supabase (pgvector) + Google Gemini`
4. **Authentication & Security**: `PostgreSQL + bcrypt + Brevo SMTP OTP Verification + Google OAuth 2.0`
5. **Frontend Interface**: `React + Vite + Tailwind CSS + Lucide Icons`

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

- Source path
- Page number
- Extraction method
- Cleaned text
- Raw text
- Document metadata
- PDF properties
- Image counts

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

- `text`
- `scanned`
- `hybrid`
- `empty`

The classification is based on the extraction methods used across its pages.

### Create Chunks

After ingestion, convert the approved core records into one JSONL dataset for later embeddings:

```powershell
python -m campusassist_ingestion.chunking data/processed/core --output data/chunks/core_chunks.jsonl
```

Chunks are created per page, so they never lose their page citation.

By default, chunks contain:

- Up to 1,500 characters
- 250-character overlap
- Document ID
- Source hash
- Category hint
- Page number
- Extraction method

No embedding model or database is used during this stage.

---

## Part 2: Backend — FastAPI, Supabase, Authentication & Gemini

CampusAssist uses the free open-source `sentence-transformers/all-MiniLM-L6-v2` model for local embeddings.

The model produces **384-dimensional embeddings**, which are stored in **Supabase pgvector**.

Google Gemini is used for answer generation, with FastAPI providing the backend API and robust user authentication.

### Technology Stack

- **Embeddings:** `sentence-transformers/all-MiniLM-L6-v2`
- **Vector Database:** Supabase PostgreSQL (`users` table + `document_chunks`) + pgvector
- **Authentication & Security:** `bcrypt` (password hashing), Brevo API (Transactional OTP emails), Google OAuth 2.0 (`google-auth`)
- **LLM:** Google Gemini
- **Backend:** FastAPI
- **API Server:** Uvicorn

### Setup & Indexing

1. Create a free Supabase project.

2. Run the database migrations:
   - Run `database/migrations/001_document_chunks.sql` in the Supabase SQL Editor.
   - Run the users table migration:
     ```sql
     CREATE TABLE IF NOT EXISTS users (
         id SERIAL PRIMARY KEY,
         name VARCHAR(255) NOT NULL,
         email VARCHAR(255) UNIQUE NOT NULL,
         password_hash VARCHAR(255) NOT NULL,
         created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     );
     ```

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
   BREVO_API_KEY=<your Brevo API key for OTP emails>
   GOOGLE_CLIENT_ID=<your Google OAuth Client ID>
   ```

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

- `POST /search` — retrieve relevant document chunks
- `POST /chat` — generate an AI answer using retrieved context
- `POST /tools/attendance` — deterministic attendance risk calculation
- `POST /auth/signup` — initiate registration & send OTP via Brevo
- `POST /auth/verify-otp` — verify OTP and persist hashed user in Supabase
- `POST /auth/login` — password authentication with `bcrypt` verification
- `POST /auth/google` — verify Google OAuth tokens

---

## Part 3: Frontend — React UI & Authentication

The CampusAssist frontend provides a modern, ChatGPT-like interface coupled with secure student authentication and an interactive attendance risk calculator.

It is built using:

- React
- Vite
- Tailwind CSS
- Lucide Icons
- `@react-oauth/google`

### Setup & Run

1. Navigate to the frontend directory:

   ```powershell
   cd frontend
   ```

2. Install Node dependencies:

   ```powershell
   npm install
   ```

3. Configure frontend environment variables (`frontend/.env`):

   ```text
   VITE_GOOGLE_CLIENT_ID=<your Google OAuth Client ID>
   ```

4. Start the development server:

   ```powershell
   npm run dev
   ```

Open:

`http://localhost:5173`

The CampusAssist portal will present the login/signup screen with Google OAuth and email verification, leading directly to the student dashboard and chat interface.

---

## Project Scope

The current MVP covers:

- Official MIT-WPU PDF ingestion
- Automatic OCR fallback for scanned pages
- Page-level metadata preservation
- Page-aware chunking
- Local semantic embeddings
- Supabase pgvector storage
- Semantic retrieval
- Gemini-powered RAG responses
- FastAPI backend
- React/Vite/Tailwind interface with dynamic time-based greetings
- Secure authentication suite (`bcrypt` hashing, Brevo OTP verification with terminal fallback, Google OAuth)
- Deterministic Attendance Risk Calculator with bounded semester projections
- Source citations in the student-facing experience
- Local development and Render deployment

---

## Next Priority

1. Validate retrieval quality across different document categories
2. Test citation accuracy and answer grounding
3. Expand test coverage for deterministic academic calculation tools
## Timetable-based attendance tracker

The attendance calculator now supports a recurring Monday-Friday timetable, per-lecture daily attendance marking, automatic absent records for lectures left unmarked, an 80% cumulative attendance dashboard, and weekday email reminders while attendance is below 80%.

### Setup

1. In the Supabase SQL Editor, run `database/migrations/002_timetable_attendance.sql` after the existing `user_table.sql` migration.
2. Install backend dependencies from the project root: `pip install -r requirements.txt` (this includes APScheduler).
3. Ensure `SUPABASE_DB_URL` and `BREVO_API_KEY` are configured in the backend environment. Brevo must be configured with a valid sender email.
4. Start the backend as a single worker with `uvicorn backend.main:app --reload` from the project root. The scheduler finalizes attendance at 11:59 PM India time, Monday-Friday.
5. Start the frontend with `npm install` and `npm run dev` from `frontend/`. Optionally set `VITE_API_BASE_URL` in `frontend/.env` to the backend URL; the default is `http://127.0.0.1:8000`.
6. Log in, open Attendance Tracker, add one timetable row per lecture, and save. On each weekday, mark each scheduled lecture Present or Absent. Any lecture not marked by 11:59 PM is auto-recorded as Absent. If cumulative attendance is below 80%, the service emails a reminder on weekdays.

### Operational limitations and security note

- The in-process APScheduler is intended for local/single-worker use. In a multi-worker or serverless deployment, run the finalizer as a separate single scheduled worker/cron job to avoid duplicate execution and ensure it runs when the web app is idle.
- The current project does not yet issue authenticated sessions or tokens. The attendance endpoints currently identify a student by email in the URL; this is suitable only for a local prototype and is **not secure for public deployment** because a caller could impersonate another email. Add server-verified authentication/authorization before deploying this feature publicly.
- The scheduler must be running at 11:59 PM for same-day auto-finalization. If the backend is offline at that time, missed classes may not be finalized automatically.
- Emails are sent using the existing Brevo configuration. Delivery depends on valid API credentials, sender verification, and provider availability.


## Admin document dashboard (RAG ingestion)

A simple staff-facing dashboard is available at `http://localhost:5173/admin`. It allows a non-technical administrator to upload an approved PDF and run the complete ingestion flow: PDF text extraction, OCR fallback for scanned pages, page-aware chunking, embedding generation, and upserting chunks into Supabase pgvector.

### Configure admin access

1. In the backend root `.env`, set `CAMPUSASSIST_ADMIN_KEY` to a long, unique secret. Do not put this value in a `VITE_` variable or commit it to source control. Example: generate a secret with `python -c "import secrets; print(secrets.token_urlsafe(32))"`.
2. Install backend dependencies, including `python-multipart`: `pip install -r requirements.txt`.
3. Make sure the Supabase `document_chunks` migration has been applied and the backend has database and embedding-model access.
4. Start the backend with `uvicorn backend.main:app --reload` from the repository root. Start the frontend with `cd frontend && npm install && npm run dev`.
5. Open `http://localhost:5173/admin` and enter the admin key. Upload PDFs up to 25 MB.

The admin key is stored only in the current browser tab's `sessionStorage` and can be cleared with Sign out. The API checks the key server-side on each admin request. This is a lightweight shared-key admin gate intended for a local prototype; for public deployment, replace it with proper role-based authentication, audit logs, background jobs, and private document storage. OCR on scanned PDFs requires Tesseract to be installed on the backend machine.
