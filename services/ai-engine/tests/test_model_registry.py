import pytest

from app.core.errors import ModelError
from app.ml.device import detect_device
from app.ml.inference.service import InferenceRequest, InferenceService
from app.ml.models.deterministic import DeterministicTestModel, ReferenceClassifierModel
from app.ml.models.base import ModelLifecycle, ModelState
from app.ml.registry.registry import ModelRegistry


@pytest.mark.asyncio
async def test_model_lifecycle_and_inference() -> None:
    registry = ModelRegistry()
    model = DeterministicTestModel()
    registry.register(model)

    assert model.metadata.state == ModelState.UNLOADED
    await registry.load(model.metadata.name)
    assert model.metadata.state == ModelState.READY

    result = InferenceService(registry).predict(
        InferenceRequest(
            request_id="request-1", model_name=model.metadata.name, input_data=[1, 2, 3]
        )
    )
    assert result.output == {"sum": 6, "count": 3}
    assert result.request_id == "request-1"

    await registry.unload(model.metadata.name)
    assert model.metadata.state == ModelState.UNLOADED


@pytest.mark.asyncio
async def test_registry_rejects_duplicate_and_unready_models() -> None:
    registry = ModelRegistry()
    model = DeterministicTestModel()
    registry.register(model)

    with pytest.raises(ModelError):
        registry.register(model)
    with pytest.raises(ModelError):
        registry.predict(model.metadata.name, [1])


def test_cpu_device_is_always_available() -> None:
    device = detect_device("cpu", enable_gpu=False)
    assert device.actual == "cpu"
    assert device.gpu_available is False


def test_registered_model_lifecycle_can_be_disabled_but_not_removed() -> None:
    registry = ModelRegistry()
    model = ReferenceClassifierModel()
    registry.register(model)
    registry.set_lifecycle(model.metadata.model_id, ModelLifecycle.DISABLED)
    assert model.metadata.lifecycle == ModelLifecycle.DISABLED
    with pytest.raises(ModelError) as disabled:
        registry.predict(model.metadata.model_id, {"features": [0.8]})
    assert disabled.value.code == "MODEL_DISABLED"
    with pytest.raises(ModelError):
        registry.remove(model.metadata.model_id)
