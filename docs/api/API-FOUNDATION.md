# API Foundation

## Endpoints

Health endpoints are outside versioning:

- `GET /health` returns service metadata.
- `GET /health/live` checks only process liveness and returns HTTP 200.
- `GET /health/ready` checks PostgreSQL and Redis. It returns HTTP 503 when PostgreSQL is unavailable or when required Redis is unavailable.

Future application routes belong under `/api/v1`. No placeholder business endpoints are registered yet.

The internal AI transport is exposed through Node at `POST /api/v1/ai/test-inference`. Angular does not call this route directly yet; it is an internal foundation route that forwards to the Python AI Engine.

## Response format

Successful responses use:

```json
{
  "success": true,
  "data": {},
  "requestId": "..."
}
```

Errors use stable application codes:

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found",
    "details": null
  },
  "requestId": "..."
}
```

## Request IDs

Every request receives an `X-Request-ID` response header and response envelope field. Valid client-supplied IDs are propagated; malformed or oversized values are replaced with a UUID.

## Security foundation

The API sets baseline security headers, supports configurable CORS, and applies a configurable request body limit. Authentication and authorization are reserved for a later prompt. Secrets and authorization headers are not written to structured logs.

## Testing

The app can be imported without opening a network listener. Unit tests use an ephemeral HTTP server and do not require PostgreSQL. Database integration tests are explicitly opt-in through `RUN_DB_INTEGRATION=true` and must run against an isolated real database.
