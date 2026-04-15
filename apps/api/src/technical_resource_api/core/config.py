from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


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
    admin_emails: list[str] = Field(default_factory=list)
    github_api_base_url: str = "https://api.github.com"
    github_token: str | None = None
    outbound_request_timeout_seconds: float = 10.0

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")


@lru_cache
def get_settings() -> Settings:
    return Settings()
