from pathlib import Path

from app.core.config import Settings


def test_settings_have_safe_defaults() -> None:
    settings = Settings()

    assert settings.service_host == "0.0.0.0"
    assert settings.service_port == 8000
    assert settings.resolved_device == "cpu"
    assert settings.ai_max_request_size > 0


def test_settings_accept_explicit_runtime_values(tmp_path: Path) -> None:
    settings = Settings(
        AI_SERVICE_PORT=9000,
        MODEL_CACHE_DIR=tmp_path,
        ENABLE_GPU=False,
        MODEL_DEVICE="cuda",
    )

    assert settings.service_port == 9000
    assert settings.model_cache_dir == tmp_path
    assert settings.resolved_device == "cpu"
