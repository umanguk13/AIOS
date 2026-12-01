import asyncio
from typing import Any

from fastapi import APIRouter, Request

from app.core.errors import AIEngineError, ModelError
from app.core.logging import get_logger
from app.ml.inference.service import InferenceService
from app.schemas.inference import (
    NeuralModelCatalogEnvelope,
    NeuralModelDescriptorEnvelope,
    NeuralModelInferenceRequest,
    NeuralModelInferenceResponse,
)

router = APIRouter(prefix="/internal/v1/models")
logger = get_logger(__name__)


def _service(request: Request) -> InferenceService:
    return InferenceService(request.app.state.model_registry)


def _descriptor_data(service: InferenceService, model_id: str) -> dict[str, Any]:
    return service.describe(model_id)


@router.get("", response_model=NeuralModelCatalogEnvelope)
async def list_models(request: Request) -> dict[str, Any]:
    service = _service(request)
    models = [
        service.describe(metadata.model_id)
        for metadata in request.app.state.model_registry.list()
        if metadata.extra.get("registeredNeuralModel")
    ]
    return {"success": True, "data": models, "requestId": request.state.request_id}


@router.get("/{model_id}", response_model=NeuralModelDescriptorEnvelope)
async def get_model(model_id: str, request: Request) -> dict[str, Any]:
    descriptor = _descriptor_data(_service(request), model_id)
    return {"success": True, "data": descriptor, "requestId": request.state.request_id}


@router.post("/infer", response_model=NeuralModelInferenceResponse)
async def infer_model(
    payload: NeuralModelInferenceRequest, request: Request
) -> dict[str, Any]:
    execution_id = request.headers.get("X-Execution-ID")
    if (
        not execution_id
        or execution_id != payload.execution_id
        or payload.request_id != request.state.request_id
    ):
        raise ModelError("Request correlation is invalid", "MODEL_INPUT_INVALID", 422)

    service = _service(request)
    logger.info(
        "model.execution.received",
        extra={
            "request_id": payload.request_id,
            "execution_id": payload.execution_id,
            "model_id": payload.model_id,
        },
    )
    started = asyncio.get_running_loop().time()
    try:
        logger.info(
            "model.execution.validated",
            extra={
                "request_id": payload.request_id,
                "execution_id": payload.execution_id,
                "model_id": payload.model_id,
            },
        )
        logger.info(
            "model.execution.started",
            extra={
                "request_id": payload.request_id,
                "execution_id": payload.execution_id,
                "model_id": payload.model_id,
            },
        )
        result, descriptor = await service.execute_registered(
            model_id=payload.model_id,
            operation=payload.operation,
            input_data=payload.input,
            request_id=payload.request_id,
            max_input_bytes=request.app.state.settings.model_max_input_bytes,
            max_output_bytes=request.app.state.settings.model_max_output_bytes,
            default_timeout_ms=request.app.state.settings.model_default_timeout_ms,
        )
        data = {
            "modelId": result.model_name,
            "modelVersion": result.model_version,
            "result": result.output,
            "metadata": {
                "requestId": payload.request_id,
                "executionId": payload.execution_id,
                "modelId": result.model_name,
                "modelVersion": result.model_version,
                "modelType": descriptor["modelType"],
                "taskType": descriptor["taskType"],
                "latencyMs": result.latency_ms,
                "queueWaitMs": result.metadata["queueWaitMs"],
                "totalLatencyMs": (asyncio.get_running_loop().time() - started) * 1000,
                "deterministic": descriptor["deterministic"],
                "framework": descriptor["framework"],
                "status": "COMPLETED",
            },
        }
        logger.info(
            "model.execution.completed",
            extra={
                "request_id": payload.request_id,
                "execution_id": payload.execution_id,
                "model_id": payload.model_id,
                "model_version": result.model_version,
                "task_type": descriptor["taskType"],
                "latency_ms": round(result.latency_ms, 2),
                "status": "COMPLETED",
            },
        )
        return {"success": True, "data": data, "requestId": payload.request_id}
    except AIEngineError as error:
        event_name = (
            "model.execution.timeout"
            if error.code == "MODEL_TIMEOUT"
            else "model.execution.cancelled"
            if error.code == "MODEL_CANCELLED"
            else "model.execution.failed"
        )
        logger.warning(
            event_name,
            extra={
                "request_id": payload.request_id,
                "execution_id": payload.execution_id,
                "model_id": payload.model_id,
                "error_code": error.code,
                "duration_ms": round(
                    (asyncio.get_running_loop().time() - started) * 1000, 2
                ),
            },
        )
        raise
    except Exception as error:
        logger.error(
            "model.execution.failed",
            extra={
                "request_id": payload.request_id,
                "execution_id": payload.execution_id,
                "model_id": payload.model_id,
                "error_type": type(error).__name__,
            },
        )
        raise ModelError(
            "Model execution failed",
            "MODEL_INTERNAL_ERROR",
            500,
        ) from error
