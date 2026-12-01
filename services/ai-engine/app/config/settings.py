from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class AIEngineSettings:
    app_name: str = "ai-engine"
    environment: str = os.getenv("PYTHON_ENV", "development")
    port: int = int(os.getenv("AI_ENGINE_PORT", "8000"))
    model_directory: str = os.getenv("MODEL_DIRECTORY", "./models")
    log_level: str = os.getenv("LOG_LEVEL", "info")
    llm_provider: str = os.getenv("LLM_PROVIDER", "openai")
    embedding_provider: str = os.getenv("EMBEDDING_PROVIDER", "openai")


settings = AIEngineSettings()
