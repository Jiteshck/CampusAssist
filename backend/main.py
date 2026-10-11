import math
import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from passlib.context import CryptContext

from .config import get_settings
from .embeddings import embed_texts
from .vector_store import search_chunks
from .generator import generate_answer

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
        # 1. Get embedding
        embedding = (await run_in_threadpool(embed_texts, [request.query], settings.embedding_model))[0]
        
        # 2. Search Supabase
        retrieved_chunks = await run_in_threadpool(search_chunks, settings.supabase_db_url, embedding, request.limit)
        
        # 3. Generate Answer using Gemini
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
        # Calculate how many classes can be safely missed
        # Formula: attended / (conducted + missed) = 0.80
        safe_to_miss = math.floor((req.attended / 0.80) - req.conducted)
        return AttendanceResponse(
            current_percentage=round(current, 2),
            status="Safe",
            action_required=f"You can safely miss {safe_to_miss} consecutive classes and stay at or above 75%."
        )
    else:
        # Calculate how many consecutive classes must be attended
        # Formula: (attended + required) / (conducted + required) = 0.80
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

@app.post("/auth/signup")
async def signup(user: UserSignup):
    hashed_password = password_context.hash(user.password)
    try:
        with psycopg.connect(settings.supabase_db_url) as conn:
            with conn.cursor() as cur:
                # Check if email exists
                cur.execute("SELECT id FROM users WHERE email = %s", (user.email,))
                if cur.fetchone():
                    raise HTTPException(status_code=400, detail="Email already registered.")
                
                # Insert new user
                cur.execute(
                    "INSERT INTO users (name, email, password_hash) VALUES (%s, %s, %s) RETURNING name, email",
                    (user.name, user.email, hashed_password)
                )
                db_user = cur.fetchone()
                conn.commit()
                return {"message": "User created successfully", "name": db_user[0], "email": db_user[1]}
    except Exception as exc:
        if isinstance(exc, HTTPException):
            raise exc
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
