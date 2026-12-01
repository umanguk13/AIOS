from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any


class ModelState(StrEnum):
    UNLOADED = "unloaded"
    LOADING = "loading"
    READY = "ready"
    FAILED = "failed"
    UNLOADING = "unloading"


class ModelLifecycle(StrEnum):
    REGISTERED = "REGISTERED"
    ENABLED = "ENABLED"
    DISABLED = "DISABLED"


@dataclass(frozen=True)
class ModelMetadata:
    name: str
    version: str
    model_type: str
    framework: str
    device: str = "cpu"
    state: ModelState = ModelState.UNLOADED
    extra: dict[str, Any] = field(default_factory=dict)
    task_type: str = "CUSTOM"
    capabilities: tuple[str, ...] = ("predict",)
    deterministic: bool = False
    lifecycle: ModelLifecycle = ModelLifecycle.ENABLED
    max_input_bytes: int = 65536
    max_output_bytes: int = 65536
    timeout_ms: int = 5000

    @property
    def model_id(self) -> str:
        return self.name


class BaseModel(ABC):
    metadata: ModelMetadata

    @abstractmethod
    def load(self) -> None:
        raise NotImplementedError

    @abstractmethod
    def predict(self, input_data: Any) -> Any:
        raise NotImplementedError

    def validate_input(self, input_data: Any) -> None:
        return None

    def validate_output(self, output: Any) -> None:
        return None

    @abstractmethod
    def unload(self) -> None:
        raise NotImplementedError
