import asyncio
import json
from dataclasses import dataclass, field
from time import perf_counter
from typing import Any

from app.core.errors import ModelError
from app.ml.registry.registry import ModelRegistry


@dataclass(frozen=True)
class InferenceRequest:
    request_id: str
    model_name: str
    input_data: Any
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class InferenceResult:
    request_id: str
    model_name: str
    model_version: str
    output: Any
    latency_ms: float
    device: str
    metadata: dict[str, Any] = field(default_factory=dict)


class InferenceService:
    def __init__(self, registry: ModelRegistry) -> None:
        self.registry = registry

    def describe(self, model_id: str) -> dict[str, Any]:
        model = self.registry.get(model_id)
        metadata = model.metadata
        if not metadata.extra.get("registeredNeuralModel"):
            raise ModelError(
                "Model is not available in the neural execution registry",
                "MODEL_NOT_FOUND",
                404,
            )
        return {
            "modelId": metadata.model_id,
            "version": metadata.version,
            "displayName": metadata.extra.get("displayName", metadata.model_id),
            "modelType": metadata.model_type,
            "taskType": metadata.task_type,
            "framework": metadata.framework,
            "inputSchema": metadata.extra.get("inputSchema", {}),
            "outputSchema": metadata.extra.get("outputSchema", {}),
            "capabilities": list(metadata.capabilities),
            "deterministic": metadata.deterministic,
            "status": metadata.lifecycle.value,
            "maxInputBytes": metadata.max_input_bytes,
            "maxOutputBytes": metadata.max_output_bytes,
            "timeoutMs": metadata.timeout_ms,
        }

    def predict(self, request: InferenceRequest) -> InferenceResult:
        model = self.registry.get(request.model_name)
        started = perf_counter()
        output = self.registry.predict(request.model_name, request.input_data)
        latency_ms = (perf_counter() - started) * 1000
        return InferenceResult(
            request_id=request.request_id,
            model_name=request.model_name,
            model_version=model.metadata.version,
            output=output,
            latency_ms=latency_ms,
            device=model.metadata.device,
            metadata=request.metadata,
        )

    async def execute_registered(
        self,
        model_id: str,
        operation: str,
        input_data: dict[str, Any],
        request_id: str,
        max_input_bytes: int,
        max_output_bytes: int,
        default_timeout_ms: int,
    ) -> tuple[InferenceResult, dict[str, Any]]:
        if operation != "predict":
            raise ModelError("Operation is not supported", "MODEL_INPUT_INVALID", 422)
        model = self.registry.get_enabled(model_id)
        descriptor = self.describe(model_id)
        try:
            input_bytes = json.dumps(
                input_data, separators=(",", ":"), allow_nan=False
            ).encode("utf-8")
        except (TypeError, ValueError) as exc:
            raise ModelError(
                "Model input is not valid finite JSON", "MODEL_INPUT_INVALID", 422
            ) from exc
        if len(input_bytes) > min(max_input_bytes, model.metadata.max_input_bytes):
            raise ModelError(
                "Model input exceeds the configured size limit",
                "MODEL_INPUT_TOO_LARGE",
                413,
            )
        try:
            model.validate_input(input_data)
        except ModelError:
            raise
        except Exception as exc:
            raise ModelError(
                "Input does not match the registered model schema",
                "MODEL_INPUT_INVALID",
                422,
            ) from exc

        queued_at = perf_counter()
        timeout_ms = min(default_timeout_ms, model.metadata.timeout_ms)
        try:
            await asyncio.wait_for(
                self.registry.load(model_id), timeout=timeout_ms / 1000
            )
            started = perf_counter()
            remaining_timeout = timeout_ms / 1000 - (started - queued_at)
            if remaining_timeout <= 0:
                raise TimeoutError
            output = await asyncio.wait_for(
                asyncio.to_thread(self.registry.predict, model_id, input_data),
                timeout=remaining_timeout,
            )
        except TimeoutError as exc:
            raise ModelError(
                "Model execution exceeded its deadline", "MODEL_TIMEOUT", 504
            ) from exc
        except ModelError:
            raise
        except asyncio.CancelledError:
            raise ModelError("Model execution was cancelled", "MODEL_CANCELLED", 499)

        try:
            output_bytes = json.dumps(
                output, separators=(",", ":"), allow_nan=False
            ).encode("utf-8")
        except (TypeError, ValueError) as exc:
            raise ModelError(
                "Model output is not valid JSON", "MODEL_OUTPUT_INVALID", 500
            ) from exc
        try:
            model.validate_output(output)
        except ModelError:
            raise
        except Exception as exc:
            raise ModelError(
                "Model output does not match the registered response schema",
                "MODEL_OUTPUT_INVALID",
                500,
            ) from exc
        if len(output_bytes) > min(
            max_output_bytes, model.metadata.max_output_bytes
        ) or not isinstance(output, dict):
            raise ModelError(
                "Model output does not match the response schema",
                "MODEL_OUTPUT_INVALID",
                500,
            )
        return (
            InferenceResult(
                request_id=request_id,
                model_name=model_id,
                model_version=model.metadata.version,
                output=output,
                latency_ms=(perf_counter() - started) * 1000,
                device=model.metadata.device,
                metadata={
                    "deterministic": model.metadata.deterministic,
                    "queueWaitMs": (started - queued_at) * 1000,
                },
            ),
            descriptor,
        )
