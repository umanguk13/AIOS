from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_health_and_request_id() -> None:
    response = client.get("/health/live", headers={"X-Request-ID": "python-test-1"})

    assert response.status_code == 200
    assert response.json()["success"] is True
    assert response.json()["data"]["status"] == "ok"
    assert response.json()["requestId"] == "python-test-1"
    assert response.headers["X-Request-ID"] == "python-test-1"


def test_unknown_route_has_safe_error() -> None:
    response = client.get("/api/v1/unknown")

    assert response.status_code == 404
    assert response.json()["success"] is False
    assert response.json()["error"]["code"] == "NOT_FOUND"
    assert "requestId" in response.json()


def test_readiness_reports_service_ready_without_external_dependencies() -> None:
    response = client.get("/health/ready")

    assert response.status_code == 200
    assert response.json()["data"]["status"] == "ready"
