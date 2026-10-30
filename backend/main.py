import math
import psycopg
import time
import random
import secrets
import json
import re
from pathlib import Path
from typing import Annotated
from datetime import date, datetime, time as datetime_time
from zoneinfo import ZoneInfo
from contextlib import contextmanager
import sib_api_v3_sdk
from sib_api_v3_sdk.rest import ApiException

from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Header
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field, field_validator
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from passlib.context import CryptContext

from .config import get_settings
from .embeddings import embed_texts
from .vector_store import search_chunks
from .generator import generate_answer
from .vector_store import upsert_chunks
from campusassist_ingestion.pipeline import ingest_pdf, IngestionConfig
from campusassist_ingestion.chunking import chunks_from_record, ChunkingConfig
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

settings = get_settings()
app = FastAPI(title="CampusAssist API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "OPTIONS"],
    allow_headers=["*"],
)

class SearchRequest(BaseModel):
    query: str = Field(min_length=3, max_length=1_000)
    limit: int = Field(default=5, ge=1, le=10)

class SearchResult(BaseModel):
    chunk_id: str
    document_id: str
    document_title: str
    category: str
    source_file_name: str
    page_number: int
    extraction_method: str
    text: str
    similarity: float

class ChatResponse(BaseModel):
    answer: str
    sources: list[SearchResult]

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}

@app.post("/search", response_model=list[SearchResult])
async def search(request: SearchRequest) -> list[dict]:
    try:
        embedding = (await run_in_threadpool(embed_texts, [request.query], settings.embedding_model))[0]
        return await run_in_threadpool(search_chunks, settings.supabase_db_url, embedding, request.limit)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Search service is temporarily unavailable.") from exc

