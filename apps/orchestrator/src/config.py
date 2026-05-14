"""Pydantic Settings — validated at startup, fails fast if required vars are missing."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    # Server
    port: int = 8000
    debug: bool = False
    environment: str = "development"
    allowed_origins: list[str] = ["http://localhost:3000"]

    # Supabase
    supabase_url: str
    supabase_service_key: str

    # AI Providers
    anthropic_api_key: str
    openai_api_key: str

    # Redis
    upstash_redis_url: str
    upstash_redis_token: str

    # Internal auth (shared secret between web app and orchestrator)
    internal_api_secret: str


settings = Settings()  # type: ignore[call-arg]
