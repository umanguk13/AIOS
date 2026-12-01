from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.ml.registry.registry import ModelRegistry
from app.ml.models.deterministic import DeterministicTestModel, ReferenceClassifierModel


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    registry = ModelRegistry()
    registry.register(DeterministicTestModel())
    registry.register(ReferenceClassifierModel())
    app.state.model_registry = registry
    try:
        yield
    finally:
        await registry.unload_all()
