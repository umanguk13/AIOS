# Data Flow

```mermaid
sequenceDiagram
    participant U as User
    participant UI as Angular
    participant API as Node API
    participant ORCH as AI Orchestrator
    participant AI as Python AI Engine
    participant DB as PostgreSQL
    participant CACHE as Redis

    U->>UI: Request
    UI->>API: HTTP request
    API->>ORCH: Request + correlation id
    ORCH->>DB: load context and memory
    ORCH->>CACHE: fetch transient state
    ORCH->>AI: normalized AI request
    AI-->>ORCH: model response
    ORCH->>DB: persist conversation and memory candidates
    ORCH-->>API: normalized result
    API-->>UI: response
```

## Flow characteristics

- Requests are correlated by request ID.
- The frontend never calls model providers directly.
- Memory and retrieval are normalized before generation.
- Response validation occurs before final delivery.
