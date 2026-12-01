# AI Engine Internal HTTP Contract

This is an internal service-to-service API. Angular must call Node.js only; Python is reached by the Node AI engine client and is not a browser endpoint.

```mermaid
sequenceDiagram
    participant UI as Angular
    participant API as Node.js API
    participant AI as Python AI Engine
    participant Model as Deterministic Test Model

    UI->>API: POST /api/v1/ai/test-inference
    API->>AI: POST /api/v1/inference + bearer token
    AI->>Model: test.inference
    Model-->>AI: sum/count
    AI-->>API: typed response
    API-->>UI: normalized response
```

## Endpoint

`POST /api/v1/inference`

Required internal header:

```text
Authorization: Bearer <AI_ENGINE_INTERNAL_TOKEN>
X-Request-ID: <correlation-id>
```

Python authentication is controlled by `AI_ENGINE_AUTH_ENABLED`. Production defaults to enabled; local development may explicitly set it to `false`.

## Request

```json
{
  "requestId": "e2e-node-python-1",
  "userId": null,
  "projectId": null,
  "conversationId": null,
  "operation": "test.inference",
  "input": { "numbers": [1, 2, 3] },
  "metadata": {}
}
```

Only `test.inference` is supported. `numbers` must be a finite array with 1 to 1000 values. Context values are correlation context, not authorization.

## Success response

```json
{
  "success": true,
  "data": {
    "operation": "test.inference",
    "output": { "sum": 6, "count": 3 },
    "model": { "name": "deterministic-test", "version": "1.0.0" },
    "latencyMs": 1.2,
    "device": "cpu"
  },
  "requestId": "e2e-node-python-1"
}
```

## Errors

Python returns safe errors. Node maps them to stable application codes:

| Python condition | Node code | HTTP |
| --- | --- | --- |
| Invalid request | `AI_VALIDATION_ERROR` | 422 |
| Missing/invalid internal token | `AI_ENGINE_AUTH_ERROR` | 502 at Node boundary |
| Unknown operation | `AI_OPERATION_NOT_FOUND` | 404 |
| Timeout | `AI_ENGINE_TIMEOUT` | 504 |
| Rate limiting | `AI_ENGINE_RATE_LIMITED` | 429 |
| Network/5xx failure | `AI_ENGINE_UNAVAILABLE` | 503 |

Python stack traces, internal URLs, tokens, and model filesystem paths never cross the Node boundary.

## Timeouts and retries

Node supports `AI_ENGINE_CONNECT_TIMEOUT` and `AI_ENGINE_TIMEOUT`. The client performs at most one retry for transient POST failures because `test.inference` is deterministic and safe. Validation, authentication, unknown-operation, timeout, and rate-limit failures are not retried. Future non-idempotent operations must opt into their own explicit retry policy.

## Compatibility

The endpoint is versioned under `/api/v1`. Additive response fields are compatible; existing fields and error codes must not be repurposed. Breaking changes require a new version.
