from fastapi import APIRouter

from .health import router as health_router
from .inference import router as inference_router
from .model_inference import router as model_router

router = APIRouter()
router.include_router(health_router, prefix="/health", tags=["health"])
router.include_router(inference_router, prefix="/api/v1", tags=["inference"])
router.include_router(model_router, tags=["internal-models"])
