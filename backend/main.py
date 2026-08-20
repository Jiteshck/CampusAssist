from fastapi import FastAPI, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .config import get_settings
from .embeddings import embed_texts
from .vector_store import search_chunks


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