@app.post("/chat", response_model=ChatResponse)
async def chat(request: SearchRequest) -> dict:
    try:
        embedding = (await run_in_threadpool(embed_texts, [request.query], settings.embedding_model))[0]
        retrieved_chunks = await run_in_threadpool(search_chunks, settings.supabase_db_url, embedding, request.limit)
        answer = await run_in_threadpool(generate_answer, request.query, retrieved_chunks)
        return {
            "answer": answer,
            "sources": retrieved_chunks
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Chat service encountered an error.") from exc

# ---------------- Admin document ingestion dashboard ----------------
ADMIN_UPLOAD_DIR = Path("data/raw/admin_uploads")
ADMIN_PROCESSED_DIR = Path("data/processed/admin_uploads")
ADMIN_MAX_UPLOAD_BYTES = 25 * 1024 * 1024


def _require_admin(x_admin_key: str | None) -> None:
    configured_key = settings.admin_api_key
    if not configured_key:
        raise HTTPException(status_code=503, detail="Admin dashboard is not configured. Set CAMPUSASSIST_ADMIN_KEY in the backend environment.")
    if not x_admin_key or not secrets.compare_digest(x_admin_key, configured_key):
        raise HTTPException(status_code=401, detail="Invalid admin key.")


def _process_uploaded_pdf(stored_path: Path, original_name: str, title: str, category: str) -> dict:
    """Run PDF extraction/OCR -> chunking -> embeddings -> Supabase upsert."""
    record = ingest_pdf(stored_path, IngestionConfig())
    if not any(page.get("cleaned_text", "").strip() for page in record.get("pages", [])):
        raise ValueError("No readable text was extracted. If this is a scanned PDF, check that Tesseract OCR is installed.")

    safe_title = title.strip() or Path(original_name).stem
    safe_category = category.strip() or "general"
    record["document_title_hint"] = safe_title
    record["source_category_hint"] = safe_category
    record["source"]["file_name"] = original_name

    ADMIN_PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    processed_path = ADMIN_PROCESSED_DIR / f"{record['document_id']}.json"
    processed_path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")

    chunks = chunks_from_record(record, ChunkingConfig())
    if not chunks:
        raise ValueError("The PDF was readable, but no searchable text chunks were created.")

    batch_size = 32
    uploaded = 0
    for start in range(0, len(chunks), batch_size):
        batch = chunks[start:start + batch_size]
        embeddings = embed_texts([chunk["text"] for chunk in batch], settings.embedding_model)
        for chunk, embedding in zip(batch, embeddings, strict=True):
            if len(embedding) != settings.embedding_dimensions:
                raise RuntimeError(f"Embedding dimension mismatch: expected {settings.embedding_dimensions}, received {len(embedding)}.")
            chunk["embedding"] = embedding
            chunk["document_title"] = chunk.pop("document_title_hint", "")
            chunk["category"] = chunk.pop("source_category_hint", "")
        uploaded += upsert_chunks(settings.supabase_db_url, batch)

    return {
        "document_id": record["document_id"],
        "title": safe_title,
        "category": safe_category,
        "file_name": original_name,
        "page_count": record["pdf_properties"]["page_count"],
        "chunk_count": len(chunks),
        "indexed_chunks": uploaded,
        "classification": record["classification"],
        "warnings": [warning for page in record["pages"] for warning in page.get("warnings", [])][:20],
    }


@app.get("/admin/documents")
def admin_list_documents(x_admin_key: str | None = Header(default=None, alias="X-Admin-Key")):
    _require_admin(x_admin_key)
    try:
        with psycopg.connect(settings.supabase_db_url) as conn:
            with conn.cursor() as cur:
                cur.execute("""SELECT document_id, MAX(document_title), MAX(category), MAX(source_file_name),
                                      COUNT(*) AS chunks, COUNT(DISTINCT page_number) AS pages,
                                      MAX(updated_at) AS last_updated
                               FROM public.document_chunks
                               GROUP BY document_id
                               ORDER BY MAX(updated_at) DESC NULLS LAST, document_id""")
                rows = cur.fetchall()
        return {"documents": [
            {"document_id": r[0], "title": r[1] or r[3] or r[0], "category": r[2] or "general",
             "file_name": r[3] or "", "chunks": int(r[4]), "pages": int(r[5]),
             "last_updated": r[6].isoformat() if r[6] else None}
            for r in rows
        ]}
    except Exception as exc:
        print(f"Admin document listing failed: {exc}")
        raise HTTPException(status_code=503, detail="Unable to load indexed documents. Check the database configuration.") from exc


@app.post("/admin/documents/upload")
async def admin_upload_document(
    file: Annotated[UploadFile, File(...)],
    title: Annotated[str, Form()] = "",
    category: Annotated[str, Form()] = "general",
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
):
    _require_admin(x_admin_key)
    original_name = Path(file.filename or "document.pdf").name
    if not original_name.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF documents are supported.")
    raw = await file.read(ADMIN_MAX_UPLOAD_BYTES + 1)
    await file.close()
    if len(raw) > ADMIN_MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="PDF is too large. Maximum upload size is 25 MB.")
    if not raw.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="The uploaded file does not look like a valid PDF.")

    # A unique internal filename avoids document/chunk ID collisions when titles repeat.
    stem = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(original_name).stem).strip("_-")[:50] or "document"
    internal_name = f"DOC{int(time.time() * 1000)}{secrets.randbelow(999999):06d}_{stem}.pdf"
    ADMIN_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    stored_path = ADMIN_UPLOAD_DIR / internal_name
    stored_path.write_bytes(raw)
    try:
        result = await run_in_threadpool(_process_uploaded_pdf, stored_path, original_name, title, category)
        return {"message": "Document processed and indexed successfully.", **result}
    except Exception as exc:
        print(f"Admin ingestion failed for {original_name}: {exc}")
        raise HTTPException(status_code=500, detail=f"Document processing failed: {str(exc)[:300]}") from exc


class AttendanceRequest(BaseModel):
    conducted: int = Field(ge=1)
    attended: int = Field(ge=0)

