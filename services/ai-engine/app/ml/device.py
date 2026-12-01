from dataclasses import dataclass
import importlib


@dataclass(frozen=True)
class DeviceInfo:
    requested: str
    actual: str
    gpu_available: bool
    reason: str | None = None


def detect_device(requested: str = "cpu", enable_gpu: bool = False) -> DeviceInfo:
    normalized = requested.lower()
    if normalized not in {"cpu", "cuda", "auto"}:
        raise ValueError("MODEL_DEVICE must be one of: cpu, cuda, auto")

    if normalized == "cpu" or not enable_gpu:
        return DeviceInfo(normalized, "cpu", False, "CPU selected")

    try:
        torch = importlib.import_module("torch")
        gpu_available = bool(torch.cuda.is_available())
    except (ImportError, AttributeError):
        gpu_available = False

    if gpu_available:
        return DeviceInfo(normalized, "cuda", True)
    if normalized == "cuda":
        return DeviceInfo(
            normalized, "cpu", False, "CUDA requested but unavailable; CPU fallback"
        )
    return DeviceInfo(normalized, "cpu", False, "CUDA unavailable")
