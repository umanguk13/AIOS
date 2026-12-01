import asyncio
import time
from dataclasses import replace
from typing import Any

import pytest

from app.core.errors import ModelError
from app.ml.inference.service import InferenceService
from app.ml.models.deterministic import ReferenceClassifierModel
from app.ml.registry.registry import ModelRegistry


class SlowReferenceClassifier(ReferenceClassifierModel):
    def predict(self, input_data: Any) -> Any:
        time.sleep(0.05)
        return super().predict(input_data)


@pytest.mark.asyncio
async def test_model_timeout_is_normalized() -> None:
    registry = ModelRegistry()
    model = SlowReferenceClassifier()
    model.metadata = replace(model.metadata, timeout_ms=5)
    registry.register(model)

    with pytest.raises(ModelError) as error:
        await InferenceService(registry).execute_registered(
            model_id="test.classifier.v1",
            operation="predict",
            input_data={"features": [0.2, 0.8]},
            request_id="timeout-request",
            max_input_bytes=8192,
            max_output_bytes=1024,
            default_timeout_ms=5,
        )
    assert error.value.code == "MODEL_TIMEOUT"


@pytest.mark.asyncio
async def test_invalid_non_json_model_output_is_rejected() -> None:
    class InvalidOutputModel(ReferenceClassifierModel):
        def predict(self, input_data: Any) -> Any:
            return {"value": float("nan")}

    registry = ModelRegistry()
    registry.register(InvalidOutputModel())
    with pytest.raises(ModelError) as error:
        await InferenceService(registry).execute_registered(
            model_id="test.classifier.v1",
            operation="predict",
            input_data={"features": [0.2, 0.8]},
            request_id="output-request",
            max_input_bytes=8192,
            max_output_bytes=1024,
            default_timeout_ms=1000,
        )
    assert error.value.code == "MODEL_OUTPUT_INVALID"


@pytest.mark.asyncio
async def test_output_byte_limit_and_model_execution_errors_are_normalized() -> None:
    registry = ModelRegistry()
    registry.register(ReferenceClassifierModel())
    service = InferenceService(registry)
    with pytest.raises(ModelError) as oversized:
        await service.execute_registered(
            model_id="test.classifier.v1",
            operation="predict",
            input_data={"features": [0.2, 0.8]},
            request_id="oversized-output",
            max_input_bytes=8192,
            max_output_bytes=4,
            default_timeout_ms=1000,
        )
    assert oversized.value.code == "MODEL_OUTPUT_INVALID"

    class BrokenModel(ReferenceClassifierModel):
        def predict(self, input_data: Any) -> Any:
            raise RuntimeError("implementation detail")

    broken_registry = ModelRegistry()
    broken_registry.register(BrokenModel())
    with pytest.raises(ModelError) as failed:
        await InferenceService(broken_registry).execute_registered(
            model_id="test.classifier.v1",
            operation="predict",
            input_data={"features": [0.8]},
            request_id="failed-model",
            max_input_bytes=8192,
            max_output_bytes=1024,
            default_timeout_ms=1000,
        )
    assert failed.value.code == "MODEL_EXECUTION_ERROR"


@pytest.mark.asyncio
async def test_task_cancellation_is_reported_without_exposing_exception_details() -> (
    None
):
    registry = ModelRegistry()
    model = SlowReferenceClassifier()
    registry.register(model)
    execution = asyncio.create_task(
        InferenceService(registry).execute_registered(
            model_id="test.classifier.v1",
            operation="predict",
            input_data={"features": [0.8]},
            request_id="cancelled-model",
            max_input_bytes=8192,
            max_output_bytes=1024,
            default_timeout_ms=1000,
        )
    )
    await asyncio.sleep(0.01)
    execution.cancel()
    with pytest.raises(ModelError) as cancelled:
        await execution
    assert cancelled.value.code == "MODEL_CANCELLED"
