from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    service_host: str = Field("0.0.0.0", alias="AI_SERVICE_HOST")
    service_port: int = Field(8000, alias="AI_SERVICE_PORT", ge=1, le=65535)
    environment: str = Field("development", alias="ENVIRONMENT")
    log_level: str = Field("INFO", alias="LOG_LEVEL")
    node_api_url: str = Field("http://localhost:3000", alias="NODE_API_URL")
    ai_request_timeout: float = Field(30.0, alias="AI_REQUEST_TIMEOUT", gt=0)
    model_load_timeout: float = Field(60.0, alias="MODEL_LOAD_TIMEOUT", gt=0)
    ai_max_request_size: int = Field(1_048_576, alias="AI_MAX_REQUEST_SIZE", gt=0)
    model_max_input_bytes: int = Field(65_536, alias="MODEL_MAX_INPUT_BYTES", gt=0)
    model_max_output_bytes: int = Field(65_536, alias="MODEL_MAX_OUTPUT_BYTES", gt=0)
    model_default_timeout_ms: int = Field(5_000, alias="MODEL_DEFAULT_TIMEOUT_MS", gt=0)
    model_cache_dir: Path = Field(Path("./models"), alias="MODEL_CACHE_DIR")
    model_device: str = Field("cpu", alias="MODEL_DEVICE")
    enable_gpu: bool = Field(False, alias="ENABLE_GPU")
    cors_origins: str = Field("", alias="AI_CORS_ORIGINS")
    internal_token: str = Field("", alias="AI_ENGINE_INTERNAL_TOKEN")
    auth_enabled: bool = Field(True, alias="AI_ENGINE_AUTH_ENABLED")

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            origin.strip() for origin in self.cors_origins.split(",") if origin.strip()
        ]

    @property
    def resolved_device(self) -> str:
        if self.model_device.lower() == "cuda" and not self.enable_gpu:
            return "cpu"
        return self.model_device.lower()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings.model_validate({})
