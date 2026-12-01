import re
import time
import uuid
import hmac
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware
from starlette.types import ASGIApp, Receive, Scope, Send

from app.api.router import router
from app.core.config import Settings, get_settings
from app.core.errors import AIEngineError
from app.core.lifecycle import lifespan
from app.core.logging import configure_logging, get_logger
from app.core.request_context import (
    AIRequestContext,
    reset_request_context,
    set_request_context,
)
from app.ml.registry.registry import ModelRegistry
from app.ml.models.deterministic import DeterministicTestModel, ReferenceClassifierModel

_REQUEST_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


class RequestSizeLimitMiddleware:
    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            headers = {key.lower(): value for key, value in scope.get("headers", [])}
            supplied_request_id = headers.get(b"x-request-id", b"").decode(
                "ascii", errors="ignore"
            )
            request_id = (
                supplied_request_id
                if _REQUEST_ID_PATTERN.fullmatch(supplied_request_id)
                else "unknown"
            )
            content_length = headers.get(b"content-length")
            if content_length is not None and int(content_length) > self.max_bytes:
                is_internal_model = scope.get("path", "").startswith(
                    "/internal/v1/models"
                )
                response = JSONResponse(
                    status_code=413,
                    content={
                        "success": False,
                        "error": {
                            "code": "MODEL_INPUT_TOO_LARGE"
                            if is_internal_model
                            else "VALIDATION_ERROR",
                            "message": "Request body is too large",
                            "details": {},
                        },
                        "requestId": request_id,
                    },
                )
                response.headers["X-Request-ID"] = request_id
                await response(scope, receive, send)
                return
        await self.app(scope, receive, send)


def create_app(settings: Settings | None = None) -> FastAPI:
    runtime_settings = settings or get_settings()
    configure_logging(runtime_settings)
    logger = get_logger(__name__)

    @asynccontextmanager
    async def application_lifespan(application: FastAPI):
        async with lifespan(application):
            logger.info(
                "AI engine started", extra={"device": runtime_settings.resolved_device}
            )
            yield
            logger.info("AI engine stopped")

    application = FastAPI(
        title="AI Engine", version="0.1.0", lifespan=application_lifespan
    )
    application.state.settings = runtime_settings
    application.state.model_registry = ModelRegistry()
    application.state.model_registry.register(DeterministicTestModel())
    application.state.model_registry.register(ReferenceClassifierModel())
    application.add_middleware(
        RequestSizeLimitMiddleware, max_bytes=runtime_settings.ai_max_request_size
    )
    if runtime_settings.cors_origin_list:
        application.add_middleware(
            CORSMiddleware,
            allow_origins=runtime_settings.cors_origin_list,
            allow_methods=["GET", "POST"],
            allow_headers=[
                "Content-Type",
                "X-Request-ID",
                "X-Execution-ID",
                "Authorization",
            ],
        )

    @application.middleware("http")
    async def request_context_middleware(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        supplied = request.headers.get("X-Request-ID")
        supplied_execution_id = request.headers.get("X-Execution-ID", "")
        execution_id = (
            supplied_execution_id
            if supplied_execution_id
            and _REQUEST_ID_PATTERN.fullmatch(supplied_execution_id)
            else None
        )
        request_id = (
            supplied
            if supplied and _REQUEST_ID_PATTERN.fullmatch(supplied)
            else str(uuid.uuid4())
        )
        request.state.request_id = request_id
        token = set_request_context(
            AIRequestContext(request_id=request_id, execution_id=execution_id)
        )
        started = time.perf_counter()
        try:
            if request.url.path.startswith("/internal/v1/models") or (
                request.url.path == "/api/v1/inference"
                and runtime_settings.auth_enabled
            ):
                authorization = request.headers.get("Authorization", "")
                expected = f"Bearer {runtime_settings.internal_token}"
                if not runtime_settings.internal_token or not hmac.compare_digest(
                    authorization, expected
                ):
                    auth_response = JSONResponse(
                        status_code=401,
                        content={
                            "success": False,
                            "error": {
                                "code": "AUTHENTICATION_ERROR",
                                "message": "Internal service authentication failed",
                                "details": {},
                            },
                            "requestId": request_id,
                        },
                    )
                    auth_response.headers["X-Request-ID"] = request_id
                    return auth_response
            response: Response = await call_next(request)
            response.headers["X-Request-ID"] = request_id
            logger.info(
                "HTTP request completed",
                extra={
                    "method": request.method,
                    "path": request.url.path,
                    "status_code": response.status_code,
                    "duration_ms": round((time.perf_counter() - started) * 1000, 2),
                },
            )
            return response
        finally:
            reset_request_context(token)

    @application.exception_handler(AIEngineError)
    async def ai_error_handler(request: Request, error: AIEngineError) -> JSONResponse:
        return JSONResponse(
            status_code=error.status_code,
            content={
                "success": False,
                "error": {
                    "code": error.code,
                    "message": error.message,
                    "details": error.details,
                },
                "requestId": request.state.request_id,
            },
        )

    @application.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request, error: RequestValidationError
    ) -> JSONResponse:
        is_internal_model = request.url.path.startswith("/internal/v1/models")
        return JSONResponse(
            status_code=422,
            content={
                "success": False,
                "error": {
                    "code": "MODEL_INPUT_INVALID"
                    if is_internal_model
                    else "VALIDATION_ERROR",
                    "message": "Request validation failed",
                    "details": {} if is_internal_model else {"errors": error.errors()},
                },
                "requestId": request.state.request_id,
            },
        )

    @application.exception_handler(404)
    async def not_found_handler(request: Request, _error: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=404,
            content={
                "success": False,
                "error": {
                    "code": "NOT_FOUND",
                    "message": "Route not found",
                    "details": {},
                },
                "requestId": request.state.request_id,
            },
        )

    @application.exception_handler(Exception)
    async def internal_error_handler(
        request: Request, error: Exception
    ) -> JSONResponse:
        logger.exception(
            "Unhandled AI engine error", extra={"error_type": type(error).__name__}
        )
        return JSONResponse(
            status_code=500,
            content={
                "success": False,
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "Internal server error",
                    "details": {},
                },
                "requestId": request.state.request_id,
            },
        )

    application.include_router(router)
    return application


app = create_app()
