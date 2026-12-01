# Memory Foundation

The memory subsystem stores intentionally retained information independently of conversation messages. It provides deterministic PostgreSQL CRUD and retrieval primitives only; it does not inspect conversations or call an AI provider.

```mermaid
flowchart TD
    A[Authenticated User] --> B[Memory API]
    B --> C[Memory Service]
    C --> D[Ownership Validation]
    C --> E[Memory Repository]
    E --> F[(PostgreSQL via Sequelize)]
    C --> G[Memory Context Interface]
    G -. future replacement or extension .-> H[Semantic or Vector Retrieval]
```

## Data model

Each memory has a UUID, authenticated `userId`, scope, type, normalized key, JSONB value, source, status, confidence, importance, timestamps, and optional description, metadata, expiration, and scope-specific relationship. PostgreSQL check constraints enforce the enum values, confidence and importance ranges, and valid scope/ownership combinations. Composite foreign keys ensure a project or conversation belongs to the same user as the memory.

Active keys are unique within their logical owner and scope. This allows the same key at user, project, and conversation scope while preventing duplicate active records at the same scope. A duplicate create returns a conflict; it never silently overwrites an existing memory.

## Scope and authorization

- `USER` memories belong to the authenticated user and have no project or conversation.
- `PROJECT` memories additionally name a project owned by that user.
- `CONVERSATION` memories additionally name a conversation owned by that user.

The API never accepts a client-provided `userId` as authority. Reads and writes are owner-scoped, and an inaccessible memory, project, or conversation is reported as not found to avoid disclosing another user's resources.

## Lifecycle and retrieval

Memories transition through `ACTIVE`, `INACTIVE`, and `ARCHIVED`. Archive is idempotent and is the normal lifecycle operation; there is no hard-delete endpoint. Archived records cannot be updated or returned as active context.

Retrieval is deterministic and paginated, ordered by importance descending, update time descending, then UUID ascending. Page size is bounded by `MEMORY_MAX_ITEMS`. Expired active memories are excluded from active retrieval; expiry is evaluated at query time and does not delete stored rows.

## API and request correlation

The versioned API is mounted at `/api/v1/memories` and supports create, list, get, update, and archive. It uses the existing response envelope and request-ID middleware. The Angular `MemoryApiService` provides matching typed client methods; no memory management screen or conversation-screen integration is included.

## Security

Request validation rejects unknown fields, invalid UUIDs and enums, invalid scope relationships, oversized values, unsafe JSON keys, and credential-like metadata field names. Memory values, descriptions, and metadata are not written to application logs. Responses use explicit DTO serialization rather than Sequelize model serialization.

## Future semantic-memory boundary

`MemoryContextService.getRelevantMemory` currently performs bounded deterministic retrieval and is not wired into prompt construction. Future retrieval implementations may extend or replace that boundary without changing persistence. This foundation intentionally does not include embeddings, a vector database, semantic search, RAG, automatic or LLM-based extraction, summarization, ML ranking, agent memory, Redis caching, a memory UI, or deletion scheduling.
