from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.ml.models.base import ModelLifecycle


def _app(**overrides: object):
    return create_app(
        Settings(
            AI_ENGINE_AUTH_ENABLED=False,
            AI_ENGINE_INTERNAL_TOKEN="internal-test-token",
            **overrides,
        )
    )


def _headers() -> dict[str, str]:
    return {
        "Authorization": "Bearer internal-test-token",
        "X-Request-ID": "neural-request-1",
        "X-Execution-ID": "neural-execution-1",
    }


def _payload(**overrides: object) -> dict[str, object]:
    return {
        "modelId": "test.classifier.v1",
        "operation": "predict",
        "input": {"features": [0.2, 0.8]},
        "requestId": "neural-request-1",
        "executionId": "neural-execution-1",
        **overrides,
    }


def test_internal_classifier_inference_and_model_descriptor() -> None:
    client = TestClient(_app())
    catalog = client.get("/internal/v1/models", headers=_headers())
    assert catalog.status_code == 200
    descriptor = next(
        item
        for item in catalog.json()["data"]
        if item["modelId"] == "test.classifier.v1"
    )
    assert descriptor["version"] == "1"
    assert descriptor["status"] == "ENABLED"
    assert descriptor["deterministic"] is True
    assert "inputSchema" in descriptor

    response = client.post(
        "/internal/v1/models/infer", headers=_headers(), json=_payload()
    )
    assert response.status_code == 200
    body = response.json()
    assert body["data"]["result"] == {"label": "class_1", "score": 0.8}
    assert body["data"]["modelVersion"] == "1"
    assert body["data"]["metadata"]["requestId"] == "neural-request-1"
    assert body["data"]["metadata"]["executionId"] == "neural-execution-1"
    assert response.headers["X-Request-ID"] == "neural-request-1"


def test_internal_model_routes_always_require_service_authentication() -> None:
    client = TestClient(_app())
    response = client.get("/internal/v1/models")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "AUTHENTICATION_ERROR"
    assert "internal-test-token" not in response.text
    invalid = client.get(
        "/internal/v1/models",
        headers={"Authorization": "Bearer wrong-token"},
    )
    assert invalid.status_code == 401


def test_invalid_input_unknown_model_and_unregistered_model_are_rejected() -> None:
    client = TestClient(_app())
    invalid = client.post(
        "/internal/v1/models/infer",
        headers=_headers(),
        json=_payload(input={"features": [True]}),
    )
    assert invalid.status_code == 422
    assert invalid.json()["error"]["code"] == "MODEL_INPUT_INVALID"

    unknown = client.post(
        "/internal/v1/models/infer",
        headers=_headers(),
        json=_payload(modelId="test.unregistered.v1"),
    )
    assert unknown.status_code == 404
    assert unknown.json()["error"]["code"] == "MODEL_NOT_FOUND"

    for model_id in (
        "../arbitrary.module",
        "https://example.invalid/model",
        "huggingface:org/model",
        "os.system",
    ):
        arbitrary = client.post(
            "/internal/v1/models/infer",
            headers=_headers(),
            json=_payload(modelId=model_id),
        )
        assert arbitrary.status_code in {404, 422}
        assert arbitrary.json()["error"]["code"] in {
            "MODEL_NOT_FOUND",
            "MODEL_INPUT_INVALID",
        }
        assert model_id not in arbitrary.text

    extra_execution = client.post(
        "/internal/v1/models/infer",
        headers=_headers(),
        json=_payload(pythonCode="raise SystemExit()"),
    )
    assert extra_execution.status_code == 422
    assert extra_execution.json()["error"]["code"] == "MODEL_INPUT_INVALID"
    assert "SystemExit" not in extra_execution.text


def test_execution_ids_must_match_trusted_headers_and_input_is_bounded() -> None:
    client = TestClient(_app(MODEL_MAX_INPUT_BYTES=1))
    mismatch = client.post(
        "/internal/v1/models/infer",
        headers=_headers(),
        json=_payload(executionId="client-selected-execution"),
    )
    assert mismatch.status_code == 422
    assert mismatch.json()["error"]["code"] == "MODEL_INPUT_INVALID"

    oversized = client.post(
        "/internal/v1/models/infer", headers=_headers(), json=_payload()
    )
    assert oversized.status_code == 413
    assert oversized.json()["error"]["code"] == "MODEL_INPUT_TOO_LARGE"


def test_disabled_registered_model_is_not_executable() -> None:
    app = _app()
    app.state.model_registry.set_lifecycle(
        "test.classifier.v1", ModelLifecycle.DISABLED
    )
    response = TestClient(app).post(
        "/internal/v1/models/infer", headers=_headers(), json=_payload()
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "MODEL_DISABLED"