class AttendanceResponse(BaseModel):
    current_percentage: float
    status: str
    action_required: str

@app.post("/tools/attendance", response_model=AttendanceResponse)
def calculate_attendance(req: AttendanceRequest):
    if req.attended > req.conducted:
        raise HTTPException(status_code=400, detail="Attended classes cannot exceed conducted classes.")

    current = (req.attended / req.conducted) * 100
    target = 80.0
    if current >= target:
        safe_to_miss = max(0, math.floor((req.attended / (target / 100)) - req.conducted))
        return AttendanceResponse(
            current_percentage=round(current, 2), status="Safe",
            action_required=f"You can miss up to {safe_to_miss} classes and remain at or above 80%."
        )
    required = max(0, math.ceil(((target / 100) * req.conducted - req.attended) / (1 - target / 100)))
    return AttendanceResponse(
        current_percentage=round(current, 2), status="Critical",
        action_required=f"Attend the next {required} consecutive classes to reach 80%."
    )

# ---------------- Timetable-based attendance tracking ----------------
ATTENDANCE_TZ = ZoneInfo("Asia/Kolkata")
ATTENDANCE_THRESHOLD = 80.0
WEEKDAY_NAMES = {0: "Monday", 1: "Tuesday", 2: "Wednesday", 3: "Thursday", 4: "Friday"}

