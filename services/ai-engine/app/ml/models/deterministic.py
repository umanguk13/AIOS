from typing import Any

from app.core.errors import ModelError
from .base import BaseModel, ModelLifecycle, ModelMetadata, ModelState


class DeterministicTestModel(BaseModel):
    def __init__(
        self, name: str = "deterministic-test", version: str = "1.0.0"
    ) -> None:
        self.metadata = ModelMetadata(
            name=name,
            version=version,
            model_type="test",
            framework="python",
            task_type="REGRESSION",
            deterministic=True,
            max_input_bytes=32768,
            max_output_bytes=32768,
            timeout_ms=1000,
        )
        self._loaded = False

    def load(self) -> None:
        self._loaded = True
        self.metadata = ModelMetadata(
            **{**self.metadata.__dict__, "state": ModelState.READY}
        )

    def predict(self, input_data: Any) -> Any:
        if not self._loaded:
            raise RuntimeError("Model is not loaded")
        if not isinstance(input_data, list) or not all(
            isinstance(item, (int, float)) for item in input_data
        ):
            raise ValueError("Deterministic test model expects a list of numbers")
        return {"sum": sum(input_data), "count": len(input_data)}

    def unload(self) -> None:
        self._loaded = False
        self.metadata = ModelMetadata(
            **{**self.metadata.__dict__, "state": ModelState.UNLOADED}
        )


class ReferenceClassifierModel(BaseModel):
    def __init__(self) -> None:
        self.metadata = ModelMetadata(
            name="test.classifier.v1",
            version="1",
            model_type="CLASSIFIER",
            task_type="CLASSIFICATION",
            framework="python",
            capabilities=("predict",),
            deterministic=True,
            lifecycle=ModelLifecycle.ENABLED,
            max_input_bytes=8192,
            max_output_bytes=1024,
            timeout_ms=1000,
            extra={
                "registeredNeuralModel": True,
                "displayName": "Deterministic reference classifier",
                "inputSchema": {
                    "type": "object",
                    "required": ["features"],
                    "features": {
                        "type": "array",
                        "items": "number",
                        "minItems": 1,
                        "maxItems": 128,
                    },
                },
                "outputSchema": {"type": "object", "required": ["label", "score"]},
            },
        )
        self._loaded = True

    def load(self) -> None:
        self._loaded = True
        self.metadata = ModelMetadata(
            **{**self.metadata.__dict__, "state": ModelState.READY}
        )

    def predict(self, input_data: Any) -> Any:
        if not self._loaded:
            raise RuntimeError("Model is not loaded")
        self.validate_input(input_data)
        features = input_data["features"]
        score = max(features)
        return {"label": "class_1" if score >= 0.5 else "class_0", "score": score}

    def validate_input(self, input_data: Any) -> None:
        if not isinstance(input_data, dict) or set(input_data) != {"features"}:
            raise ModelError(
                "Input does not match the registered model schema",
                "MODEL_INPUT_INVALID",
                422,
            )
        features = input_data["features"]
        if not isinstance(features, list) or not features or len(features) > 128:
            raise ModelError(
                "Input does not match the registered model schema",
                "MODEL_INPUT_INVALID",
                422,
            )
        if not all(
            isinstance(value, (int, float))
            and not isinstance(value, bool)
            and value == value
            and abs(value) != float("inf")
            for value in features
        ):
            raise ModelError(
                "Input does not match the registered model schema",
                "MODEL_INPUT_INVALID",
                422,
            )

    def validate_output(self, output: Any) -> None:
        if (
            not isinstance(output, dict)
            or set(output) != {"label", "score"}
            or output.get("label") not in {"class_0", "class_1"}
            or not isinstance(output.get("score"), (int, float))
            or isinstance(output.get("score"), bool)
            or output["score"] != output["score"]
            or abs(output["score"]) == float("inf")
        ):
            raise ModelError(
                "Model output does not match the registered response schema",
                "MODEL_OUTPUT_INVALID",
                500,
            )

    def unload(self) -> None:
        self._loaded = False
        self.metadata = ModelMetadata(
            **{**self.metadata.__dict__, "state": ModelState.UNLOADED}
        )
