"""Pydantic settings for the FastAPI orchestrator."""

from typing import Self

from pydantic import AliasChoices, Field
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PLACEHOLDER_MARKERS = (
    "placeholder",
    "changeme",
    "change-me",
    "replace-me",
    "your-",
)


def is_placeholder(value: str | None) -> bool:
    if value is None or not value.strip():
        return True
    normalized = value.strip().lower()
    return (
        any(marker in normalized for marker in PLACEHOLDER_MARKERS)
        or normalized.endswith("...")
        or normalized in {"eyj...", "sk-...", "whsec_...", "phc_..."}
    )


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        env_prefix="ORCHESTRATOR_",
        populate_by_name=True,
    )

    # Server
    port: int = 8000
    debug: bool = False
    environment: str = "development"
    allowed_origins: list[str] = ["http://localhost:3000"]

    # Supabase
    supabase_url: str = Field(
        default="http://localhost:54321",
        validation_alias=AliasChoices("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"),
    )
    supabase_service_key: str = Field(
        default="dev-service-role-key",
        validation_alias=AliasChoices("SUPABASE_SERVICE_KEY", "SUPABASE_SERVICE_ROLE_KEY"),
    )

    # AI Providers
    anthropic_api_key: str | None = Field(default=None, validation_alias="ANTHROPIC_API_KEY")
    openai_api_key: str | None = Field(default=None, validation_alias="OPENAI_API_KEY")
    google_ai_api_key: str | None = Field(default=None, validation_alias="GOOGLE_AI_API_KEY")
    groq_api_key: str | None = Field(default=None, validation_alias="GROQ_API_KEY")

    # Redis
    upstash_redis_url: str | None = Field(default=None, validation_alias="UPSTASH_REDIS_REST_URL")
    upstash_redis_token: str | None = Field(
        default=None,
        validation_alias="UPSTASH_REDIS_REST_TOKEN",
    )

    # Internal auth (shared secret between web app and orchestrator)
    internal_api_secret: str = Field(
        default="dev-internal-secret",
        validation_alias=AliasChoices("INTERNAL_API_SECRET", "ORCHESTRATOR_SECRET"),
    )

    @model_validator(mode="after")
    def validate_production_secrets(self) -> Self:
        if self.environment.lower() not in {"production", "prod"}:
            return self

        required = {
            "SUPABASE_URL": self.supabase_url,
            "SUPABASE_SERVICE_ROLE_KEY": self.supabase_service_key,
            "ANTHROPIC_API_KEY": self.anthropic_api_key,
            "OPENAI_API_KEY": self.openai_api_key,
            "GROQ_API_KEY": self.groq_api_key,
            "ORCHESTRATOR_SECRET": self.internal_api_secret,
        }
        missing = [name for name, value in required.items() if is_placeholder(value)]
        if missing:
            raise ValueError(
                "Production orchestrator env contains missing or placeholder values: "
                + ", ".join(missing)
            )
        return self


settings = Settings()  # type: ignore[call-arg]
