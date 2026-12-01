from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def test_deterministic_inference_round_trip() -> None:
    app = create_app(Settings(AI_ENGINE_AUTH_ENABLED=False))
    response = TestClient(app).post(
        "/api/v1/inference",
        headers={"X-Request-ID": "python-inference-1"},
        json={
            "requestId": "python-inference-1",
            "userId": None,
            "projectId": None,
            "conversationId": None,
            "operation": "test.inference",
            "input": {"numbers": [1, 2, 3]},
            "metadata": {},
        },
    )

    assert response.status_code == 200
    assert response.json()["data"]["output"] == {"sum": 6, "count": 3}
    assert response.json()["requestId"] == "python-inference-1"
    assert response.headers["X-Request-ID"] == "python-inference-1"


def test_unknown_operation_is_rejected() -> None:
    app = create_app(Settings(AI_ENGINE_AUTH_ENABLED=False))
    response = TestClient(app).post(
        "/api/v1/inference",
        json={
            "requestId": "python-inference-2",
            "operation": "unknown",
            "input": {"numbers": [1]},
        },
    )

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "OPERATION_NOT_FOUND"


def test_internal_authentication_is_required_when_enabled() -> None:
    app = create_app(
        Settings(AI_ENGINE_AUTH_ENABLED=True, AI_ENGINE_INTERNAL_TOKEN="secret-token")
    )
    response = TestClient(app).post(
        "/api/v1/inference",
        json={
            "requestId": "python-inference-3",
            "operation": "test.inference",
            "input": {"numbers": [1]},
        },
    )

    assert response.status_code == 401
    assert "secret-token" not in response.text
