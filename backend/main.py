import math
import psycopg
import time
import random
import sib_api_v3_sdk
from sib_api_v3_sdk.rest import ApiException

from fastapi import FastAPI, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from passlib.context import CryptContext

from .config import get_settings
from .embeddings import embed_texts
from .vector_store import search_chunks
from .generator import generate_answer
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

settings = get_settings()
app = FastAPI(title="CampusAssist API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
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

class AttendanceRequest(BaseModel):
    conducted: int
    attended: int

class AttendanceResponse(BaseModel):
    current_percentage: float
    status: str
    action_required: str

@app.post("/tools/attendance", response_model=AttendanceResponse)
def calculate_attendance(req: AttendanceRequest):
    if req.conducted <= 0 or req.attended > req.conducted or req.attended < 0:
        raise HTTPException(status_code=400, detail="Invalid attendance numbers provided.")

    current = (req.attended / req.conducted) * 100
    target = 75.0

    if current >= target:
        safe_to_miss = math.floor((req.attended / 0.80) - req.conducted)
        return AttendanceResponse(
            current_percentage=round(current, 2),
            status="Safe",
            action_required=f"You can safely miss {safe_to_miss} consecutive classes and stay at or above 75%."
        )
    else:
        required = math.ceil((0.80 * req.conducted - req.attended) / 0.20)
        return AttendanceResponse(
            current_percentage=round(current, 2),
            status="Critical",
            action_required=f"You must attend the next {required} consecutive classes to reach 75%."
        )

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
                cur.execute("SELECT id FROM users WHERE email = %s", (user.email,))
                if cur.fetchone():
                    raise HTTPException(status_code=400, detail="Email is already registered.")
    except Exception as exc:
        if isinstance(exc, HTTPException):
            raise exc

    hashed_password = password_context.hash(user.password)
    otp_code = str(random.randint(100000, 999999))
    expires_at = time.time() + 300  # Valid for 5 minutes

    # Save to temporary store ONLY (DO NOT insert into Supabase here)
    otp_store[user.email] = {
        "name": user.name,
        "email": user.email,
        "password_hash": hashed_password,
        "otp": otp_code,
        "expires_at": expires_at
    }

    try:
        api_instance = sib_api_v3_sdk.TransactionalEmailsApi(sib_api_v3_sdk.ApiClient(configuration))
        sender = {"name": "CampusAssist MIT-WPU", "email": "learnkeepapp@gmail.com"}
        to = [{"email": user.email, "name": user.name}]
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

    return {"message": "OTP generated successfully", "email": user.email}

@app.post("/auth/verify-otp")
async def verify_otp(data: OtpVerify):
    record = otp_store.get(data.email)
    
    if not record:
        raise HTTPException(status_code=400, detail="No pending verification found for this email. Please sign up again.")
    
    if time.time() > record["expires_at"]:
        del otp_store[data.email]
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
                
                del otp_store[data.email]
                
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
                cur.execute("SELECT name, email, password_hash FROM users WHERE email = %s", (user.email,))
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
        email = idinfo['email']
        name = idinfo['name']

        is_new_user = False
        with psycopg.connect(settings.supabase_db_url) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT name, email FROM users WHERE email = %s", (email,))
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