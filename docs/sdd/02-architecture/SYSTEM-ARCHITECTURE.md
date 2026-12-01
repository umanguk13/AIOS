# System Architecture Baseline

**Document ID:** AIOS-ARCH-BASE-001  
**Status:** Current-state baseline with proposed target boundaries

## Current repository shape

```mermaid
flowchart LR
    User --> Web["Angular web app"]
    Web --> API["Express / TypeScript API"]
    API --> PG[("PostgreSQL / Sequelize")]
    API --> Redis["Redis (optional/configured)"]
    API --> LLM["Node LLM gateway"]
    API --> AI["Python FastAPI AI engine"]
    API --> Store["Local knowledge content store"]
    Desktop["Desktop client (future)"] -. planned .-> API
    Retrieval["pgvector retrieval (blocked/future)"] -. planned .-> PG
```

The web/API/Python/database boundaries are supported by repository source. The desktop client is represented only by an empty/future application area; Compose currently defines PostgreSQL and Redis and no S3, cloud deployment, or desktop runtime. LLM adapters and routing are in the Node API; the Python service currently provides a deterministic inference foundation, not the provider-neutral LLM gateway. See [Repository Structure](../../architecture/REPOSITORY-STRUCTURE.md), [Node/Python Integration](../../architecture/NODE-PYTHON-INTEGRATION.md), and [LLM Provider Architecture](../../architecture/LLM-PROVIDER-ARCHITECTURE.md).

## Runtime boundaries

- **Web:** Angular routes/pages call typed API services; no provider credentials or direct AI-provider calls.
- **API:** Express middleware, route registry, conversations, memory, knowledge, orchestration, LLM/provider adapters, Sequelize models/migrations, and authorization composition.
- **AI engine:** Python/FastAPI health and deterministic/test inference/model registry. No PostgreSQL/Redis dependency in its documented foundation.
- **Persistence:** PostgreSQL via Sequelize. Redis is optional/configurable for infrastructure; no generalized workflow queue is evidenced.
- **Knowledge content:** local filesystem adapter behind a storage interface; an S3-compatible production adapter is a target, not present evidence.
- **Agent services:** catalog, authorization, planning, invocation, execution, and sequential multi-agent services exist internally; current source/report evidence says they are not public-route or production-runtime wired.

## Proposed target, not implemented architecture

Personal-first desktop+web and local+cloud hybrid deployment; native PostgreSQL pgvector retrieval; approved production identity and authorization; external integration adapters; workflow scheduling; and desktop/browser automation require separate specifications, decisions, infrastructure, and security review.

## Architectural constraints

Keep PostgreSQL as the system of record with Sequelize migrations, use native pgvector if/when provisioned, and do not emulate similarity with JSONB. Keep provider adapters behind normalized contracts. No agent or model receives unrestricted application-service, filesystem, shell, or account access. See existing [System Architecture](../../architecture/SYSTEM-ARCHITECTURE.md), [Service Boundaries](../../architecture/SERVICE-BOUNDARIES.md), [Database Architecture](../../database/DATABASE-ARCHITECTURE.md), and [Frontend Architecture](../../frontend/FRONTEND-ARCHITECTURE.md).

## Data flow and trust boundary

```mermaid
sequenceDiagram
    actor U as User
    participant W as Angular
    participant A as API
    participant I as Identity/authorization
    participant S as Domain service
    participant D as PostgreSQL
    participant P as Provider/AI service
    U->>W: Request
    W->>A: HTTPS API request + request ID
    A->>I: Resolve trusted identity
    I-->>A: Identity or no identity
    A->>S: Validated request + server context
    S->>D: Owner-scoped persistence
    S->>P: Normalized bounded request (where configured)
    P-->>S: Untrusted output
    S-->>A: Validated DTO or normalized error
    A-->>W: Response envelope
```

The sequence describes current boundaries at a high level, not every request. It does not imply a production identity provider or that the internal agent services are reachable from public API routes.