class TimetableEntry(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    weekday: int = Field(ge=0, le=4, description="Monday=0 through Friday=4")
    start_time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end_time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    room: str | None = Field(default=None, max_length=50)

    @field_validator("subject")
    @classmethod
    def subject_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Subject cannot be blank")
        return value.strip()

class TimetableSaveRequest(BaseModel):
    entries: list[TimetableEntry] = Field(max_length=100)

class AttendanceMarkRequest(BaseModel):
    status: str

    @field_validator("status")
    @classmethod
    def status_must_be_valid(cls, value: str) -> str:
        value = value.lower().strip()
        if value not in {"present", "absent", "not_conducted"}:
            raise ValueError("Status must be 'present', 'absent', or 'not_conducted'")
        return value

def _attendance_connect():
    if not settings.supabase_db_url:
        raise RuntimeError("Database is not configured")
    return psycopg.connect(settings.supabase_db_url)

def _attendance_summary(cur, email: str):
    cur.execute(
        """SELECT COUNT(*) FILTER (WHERE status IN ('present','absent')) AS conducted,
                  COUNT(*) FILTER (WHERE status = 'present') AS attended
           FROM attendance_records WHERE student_email = %s""", (email,)
    )
    row = cur.fetchone()
    conducted, attended = int(row[0] or 0), int(row[1] or 0)
    percentage = round(attended * 100 / conducted, 2) if conducted else 0.0
    return {"conducted": conducted, "attended": attended,
            "absent": conducted - attended, "percentage": percentage,
            "threshold": ATTENDANCE_THRESHOLD,
            "below_threshold": conducted > 0 and percentage < ATTENDANCE_THRESHOLD}

@app.get("/attendance/{email}/dashboard")
def attendance_dashboard(email: EmailStr):
    today = datetime.now(ATTENDANCE_TZ).date()
    weekday = today.weekday()
    try:
        with _attendance_connect() as conn:
            with conn.cursor() as cur:
                cur.execute("""SELECT id, subject, weekday, start_time::text, end_time::text, room
                               FROM attendance_timetable WHERE student_email=%s AND active=TRUE ORDER BY weekday, start_time""", (str(email),))
                timetable = [dict(id=r[0], subject=r[1], weekday=r[2], weekday_name=WEEKDAY_NAMES.get(r[2], ""),
                                  start_time=r[3][:5] if r[3] else "", end_time=r[4][:5] if r[4] else "", room=r[5]) for r in cur.fetchall()]
                cur.execute("""SELECT t.id, t.subject, t.start_time::text, t.end_time::text, t.room, r.status
                               FROM attendance_timetable t
                               LEFT JOIN attendance_records r ON r.class_id=t.id AND r.class_date=%s AND r.student_email=t.student_email
                               WHERE t.student_email=%s AND t.weekday=%s AND t.active=TRUE ORDER BY t.start_time""", (today, str(email), weekday))
                todays_classes = [dict(id=r[0], subject=r[1], start_time=r[2][:5] if r[2] else "",
                                       end_time=r[3][:5] if r[3] else "", room=r[4], status=r[5]) for r in cur.fetchall()]
                summary = _attendance_summary(cur, str(email))
                subject_summaries = _subject_attendance_summaries(cur, str(email))
                cur.execute("SELECT name FROM users WHERE lower(email)=lower(%s)", (str(email),))
                user_row = cur.fetchone()
                return {"date": today.isoformat(), "weekday": WEEKDAY_NAMES.get(weekday, "Weekend"),
                        "student_name": user_row[0] if user_row else "Student", "timetable": timetable,
                        "today_classes": todays_classes, "summary": summary,
                        "subject_summaries": subject_summaries}
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Attendance dashboard error: {exc}")
        raise HTTPException(status_code=503, detail="Attendance service is temporarily unavailable.") from exc

@app.put("/attendance/{email}/timetable")
def save_attendance_timetable(email: EmailStr, request: TimetableSaveRequest):
    # Timetable is replaced as a whole so the UI can save a weekly schedule in one operation.
    seen = set()
    for entry in request.entries:
        key = (entry.weekday, entry.start_time, entry.subject.casefold())
        if key in seen:
            raise HTTPException(status_code=400, detail="Duplicate subject/time entry in timetable.")
        seen.add(key)
        if entry.end_time and entry.end_time <= entry.start_time:
            raise HTTPException(status_code=400, detail="A lecture end time must be later than its start time.")
    try:
        with _attendance_connect() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM users WHERE lower(email)=lower(%s)", (str(email),))
                if not cur.fetchone():
                    raise HTTPException(status_code=404, detail="Student account was not found.")
                # Soft-disable old entries so historical attendance records remain intact.
                cur.execute("UPDATE attendance_timetable SET active=FALSE WHERE student_email=%s", (str(email),))
                for entry in request.entries:
                    cur.execute("""INSERT INTO attendance_timetable(student_email, subject, weekday, start_time, end_time, room, active)
                                   VALUES (%s,%s,%s,%s,%s,%s,TRUE)
                                   ON CONFLICT (student_email, weekday, subject, start_time)
                                   DO UPDATE SET end_time=EXCLUDED.end_time, room=EXCLUDED.room, active=TRUE""",
                                (str(email), entry.subject, entry.weekday, entry.start_time,
                                 entry.end_time, entry.room))
                conn.commit()
        return {"message": "Weekly timetable saved.", "entries": len(request.entries)}
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Timetable save error: {exc}")
        raise HTTPException(status_code=503, detail="Could not save the timetable.") from exc

@app.post("/attendance/{email}/classes/{class_id}/mark")
def mark_attendance(email: EmailStr, class_id: int, request: AttendanceMarkRequest):
    today = datetime.now(ATTENDANCE_TZ).date()
    try:
        with _attendance_connect() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT subject, weekday FROM attendance_timetable WHERE id=%s AND student_email=%s", (class_id, str(email)))
                lecture = cur.fetchone()
                if not lecture:
                    raise HTTPException(status_code=404, detail="Lecture not found in this student's timetable.")
                if lecture[1] != today.weekday():
                    raise HTTPException(status_code=400, detail="You can only mark a lecture scheduled for today.")
                cur.execute("""INSERT INTO attendance_records(student_email, class_id, class_date, status, marked_at, source)
                               VALUES (%s,%s,%s,%s,NOW(),'student')
                               ON CONFLICT (student_email, class_id, class_date)
                               DO UPDATE SET status=EXCLUDED.status, marked_at=NOW(), source='student'
                               WHERE attendance_records.source='student'
                               RETURNING id""", (str(email), class_id, today, request.status))
                if not cur.fetchone():
                    raise HTTPException(status_code=409, detail="This lecture was finalized as absent and can no longer be changed.")
                conn.commit()
                summary = _attendance_summary(cur, str(email))
        return {"message": "Attendance updated.", "summary": summary}
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Attendance mark error: {exc}")
        raise HTTPException(status_code=503, detail="Could not update attendance.") from exc

def _subject_attendance_summaries(cur, email: str):
    """Return cumulative attendance grouped by subject for one student.

    Each recorded lecture counts once. Subjects are grouped by their timetable
    subject name, so repeated weekly lectures for the same subject are combined.
    """
    cur.execute(
        """SELECT t.subject,
                  COUNT(r.id) FILTER (WHERE r.status IN ('present','absent')) AS conducted,
                  COUNT(r.id) FILTER (WHERE r.status = 'present') AS attended
           FROM attendance_timetable t
           LEFT JOIN attendance_records r
             ON r.class_id = t.id AND r.student_email = t.student_email
           WHERE t.student_email = %s
           GROUP BY t.subject
           ORDER BY t.subject""",
        (email,),
    )
    summaries = []
    for subject, conducted, attended in cur.fetchall():
        conducted = int(conducted or 0)
        attended = int(attended or 0)
        if conducted == 0:
            continue
        percentage = (attended / conducted) * 100
        summaries.append({
            "subject": subject,
            "conducted": conducted,
            "attended": attended,
            "absent": conducted - attended,
            "percentage": percentage,
            "below_threshold": percentage < ATTENDANCE_THRESHOLD,
        })
    return summaries


def finalize_daily_attendance():
    """At 23:59 IST on weekdays, auto-mark unmarked lectures absent, then
    send one reminder email for every subject whose attendance is below 80%.
    """
    today = datetime.now(ATTENDANCE_TZ).date()
    if today.weekday() > 4:
        return

    reminders = []
    try:
        with _attendance_connect() as conn:
            with conn.cursor() as cur:
                # Missing marks for today's scheduled lectures become absences.
                # Existing student marks are preserved by ON CONFLICT DO NOTHING.
                cur.execute(
                    """INSERT INTO attendance_records
                           (student_email, class_id, class_date, status, source)
                       SELECT t.student_email, t.id, %s, 'absent', 'auto'
                       FROM attendance_timetable t
                       WHERE t.weekday = %s AND t.active = TRUE
                       ON CONFLICT (student_email, class_id, class_date) DO NOTHING""",
                    (today, today.weekday()),
                )
                cur.execute("SELECT DISTINCT student_email FROM attendance_timetable WHERE active=TRUE")
                emails = [row[0] for row in cur.fetchall()]
                for email in emails:
                    subject_summaries = _subject_attendance_summaries(cur, email)
                    below_target = [item for item in subject_summaries if item["below_threshold"]]
                    if not below_target:
                        continue
                    cur.execute("SELECT name FROM users WHERE email=%s", (email,))
                    user_row = cur.fetchone()
                    name = user_row[0] if user_row else "Student"
                    for item in below_target:
                        reminders.append((email, name, item.copy()))
                conn.commit()

        for email, name, item in reminders:
            message = (
                f"Your attendance for {item['subject']} is {item['percentage']:.1f}% "
                f"({item['attended']} attended out of {item['conducted']} recorded lectures). "
                f"This is below the required {ATTENDANCE_THRESHOLD:.0f}%. "
                f"Please attend upcoming {item['subject']} lectures regularly to improve your attendance. "
                "Any lecture not marked by the end of the day is automatically recorded as absent."
            )
            email_subject = f"Attendance Alert: {item['subject']} is below {ATTENDANCE_THRESHOLD:.0f}%"
            send_notification_email(email, name, email_subject, message)
        print(
            f"Attendance finalizer completed for {today}; "
            f"subject-specific reminder emails attempted: {len(reminders)}"
        )
    except Exception as exc:
        print(f"Daily attendance finalizer failed: {exc}")

attendance_scheduler = BackgroundScheduler(timezone=ATTENDANCE_TZ)

@app.on_event("startup")
def start_attendance_scheduler():
    # Single-process deployment only. For multi-worker production, run this job as a separate worker/cron.
    if not attendance_scheduler.running:  #auto email for less then 80
        attendance_scheduler.add_job(finalize_daily_attendance, CronTrigger(day_of_week="mon-fri", hour=23, minute=59, timezone=ATTENDANCE_TZ),
                                     id="daily_attendance_finalizer", replace_existing=True, misfire_grace_time=3600)
        attendance_scheduler.start()

@app.on_event("shutdown")
def stop_attendance_scheduler():
    if attendance_scheduler.running:
        attendance_scheduler.shutdown(wait=False)

password_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

class UserSignup(BaseModel):
    name: str
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class OtpVerify(BaseModel):
    email: EmailStr
    otp: str

# In-memory temporary store for OTP verification
otp_store = {}

# Brevo Configuration
configuration = sib_api_v3_sdk.Configuration()
configuration.api_key['api-key'] = settings.brevo_api_key

def send_notification_email(to_email: str, to_name: str, subject: str, message: str):
    """Helper function to send transactional notifications via Brevo"""
    try:
        api_instance = sib_api_v3_sdk.TransactionalEmailsApi(sib_api_v3_sdk.ApiClient(configuration))
        sender = {"name": "CampusAssist MIT-WPU", "email": "learnkeepapp@gmail.com"}
        to = [{"email": to_email, "name": to_name}]
        html_content = f"""
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h2 style="color: #2563EB;">CampusAssist Security Notification</h2>
            <p>Hello <b>{to_name}</b>,</p>
            <p>{message}</p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
            <p style="font-size: 11px; color: #64748b;">MIT World Peace University · Student Service Desk Assistant</p>
        </div>
        """
        email_params = sib_api_v3_sdk.SendSmtpEmail(
            to=to,
            html_content=html_content,
            sender=sender,
            subject=subject
        )
        api_instance.send_transac_email(email_params)
    except ApiException as e:
        print(f"Brevo notification email error: {e}")

@app.post("/auth/signup")
async def signup(user: UserSignup):
    # Check if user already exists in Supabase
    try:
        with psycopg.connect(settings.supabase_db_url) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM users WHERE lower(email) = lower(%s)", (str(user.email).strip().lower(),))
                if cur.fetchone():
                    raise HTTPException(status_code=400, detail="Email is already registered.")
    except Exception as exc:
        if isinstance(exc, HTTPException):
            raise exc

    hashed_password = password_context.hash(user.password)
    otp_code = str(random.randint(100000, 999999))
    expires_at = time.time() + 300  # Valid for 5 minutes

    # Save to temporary store ONLY (DO NOT insert into Supabase here)
    normalized_email = str(user.email).strip().lower()
    otp_store[normalized_email] = {
        "name": user.name,
        "email": normalized_email,
        "password_hash": hashed_password,
        "otp": otp_code,
        "expires_at": expires_at
    }

    try:
        api_instance = sib_api_v3_sdk.TransactionalEmailsApi(sib_api_v3_sdk.ApiClient(configuration))
        sender = {"name": "CampusAssist MIT-WPU", "email": "learnkeepapp@gmail.com"}
        to = [{"email": normalized_email, "name": user.name}]
        html_content = f"""
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
            <h2>Verification Code, {user.name}</h2>
            <p>Your verification code for CampusAssist is:</p>
            <h1 style="color: #2563EB; font-size: 32px; letter-spacing: 4px;">{otp_code}</h1>
        </div>
        """
        email_params = sib_api_v3_sdk.SendSmtpEmail(
            to=to,
            html_content=html_content,
            sender=sender,
            subject="Verify your CampusAssist Account"
        )
        api_instance.send_transac_email(email_params)
    except ApiException as e:
        print(f"Brevo API error (Falling back to console OTP): {e}")

    return {"message": "OTP generated successfully", "email": normalized_email}

@app.post("/auth/verify-otp")
async def verify_otp(data: OtpVerify):
    normalized_email = str(data.email).strip().lower()
    record = otp_store.get(normalized_email)
    
    if not record:
        raise HTTPException(status_code=400, detail="No pending verification found for this email. Please sign up again.")
    
    if time.time() > record["expires_at"]:
        del otp_store[normalized_email]
        raise HTTPException(status_code=400, detail="Verification code has expired. Please request a new one.")
    
    if record["otp"] != data.otp:
        raise HTTPException(status_code=400, detail="Invalid verification code.")
    
    try:
        with psycopg.connect(settings.supabase_db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT INTO users (name, email, password_hash) VALUES (%s, %s, %s) RETURNING name, email",
                    (record["name"], record["email"], record["password_hash"])
                )
                db_user = cur.fetchone()
                conn.commit()
                
                del otp_store[normalized_email]
                
                # Send welcome/account creation email
                send_notification_email(
                    db_user[1], 
                    db_user[0], 
                    "Welcome to CampusAssist - Account Created", 
                    "Your MIT-WPU CampusAssist account has been successfully verified and created."
                )
                
                return {"message": "Account verified and created successfully", "name": db_user[0], "email": db_user[1]}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))

