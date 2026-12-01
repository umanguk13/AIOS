from fastapi import APIRouter, Request

from app.core.errors import AIEngineError, InferenceError
from app.ml.inference.service import InferenceRequest as RuntimeInferenceRequest
from app.ml.inference.service import InferenceService
from app.schemas.inference import (
    InferenceData,
    InferenceRequest,
    InferenceResponse,
    ModelInfo,
)

router = APIRouter()


@router.post("/inference", response_model=InferenceResponse)
async def inference(payload: InferenceRequest, request: Request) -> InferenceResponse:
    if payload.operation != "test.inference":
        raise AIEngineError("OPERATION_NOT_FOUND", "AI operation was not found", 404)

    registry = request.app.state.model_registry
    try:
        await registry.load("deterministic-test")
        result = InferenceService(registry).predict(
            RuntimeInferenceRequest(
                request_id=payload.request_id,
                model_name="deterministic-test",
                input_data=payload.input.numbers,
                metadata=payload.metadata,
            )
        )
    except Exception as error:
        if isinstance(error, AIEngineError):
            raise
        raise InferenceError() from error

    return InferenceResponse(
        data=InferenceData(
            operation=payload.operation,
            output=result.output,
            model=ModelInfo(name=result.model_name, version=result.model_version),
            latencyMs=result.latency_ms,
            device=result.device,
        ),
        requestId=payload.request_id,
    )
