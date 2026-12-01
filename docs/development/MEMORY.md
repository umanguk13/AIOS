# Memory Foundation

The Memory Foundation stores intentional, durable facts separately from conversation messages. Conversation history records what was said; a memory is information a user or system explicitly chooses to retain. The current implementation is deterministic PostgreSQL/Sequelize CRUD and is not connected to prompt construction.

```mermaid
flowchart TD
    A[Authenticated User] --> B[Memory API]
    B --> C[Memory Service]
    C --> D[Ownership Validation]
    C --> E[Memory Repository]
    E --> F[(PostgreSQL)]
    C --> G[Memory Context Interface]
    G -. Future only .-> H[Semantic or Vector Retrieval]
```

## Data model and scopes

Each UUID memory row has an authenticated `userId`, a `scope`, a controlled `type`, normalized `key`, JSONB `value`, lifecycle `status`, controlled `source`, confidence and importance in `[0, 1]`, optional description/metadata/expiration, and timestamps.

- `USER`: only `userId`; project and conversation IDs are absent.
- `PROJECT`: `userId` and an owned `projectId`.
- `CONVERSATION`: `userId` and an owned `conversationId`.

PostgreSQL checks enforce valid enum values, confidence/importance bounds, and scope/ownership shape. Composite foreign keys enforce that a referenced project or conversation is owned by the same user. These migration-specific composite constraints use fixed PostgreSQL `ALTER TABLE` statements because Sequelize's typed migration reference API describes only a single referenced field. Foreign-key deletes are restricted. Partial unique indexes allow only one `ACTIVE` row for a normalized key within the same user, project, or conversation scope; a duplicate returns a conflict. Archived/inactive records do not block a new active row.

Memory types are `USER_PREFERENCE`, `USER_FACT`, `PROJECT_FACT`, `PROJECT_PREFERENCE`, `TASK_CONTEXT`, and `SYSTEM_CONTEXT`. Sources are `USER_EXPLICIT`, `SYSTEM_CREATED`, `ASSISTANT_SUGGESTED`, and `IMPORTED`. Lifecycle states are `ACTIVE`, `INACTIVE`, and `ARCHIVED`. Archive is idempotent; an archived row cannot be updated.

## API and authorization

All routes use the normal API envelope and request-ID middleware:

- `POST /api/v1/memories`
- `GET /api/v1/memories` (filters: scope, type, status, projectId, conversationId, key; bounded keyset pagination)
- `GET /api/v1/memories/:memoryId`
- `PATCH /api/v1/memories/:memoryId`
- `POST /api/v1/memories/:memoryId/archive`

The API derives `userId` only from trusted authentication context. Unknown fields—including client-supplied user IDs—are rejected. Project/conversation ownership is checked before create and filter operations; cross-user record reads return a non-disclosing 404. Memory values, metadata, and descriptions are returned through explicit DTO serialization and never logged. Metadata is size-limited and rejects credential-like key names.

Active retrieval excludes records with `expiresAt` earlier than the query time without deleting or rewriting expired rows. Ordering is stable: importance descending, update time descending, UUID ascending. Page size defaults to 20; `MEMORY_MAX_ITEMS` bounds pages and context retrieval (default maximum 50, hard cap 200). JSON value, description, and metadata limits are controlled by `MEMORY_MAX_VALUE_SIZE`, `MEMORY_MAX_DESCRIPTION_SIZE`, and `MEMORY_MAX_METADATA_SIZE`.

The provider-neutral `MemoryContextService.getRelevantMemory` is an explicit future integration seam. Conversation handling does not call it or inject its output into prompts in this phase.

## Future boundary

This foundation does **not** include embeddings, vector databases, semantic search, RAG, automatic or LLM memory extraction, memory summarization, ML-based ranking, or agent memory. It does not require Redis, Python, or an external model provider. Those capabilities require separate design and authorization review in a later phase.
