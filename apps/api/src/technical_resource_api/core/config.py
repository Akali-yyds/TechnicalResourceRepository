from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Technical Resource Repository API"
    environment: str = "development"
    database_url: str = (
        "postgresql+psycopg://postgres:postgres@localhost:5432/"
        "technical_resource_repository"
    )
    jwt_secret_key: str = "replace-with-a-secure-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    access_cookie_name: str = "trr_access_token"
    access_cookie_samesite: str = "lax"
    csrf_cookie_name: str = "trr_csrf_token"
    csrf_header_name: str = "X-CSRF-Token"
    cors_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )
    admin_emails: Annotated[list[str], NoDecode] = Field(default_factory=list)
    github_api_base_url: str = "https://api.github.com"
    github_token: str | None = None
    outbound_request_timeout_seconds: float = 10.0
    media_root: Path = Path("storage")
    media_url_path: str = "/media"
    cover_upload_max_bytes: int = 10 * 1024 * 1024

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @field_validator("admin_emails", mode="before")
    @classmethod
    def parse_admin_emails(cls, value: str | list[str] | None) -> list[str]:
        if value is None:
            return []
        if isinstance(value, list):
            return [item.strip().lower() for item in value if item and item.strip()]

        raw_value = value.strip()
        if not raw_value:
            return []

        if raw_value.startswith("[") and raw_value.endswith("]"):
            import json

            parsed = json.loads(raw_value)
            if not isinstance(parsed, list):
                raise ValueError("ADMIN_EMAILS must be a JSON array or a comma-separated string")
            return [str(item).strip().lower() for item in parsed if str(item).strip()]

        return [item.strip().lower() for item in raw_value.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