@app.post("/auth/login")
async def login(user: UserLogin):
    try:
        with psycopg.connect(settings.supabase_db_url) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT name, email, password_hash FROM users WHERE lower(email) = lower(%s)", (str(user.email).strip().lower(),))
                row = cur.fetchone()
                if not row or not password_context.verify(user.password, row[2]):
                    raise HTTPException(status_code=401, detail="Invalid email or password.")
                
                return {"message": "Login successful", "name": row[0], "email": row[1]}
    except Exception as exc:
        if isinstance(exc, HTTPException):
            raise exc
        raise HTTPException(status_code=500, detail=str(exc))

class GoogleAuthRequest(BaseModel):
    token: str

@app.post("/auth/google")
async def google_auth(data: GoogleAuthRequest):
    try:
        idinfo = id_token.verify_oauth2_token(
            data.token, 
            google_requests.Request(), 
            settings.google_client_id, 
            clock_skew_in_seconds=10
        )
        email = str(idinfo['email']).strip().lower()
        name = idinfo.get('name') or email.split('@')[0]
        if not idinfo.get('email_verified', False):
            raise HTTPException(status_code=401, detail='Google email is not verified.')

        is_new_user = False
        with psycopg.connect(settings.supabase_db_url) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT name, email FROM users WHERE lower(email) = lower(%s) ORDER BY id LIMIT 1", (email,))
                row = cur.fetchone()
                
                if not row:
                    is_new_user = True
                    dummy_password = password_context.hash("GOOGLE_AUTH_SECURE_USER")
                    cur.execute(
                        "INSERT INTO users (name, email, password_hash) VALUES (%s, %s, %s) RETURNING name, email",
                        (name, email, dummy_password)
                    )
                    row = cur.fetchone()
                    conn.commit()

        # Send notification email for Google sign-in / registration
        subject = "Welcome to CampusAssist - Google Sign-In" if is_new_user else "CampusAssist Login Alert"
        msg = "Your account was successfully created using Google OAuth." if is_new_user else "You have successfully logged into CampusAssist using Google OAuth."
        send_notification_email(email, name, subject, msg)

        return {"message": "Google login successful", "name": row[0], "email": row[1]}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Google authentication failed: {str(exc)}")