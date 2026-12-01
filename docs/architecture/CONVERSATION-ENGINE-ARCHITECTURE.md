# Conversation Engine Architecture

## Workflow

```mermaid
flowchart TD
    A[Angular Client] --> B[Conversation API]
    B --> C[Conversation Service]
    C --> D[Ownership and Validation]
    C --> E[Conversation Repository]
    E --> F[(PostgreSQL / Sequelize)]
    C --> G[Persist User Message]
    G --> F
    C --> H[Bounded Persisted History]
    H --> E
    C --> I[Prompt Manager]
    I --> J[assistant.default]
    H --> K[Normalized LLM Request]
    J --> K
    K --> L[LLM Service]
    L --> M[Intelligent Routing]
    M --> N[Provider Router]
    N --> O[OpenAI]
    N --> P[Anthropic]
    N --> Q[Test Provider]
    N -->|Eligible failure| R[Existing bounded fallback]
    O --> S[Normalized LLM response]
    P --> S
    Q --> S
    R --> S
    S --> C
    C --> T[Persist Assistant Message]
    T --> F
    C --> B
    B --> A
```

`ConversationService` coordinates lifecycle and orchestration. `ConversationRepository` owns Sequelize queries. `PromptManager` renders trusted backend prompt assets. `LLMService` routes and invokes providers; the provider router remains the only fallback owner. No LLM call occurs inside a database transaction.

## Lifecycle and Persistence

Conversations use the existing `active` and `archived` statuses and existing UUID models. Creation validates user existence and, when supplied, project ownership; it never invokes an LLM. Reads and mutations scope conversations by owner and return opaque not-found results for other users. Archive is idempotent; history remains readable, but archived conversations reject new generation.

A generation persists its user message in a short transaction that also updates conversation activity, commits, then invokes the LLM. A second short transaction persists an assistant message only after a valid normalized LLM response. Provider/prompt failure leaves the user message in place and creates no assistant message. Message content is never included in lifecycle logs.

The migration adds JSONB conversation metadata, nullable message `request_id`, a user/status/activity listing index, and a partial unique `(conversation_id, request_id, role)` index. Existing FKs, UUID strategy, and message history index are preserved. There is no hard-delete endpoint.

## Authorization Boundary

The API has a provider-neutral `AuthenticationService` boundary and middleware that populates the existing request context. The configured default rejects identities. For explicit development/test use, `DEV_AUTH_ENABLED=true` enables `X-Development-User-ID` UUID identity; it is disabled by default and always rejected in production. The legacy `X-User-ID` header is never trusted. No production identity provider exists yet, so production conversation routes return 401 until one is injected. Project ownership is checked against `Project.ownerId` on create and conversation access.

Conversation requests reject client-supplied user IDs, roles, prompts, model/provider selection, and other unknown fields. Assistant and system messages can only originate from the backend workflow/prompt assets.

## History, Ordering, and Context

Conversation pages use bounded keyset pagination in stable `updatedAt DESC, createdAt DESC, id DESC` order. Message pages query newest-first with `createdAt DESC, id DESC`, then return each page oldest-to-newest. Context consists only of the configured `assistant.default` prompt plus the most recent persisted user/assistant messages from the same conversation. Selection obeys configured message-count and approximate character limits; no tokenizer, summarizer, memory, or retrieval is used. Character limits are not exact provider token counts.

## Idempotency and Concurrency

`X-Request-ID` is the generation idempotency key. The same conversation/request ID and same content returns the existing result when an assistant message exists; a different content hash returns conflict. User content hashes are internal message metadata and removed from DTOs. The database partial unique index prevents duplicate user or assistant rows for the same request ID/role.

A keyed in-process queue serializes generation and archive operations for one conversation in a single Node process. The database uniqueness constraint bounds duplicate persistence across processes, but it does not provide a distributed generation lock: multiple API processes can still make duplicate LLM calls under a concurrent retry. No Redis lock is claimed or introduced.

PROMPT-031 reuses server-owned message metadata for clarification questions and
answer links. No migration or mutable pending-state table is added. Short message
write transactions now lock the owner-scoped conversation row, validate active
status, and assign monotonically increasing creation timestamps. Clarification
writes additionally compare the expected latest message and, for answers, expiry.
Provider calls remain outside transactions. See
[Clarification Lifecycle](./CLARIFICATION-LIFECYCLE.md) for the complete contract.

## Configuration and Observability

Limits are configured through `CONVERSATION_DEFAULT_PAGE_SIZE`, `CONVERSATION_MAX_PAGE_SIZE`, `CONVERSATION_MAX_MESSAGE_CHARACTERS`, `CONVERSATION_MAX_ASSISTANT_CHARACTERS`, `CONVERSATION_MAX_HISTORY_MESSAGES`, `CONVERSATION_MAX_CONTEXT_CHARACTERS`, and `CONVERSATION_MAX_METADATA_BYTES`.

Lifecycle logs contain request, user, conversation/message IDs, status, safe provider/model/prompt identifiers, and latency only. They never include message bodies, runtime prompt values, prompt bodies, raw provider responses, or credentials. Provider availability does not affect process liveness; generation failures are returned as normalized conversation errors.

## Deliberate Exclusions

No RAG, embeddings, memory, summarization, automatic titles, agent/tool execution, streaming, WebSockets, prompt optimization, persistence/UI for prompt management, or hard deletion is included.
