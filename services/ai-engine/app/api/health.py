from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.schemas.health import HealthData, HealthResponse
from app.services.health_service import HealthService

router = APIRouter()


def request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "unknown")


@router.get("/", response_model=HealthResponse)
async def health(request: Request) -> HealthResponse:
    return HealthResponse(
        data=HealthData(status="ok"),
        requestId=request_id(request),
    )


@router.get("/live", response_model=HealthResponse)
async def live(request: Request) -> HealthResponse:
    return HealthResponse(
        data=HealthData(status="ok"),
        requestId=request_id(request),
    )


@router.get("/ready", response_model=HealthResponse)
async def ready(request: Request) -> JSONResponse | HealthResponse:
    service = HealthService(
        request.app.state.settings, request.app.state.model_registry
    )
    readiness = service.check_readiness()
    status_code = 200 if readiness.ready else 503
    response = HealthResponse(
        success=readiness.ready,
        data=HealthData(
            status="ready" if readiness.ready else "not_ready",
            model_count=readiness.model_count,
        ),
        requestId=request_id(request),
    )
    if readiness.ready:
        return response
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "error": {
                "code": "SERVICE_NOT_READY",
                "message": "AI service is not ready",
                "details": {},
            },
            "requestId": request_id(request),
        },
    )
