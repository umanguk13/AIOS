from dataclasses import dataclass

from app.core.config import Settings
from app.ml.registry.registry import ModelRegistry


@dataclass(frozen=True)
class Readiness:
    ready: bool
    model_count: int


class HealthService:
    def __init__(self, settings: Settings, registry: ModelRegistry) -> None:
        self.settings = settings
        self.registry = registry

    def check_readiness(self) -> Readiness:
        self.settings.model_cache_dir.mkdir(parents=True, exist_ok=True)
        return Readiness(ready=True, model_count=len(self.registry.list()))
