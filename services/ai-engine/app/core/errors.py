from collections.abc import Mapping
from typing import Any


class AIEngineError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 500,
        details: Mapping[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = dict(details or {})


class ConfigurationError(AIEngineError):
    def __init__(self, message: str = "AI service configuration is invalid") -> None:
        super().__init__("CONFIGURATION_ERROR", message, 500)


class ModelError(AIEngineError):
    def __init__(
        self,
        message: str = "Model operation failed",
        code: str = "MODEL_ERROR",
        status_code: int = 500,
    ) -> None:
        super().__init__(code, message, status_code)


class InferenceError(AIEngineError):
    def __init__(self, message: str = "Inference failed") -> None:
        super().__init__("INFERENCE_ERROR", message, 500)


class ServiceNotReadyError(AIEngineError):
    def __init__(self, message: str = "AI service is not ready") -> None:
        super().__init__("SERVICE_NOT_READY", message, 503)
