"""Central configuration; loading it never makes network requests."""
import os
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field, SecretStr

ROOT = Path(__file__).resolve().parent


class Settings(BaseModel):
    model_config = ConfigDict(frozen=True)
    deepseek_api_key: SecretStr = Field(default_factory=lambda: SecretStr(""))
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-flash"
    request_timeout_seconds: float = Field(default=60.0, gt=0, le=180)
    max_retries: int = Field(default=2, ge=0, le=2)
    max_output_tokens: int = Field(default=8192, gt=0)
    thinking_mode: Literal["enabled", "disabled"] = "disabled"
    budget_revision_limit: int = Field(default=2, ge=0, le=2)
    db_path: Path = ROOT / "data" / "clubflow.sqlite3"
    knowledge_max_file_bytes: int = Field(default=10 * 1024 * 1024, gt=0, le=20 * 1024 * 1024)
    knowledge_max_pages: int = Field(default=150, gt=0, le=300)
    knowledge_max_characters: int = Field(default=500000, gt=0)
    knowledge_max_chunks: int = Field(default=1200, gt=0)
    knowledge_max_documents: int = Field(default=20, gt=0)
    knowledge_total_chunks: int = Field(default=5000, gt=0)
    knowledge_context_characters: int = Field(default=2400, ge=700, le=6000)

    @property
    def api_configured(self) -> bool:
        return bool(self.deepseek_api_key.get_secret_value().strip())


def load_settings(env_file: Path | None = ROOT / ".env") -> Settings:
    if env_file is not None:
        load_dotenv(env_file, override=False)
    path = Path(os.getenv("CLUBFLOW_DB_PATH", "data/clubflow.sqlite3"))
    return Settings(
        deepseek_api_key=SecretStr(os.getenv("DEEPSEEK_API_KEY", "")),
        deepseek_base_url=os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com"),
        deepseek_model=os.getenv("DEEPSEEK_MODEL", "deepseek-flash"),
        db_path=path if path.is_absolute() else ROOT / path,
    )
