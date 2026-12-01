# Python AI Engine Foundation

The Python service is the AI/ML execution boundary behind the Node.js API. Node.js remains the owner of application HTTP APIs, authentication, users, projects, conversations, messages, tasks, Sequelize, and PostgreSQL. Python does not add SQLAlchemy or duplicate application tables.

```mermaid
flowchart TD
    Client --> Node[Node.js API]
    Node -->|internal HTTP with X-Request-ID| AI[Python AI Engine]
    AI --> FastAPI[FastAPI Router]
    FastAPI --> Health[Health Service]
    FastAPI --> FutureAI[Future AI Services]
    FutureAI --> Registry[Model Registry]
    Registry --> Runtime[Model Runtime]
```

## Current foundation

- FastAPI application creation is separate from Uvicorn startup.
- Configuration uses Pydantic Settings and safe defaults.
- `X-Request-ID` is accepted when valid, generated otherwise, and returned in responses/log context.
- Structured JSON logs include service, environment, level, timestamp, and request metadata.
- `/health`, `/health/live`, `/health/ready`, and `/api/v1` are registered.
- Model lifecycle states are explicit: unloaded, loading, ready, failed, and unloading.
- The registry and inference service are framework-neutral and do not load arbitrary filesystem models.
- CPU is the supported baseline; optional CUDA detection reports actual fallback behavior.

## Security and operations

The Python service is intended to remain internal behind Node.js. Browser CORS is empty by default and configurable for development. Request payloads are bounded by `AI_MAX_REQUEST_SIZE`. Secrets and private prompts are not logged. Model downloads are never triggered by startup.

Future CPU/GPU inference must run outside the FastAPI event loop when it becomes expensive. This prompt establishes the boundary but does not add a worker system.
