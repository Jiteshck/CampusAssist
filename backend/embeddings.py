from functools import lru_cache
from typing import Sequence


@lru_cache
def get_embedding_model(model_name: str):
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError as exc:
        raise RuntimeError("Install dependencies with: python -m pip install -r requirements.txt") from exc
    return SentenceTransformer(model_name)


def embed_texts(texts: Sequence[str], model_name: str) -> list[list[float]]:
    model = get_embedding_model(model_name)
    return model.encode(list(texts), normalize_embeddings=True, show_progress_bar=False).tolist()
