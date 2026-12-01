# Node.js to Python Integration

Node.js owns application APIs, authentication/authorization, Sequelize, PostgreSQL, and user-facing response normalization. Python owns future AI/ML execution. The first transport is internal HTTP/JSON.

```mermaid
flowchart LR
    Browser --> Node[Node.js API]
    Node --> Client[AIEngineClient]
    Client -->|Bearer token + X-Request-ID| Python[FastAPI AI Engine]
    Python --> Registry[Model Registry]
    Registry --> TestModel[Deterministic Test Model]
```

## Request lifecycle

1. Node receives a request and establishes `X-Request-ID`.
2. The Node AI route validates the bounded numeric input.
3. `AIEngineClient` sends the typed request to Python with the internal bearer token and context fields.
4. Python validates authentication, request shape, operation name, and input bounds.
5. Python invokes only the registered deterministic test model.
6. Python returns model metadata, output, latency, device, and the same request ID.
7. Node maps the response into the normal API envelope.

## Resilience

Connect and request timeouts are configurable. Network and Python 5xx failures are distinguishable from validation, auth, operation, timeout, and rate-limit failures. Only the deterministic test operation receives one safe transient retry. A future circuit breaker belongs around `AIEngineClient`, not in controllers.

## Health

Python liveness/readiness remain independently usable. Node readiness includes an `aiEngine` dependency status but does not gate the whole Node service on AI availability. Node liveness remains independent of Python.

## Security

The token is environment-provided and never logged, returned to Angular, or committed. `AI_ENGINE_AUTH_ENABLED=false` is an explicit local-development setting only. User/project/conversation values are context and are not trusted for authorization.
