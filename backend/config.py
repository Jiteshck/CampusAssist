from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")
    supabase_db_url: str
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    embedding_dimensions: int = 384
    cors_origins: str = "http://localhost:5173"
    brevo_api_key: str
    google_client_id: str
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    admin_api_key: str | None = Field(default=None, validation_alias="CAMPUSASSIST_ADMIN_KEY")
   

    @property
    def allowed_origins(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
