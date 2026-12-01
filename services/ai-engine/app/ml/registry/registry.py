import asyncio
import re
from typing import Any

from app.core.errors import ModelError
from app.ml.models.base import BaseModel, ModelLifecycle, ModelMetadata, ModelState


class ModelRegistry:
    def __init__(self) -> None:
        self._models: dict[str, BaseModel] = {}
        self._lock = asyncio.Lock()

    def register(self, model: BaseModel) -> ModelMetadata:
        name = model.metadata.name
        if not re.fullmatch(r"[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*", name):
            raise ModelError("Model ID is invalid", "MODEL_INPUT_INVALID", 400)
        if not model.metadata.version or len(model.metadata.version) > 32:
            raise ModelError("Model version is invalid", "MODEL_INPUT_INVALID", 400)
        if name in self._models:
            raise ModelError(f"Model '{name}' is already registered")
        self._models[name] = model
        return model.metadata

    def get(self, name: str) -> BaseModel:
        try:
            return self._models[name]
        except KeyError as exc:
            raise ModelError("Model is not registered", "MODEL_NOT_FOUND", 404) from exc

    def get_enabled(self, model_id: str) -> BaseModel:
        model = self.get(model_id)
        if model.metadata.lifecycle != ModelLifecycle.ENABLED:
            raise ModelError("Model is disabled", "MODEL_DISABLED", 409)
        return model

    def list(self) -> list[ModelMetadata]:
        return [model.metadata for model in self._models.values()]

    def set_lifecycle(self, model_id: str, lifecycle: ModelLifecycle) -> ModelMetadata:
        model = self.get(model_id)
        if not model.metadata.extra.get("registeredNeuralModel"):
            raise ModelError(
                "Model lifecycle is application-managed", "MODEL_DISABLED", 409
            )
        model.metadata = ModelMetadata(
            **{**model.metadata.__dict__, "lifecycle": lifecycle}
        )
        return model.metadata

    def remove(self, name: str) -> None:
        model = self.get(name)
        if model.metadata.extra.get("registeredNeuralModel"):
            raise ModelError(
                "Registered model definitions cannot be removed at runtime",
                "MODEL_DISABLED",
                409,
            )
        if model.metadata.state == ModelState.READY:
            model.unload()
        del self._models[name]

    async def load(self, name: str) -> ModelMetadata:
        async with self._lock:
            model = self.get(name)
            if model.metadata.state == ModelState.READY:
                return model.metadata
            try:
                model.metadata = ModelMetadata(
                    **{**model.metadata.__dict__, "state": ModelState.LOADING}
                )
                await asyncio.to_thread(model.load)
                return model.metadata
            except Exception as exc:
                model.metadata = ModelMetadata(
                    **{**model.metadata.__dict__, "state": ModelState.FAILED}
                )
                raise ModelError(
                    "Registered model failed to load",
                    "MODEL_EXECUTION_ERROR",
                    500,
                ) from exc

    async def unload(self, name: str) -> ModelMetadata:
        async with self._lock:
            model = self.get(name)
            if model.metadata.state != ModelState.READY:
                return model.metadata
            model.metadata = ModelMetadata(
                **{**model.metadata.__dict__, "state": ModelState.UNLOADING}
            )
            await asyncio.to_thread(model.unload)
            return model.metadata

    async def unload_all(self) -> None:
        for name in list(self._models):
            try:
                await self.unload(name)
            except ModelError:
                continue

    def predict(self, name: str, input_data: Any) -> Any:
        model = self.get_enabled(name)
        if model.metadata.state != ModelState.READY:
            raise ModelError("Model is not ready", "MODEL_DISABLED", 409)
        try:
            return model.predict(input_data)
        except ModelError:
            raise
        except Exception as exc:
            raise ModelError(
                "Model execution failed", "MODEL_EXECUTION_ERROR", 500
            ) from exc
