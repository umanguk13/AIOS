# AI Engine

The Python AI Engine is the independently deployable AI/ML execution boundary. It provides FastAPI lifecycle, health, request correlation, configuration, model lifecycle, device detection, and inference abstractions. It does not yet implement LLM providers, embeddings, RAG, agents, tools, or production neural models.

## Prerequisites

- Python 3.11+
- A virtual environment
- No PostgreSQL or Redis dependency is required by this service foundation.

## Local setup

From `services/ai-engine`:

```bash
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS/Linux
# source .venv/bin/activate
pip install -r requirements-dev.txt
```

Start the service with:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

The application can also be imported in tests with `from app.main import app`; importing it does not start Uvicorn or load models.

## Configuration

Configuration is centralized in `app/core/config.py` and loaded from environment variables or `.env`:

- `AI_SERVICE_HOST`, `AI_SERVICE_PORT`
- `ENVIRONMENT`, `LOG_LEVEL`
- `NODE_API_URL`
- `AI_REQUEST_TIMEOUT`, `MODEL_LOAD_TIMEOUT`, `AI_MAX_REQUEST_SIZE`
- `MODEL_CACHE_DIR`, `MODEL_DEVICE`, `ENABLE_GPU`
- `AI_CORS_ORIGINS`

Provider credentials are intentionally not required. The shared repository `.env.example` contains safe placeholders and no secrets.

## Health endpoints

- `GET /health`
- `GET /health/live`
- `GET /health/ready`

Health responses use the shared success/error envelope and include `requestId` plus the `X-Request-ID` response header. Readiness checks configuration and the model registry; no external provider is required at this foundation stage.

## Model foundation

`BaseModel` defines load, predict, and unload lifecycle operations. `ModelRegistry` manages registration, state transitions, loading, unloading, and safe lookup. `InferenceService` produces versioned `InferenceResult` metadata. CPU is the baseline; CUDA detection is optional and never downloads a model.

`DeterministicTestModel` is test support only. It sums a numeric list and is not a production AI model.

## Node.js boundary

The intended topology is:

```mermaid
flowchart TD
    NodeAPI[Node.js API] --> AI[Python AI Engine]
    AI --> Router[FastAPI Router]
    Router --> Service[AI Service Layer]
    Service --> Registry[Model Registry]
    Registry --> Model[Future Model Runtime]
    Model --> CPU[CPU]
    Model --> GPU[Optional CUDA]
```

Future internal requests should carry `requestId`, optional user/project/conversation context, an operation, input, and metadata. The Python service does not own the Node application database or duplicate its schema.

## Testing and analysis

```bash
pytest
ruff check .
ruff format --check .
mypy app
python -c "from app.main import app; print(app.title)"
```

Tests use no external providers, downloads, GPU, PostgreSQL, or Redis. The deterministic model verifies registration, load, prediction, and unload behavior.

## Docker

Build and run the non-root production image from `services/ai-engine`:

```bash
docker build -t aios-ai-engine .
docker run --rm -p 8000:8000 aios-ai-engine
```

The existing Compose file does not force AI-engine startup; the service remains independently deployable and can be added to orchestration when the Node-to-Python internal contract is activated.
