# Memory & Context Engine Specification

**Specification ID:** AIOS-SPEC-MEM-001  
**Status:** Proposed; CRUD foundation exists with retrieval limitations

## Scope, actors, requirements

The authenticated owner creates, reviews, corrects, scopes, archives, and ultimately exports/deletes intentional memories. Conversation history is not automatically memory. Out of scope: hidden extraction or silent retention without user-facing policy.

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-MEM-001 | Store memory with canonical owner, scope, source, status, timestamps, and validated value. | Partially implemented |
| AIOS-MEM-002 | Retrieve only active, unexpired memories within the authorized user/project/conversation scope. | Partially implemented |
| AIOS-MEM-003 | Allow the owner to inspect, correct, archive, export, and delete according to an approved lifecycle. | Partial; user-scope review/correction/archive UI now exists; export and deletion remain absent |
| AIOS-MEM-004 | Preserve provenance and enable user review/correction of inferred facts. | Partial |
| AIOS-MEM-005 | Use semantic retrieval only with an approved native vector backend and quality tests. | Blocked/deferred |

Actors: owner; assistant uses memory only through a trusted context service; developer administers storage without implicit content access. Rules: userId is never trusted from body; foreign resources are indistinguishable from missing; expiry excludes retrieval; archive is idempotent; memory use in prompts requires explicit authorized integration. NFR: bounded pagination, payload, retention, and privacy-safe logs.

## Journey and contracts

```mermaid
flowchart LR
    Owner --> Review[Review or correct memory]
    Review --> Scope[Select user/project/conversation scope]
    Scope --> Store[Owner-scoped persistence]
    Store --> Retrieve[Bounded authorized context retrieval]
    Retrieve --> Assistant
```

Existing API: `/api/v1/memories` create/list/get/update/archive. Existing `Memory` and `MemoryEmbedding` models; memory fields include owner, scope, type, key/value, status, source, confidence, importance, metadata, expiry; embeddings record provider/model/dimensions/vector/hash/version. Memory embedding vectors currently use PostgreSQL JSONB arrays for storage only; there is no JSONB similarity query and no claim of pgvector search.

Data ownership: composite ownership constraints link project/conversation memories to the same user. The Angular memory page reviews and edits user-scope memories through the existing API, and creates only explicitly requested `USER_EXPLICIT` memories. Project/conversation memory scopes are not exposed by this page. Existing deterministic retrieval is not wired to prompt construction. Export, deletion, provenance source links, and automatic extraction remain unimplemented.

Security/failures: prevent cross-owner reads/writes; reject credential-like metadata keys; do not log memory values; fail explicitly on validation/storage/provider errors. Observability may record IDs, status, latency, and normalized error only.

**Tests/evidence:** `services/api/src/services/memories/`, `services/api/src/services/embeddings/`, `apps/web/src/app/features/memories/`, memory and embedding tests, `docs/backend/MEMORY-FOUNDATION.md`, and the [Phase 1 result](../../../implementation/AIOS-PHASE-1-RESULT.md).  
**Dependencies:** identity, authorization, PostgreSQL, explicit prompt-context integration.  
**Acceptance:** owner isolation, lifecycle, expiry, correction/archive behavior, export/delete semantics, and zero content leakage are covered by focused tests.  
**Next:** approve deletion/export/retention semantics and decide vector provisioning before semantic retrieval.
