# Node.js Backend Foundation

The API backend is an Express + TypeScript service. `src/app.ts` creates and configures the application without listening; `src/server.ts` owns infrastructure startup, the HTTP listener, and shutdown.

```mermaid
flowchart TD
    Client --> RequestID
    RequestID --> Security
    Security --> BodyParser
    BodyParser --> Logging
    Logging --> Router
    Router --> Controller
    Controller --> Service
    Service --> Sequelize
    Service --> Redis
    Sequelize --> PostgreSQL
    ErrorHandler --> Client
```

## Startup and shutdown

Startup loads validated environment configuration, initializes Sequelize, attempts Redis according to its required/optional setting, and then starts the HTTP server. Database migrations are never run automatically during startup.

`SIGTERM` and `SIGINT` stop accepting new connections, wait for the HTTP server to close up to the configured timeout, close Redis, close Sequelize, and log completion. The old `src/app/server.ts` path remains a compatibility re-export; it no longer starts a listener when imported.

## Middleware order

1. Request ID and response correlation header.
2. Security headers and configurable CORS.
3. JSON and URL-encoded body limits.
4. Structured request timing logs.
5. Route registry.
6. Consistent 404 handling.
7. Central error translation and response serialization.

Logs contain timestamp, level, service, environment, request ID, method, path, status, and duration. Passwords, tokens, authorization headers, and database URLs are not logged.

## Configuration

`services/api/src/config/env.ts` builds on the shared configuration package. It supports `HOST`, `PORT`, body limits, CORS origin, Redis enablement/requirement, and shutdown timeout. Test mode continues to select `DB_TEST_NAME` or the isolated `aios_test` default.

## Boundaries

- `routes`: HTTP route registration and response handling.
- `services`: health and Redis infrastructure services.
- `database`: Sequelize, models, migrations, and database health.
- `middleware`: request context, logging, security, validation, 404, and errors.
- `errors`: stable application error codes and database error translation.
- `validation`: reusable request validation entry points.

Authentication, authorization, AI orchestration, providers, RAG, agents, and tools are intentionally outside this foundation.
