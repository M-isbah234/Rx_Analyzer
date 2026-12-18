from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    """Application settings loaded from the single root .env file."""

    model_config = SettingsConfigDict(
        env_file=ROOT_ENV_PATH,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    supabase_url: str = ""
    supabase_service_role_key: str = ""

    allowed_origins: str = "http://localhost:3000"

    storage_bucket: str = "prescriptions"
    signed_url_ttl_seconds: int = 3600
    max_upload_bytes: int = 10 * 1024 * 1024  # 10 MB

    @property
    def gemini_configured(self) -> bool:
        key = self.gemini_api_key.strip()
        return bool(key) and "your_" not in key and "placeholder" not in key

    @property
    def supabase_configured(self) -> bool:
        url = self.supabase_url.strip()
        key = self.supabase_service_role_key.strip()
        if not url or not key:
            return False
        if "your-project-ref" in url or "your_" in key or "placeholder" in url:
            return False
        return True

    @property
    def cors_origins(self) -> list[str]:
        origins = [
            origin.strip().rstrip("/")
            for origin in self.allowed_origins.split(",")
            if origin.strip()
        ]
        if "http://localhost:3000" not in origins:
            origins.append("http://localhost:3000")
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
