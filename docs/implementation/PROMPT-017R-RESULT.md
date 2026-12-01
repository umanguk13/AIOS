# PROMPT-017R Result

## Status

Partial

## Conversation Architecture

- Conversation service: `ConversationService` coordinates lifecycle, ownership, context selection, prompts, LLM invocation, and persistence semantics.
- Repository: Sequelize-backed `ConversationRepository`; LLM calls are not made from the repository.
- Controllers: HTTP handlers are implemented directly in the repository's established Express route convention; no controllers directory exists.
- Routes: `conversation.routes.ts` is mounted at `/api/v1`.
- Authorization: Service queries are owner-scoped and project ownership is verified. Cross-owner conversations return opaque not-found. Production identity cannot be authenticated in the current repository; see Security and Runtime Limitations.

## Conversation Lifecycle

- Create: Validates an existing user and optional project ownership; no LLM call. Supports title and JSON-safe bounded metadata.
- Retrieve: Owner-scoped normalized DTO.
- List: Bounded keyset pagination with status/project filters and stable updated/created/id descending ordering.
- Archive: Idempotent and owner-scoped; same-process archive requests serialize with generation. Archived history remains readable; new messages are rejected.
- Delete: Not implemented; no hard-delete behavior was specified by existing product support.

## Messages

- User message: Strict non-empty content and character limits; persisted and committed before any prompt/LLM work.
- Assistant message: Persisted only after a valid normalized LLM response; metadata contains safe IDs, provider/model, usage, latency, and prompt identity only.
- History: Owner-checked, cursor-paginated, bounded queries; only persisted messages from the selected conversation are used.
- Ordering: Messages use createdAt plus ID as deterministic secondary ordering. Each returned history page is oldest-to-newest.
- Pagination: Default page size 20, maximum 100. Cursor values are bounded and validated.

## Context Construction

- History selection: `assistant.default` prompt plus most recent persisted user/assistant messages from the same conversation.
- Message limit: Configurable history maximum, further bounded so prompt plus context does not exceed the normalized 100-message request limit.
- Approximate context limit: Configurable character count, not exact provider tokens. The latest submitted user message must fit or generation fails.
- Deterministic behavior: Recent messages are selected in stable repository order without summarization, memory, or retrieval.

## Prompt Integration

- Prompt ID: `assistant.default`; clients cannot choose a prompt.
- Version: PromptManager selects its active version.
- Variables: Bundled assistant prompt currently has no required runtime values; no user object or private account fields are supplied.
- Checksum: Preserved with prompt ID/version on the LLM request and assistant message metadata.

## LLM Integration

- LLMService: Used for normalized generation.
- Routing: Existing intelligent routing receives operation `general.chat` and conversation context metadata.
- Provider router: Existing `LLMProviderRouter` owns provider execution.
- Fallback: No conversation-level fallback; test proves one primary timeout followed by the configured provider-router fallback and persistence of the normalized fallback result.
- Metadata: Request ID, user/project/conversation IDs, prompt identity, provider/model, usage, and latency are preserved where the normalized contracts support them.

## Failure Semantics

- User message after failure: Remains persisted and updates conversation activity.
- Assistant persistence: Occurs only after successful valid generation; failed provider/prompt/response handling does not create an assistant row.
- Error mapping: Conversation failures use normalized `CONVERSATION_*` AppErrors; raw provider exceptions are hidden. Request and conversation IDs are included safely in generation failure details.

## Concurrency

- Strategy: Keyed in-process queue serializes generation and archive operations for each conversation.
- Scope: One Node.js process.
- Distributed protection: Not implemented or claimed. A partial unique database index prevents duplicate persisted user/assistant rows for the same conversation/request ID/role, but does not prevent duplicate provider calls across processes.
- Idempotency: `X-Request-ID` plus SHA-256 of message content. Same key/content returns an existing completed response; same key with different content returns conflict. Failed generation can be retried with the same key. DB uniqueness is present in the migration but could not be applied in this environment.

## Database

- Migrations: Added reversible Sequelize migration for conversation JSONB metadata, message request IDs, owner/status/activity index, and partial unique idempotency index.
- Models: Existing Conversation/Message models extended minimally; no new models or ORM.
- Indexes: Existing message `(conversation_id, created_at, id)` history index retained; new conversation listing/idempotency indexes added.
- Transactions: Short transaction around each individual message insert and conversation activity update. No transaction remains open during LLM execution.
- Runtime verification: Migration contract/unit tests pass; live migration and database CRUD/FK/index checks could not run because PostgreSQL rejected password authentication for configured user `aios`.

## Security

- Ownership: All conversation reads and writes are owner-scoped in service/repository; cross-user access is opaque not-found.
- Project authorization: Project ownership is verified on creation, project-filtered listing, and conversation access.
- Provider credentials: Remain in provider configuration; no credentials are exposed to routes or Angular.
- Logging: Lifecycle logs contain IDs/status/provider/model/latency only; message content and runtime prompt values are not logged.
- Raw provider response: Not exposed or persisted; only normalized fields are stored.

## API

- Endpoints: `POST /api/v1/conversations`, `GET /api/v1/conversations`, `GET /api/v1/conversations/:id`, `PATCH /api/v1/conversations/:id`, `GET /api/v1/conversations/:id/messages`, `POST /api/v1/conversations/:id/messages`, `POST /api/v1/conversations/:id/archive`.
- Validation: Strict body key allowlists reject client `userId`, role, prompt, provider/model, and unknown fields. Pagination and statuses are validated. API response envelope remains `{ success, data, requestId }`.

## Frontend

- API client: Added typed provider-neutral `ConversationApiService` methods for lifecycle, messages, history, and archive.
- Conversation service: Not separately needed; existing API client service pattern is followed.
- UI: No chat UI added; existing placeholder remains unchanged.

## Tests

- Unit: PASS for service lifecycle, ownership, pagination, context, persistence ordering, failure semantics, and in-process concurrency.
- Integration: PASS using the deterministic provider and mocked primary/fallback providers; no live PostgreSQL-backed workflow was verified.
- API: PASS for identity, payload restrictions, list/history/update/archive, and response envelopes.
- Authorization: PASS for user/project ownership and cross-user not-found behavior.
- Failure: PASS; user persists and assistant does not on failed generation.
- Fallback: PASS through the existing provider router; one transient fallback is persisted.
- Prompt: PASS for active `assistant.default` rendering and prompt identity preservation.
- Context: PASS for bounded recent history and deterministic ordering.
- Concurrency: PASS for same-process serialization.
- Idempotency: PASS for same/different payload retries in service tests; cross-process call de-duplication is not claimed.
- Typecheck: PASS, `npm run typecheck`.
- Lint: PASS, `npm run lint` (configured web build gate).
- Build: PASS, `npm run build`.
- Full tests: PASS, 74 API tests passed, 1 optional database integration test skipped, and repository smoke test passed.
- Frontend tests: PASS, Angular unit suite (1 test).

## Files Changed

- `services/api/src/services/conversations/conversation.service.ts`
- `services/api/src/services/conversations/conversation.repository.ts`
- `services/api/src/services/conversations/conversation.factory.ts`
- `services/api/src/services/conversations/conversation.types.ts`
- `services/api/src/services/conversations/conversation.errors.ts`
- Conversation service/repository tests under `services/api/src/services/conversations/`.
- `services/api/src/routes/conversation.routes.ts` and route tests.
- `services/api/src/database/migrations/20260930000001-conversation-engine.ts` and migration contract test.
- `services/api/src/database/models/conversation.model.ts`, `message.model.ts`, and model tests.
- `services/api/src/database/sequelize.ts` and `services/api/src/database/index.ts`.
- `services/api/src/app.ts`, `services/api/src/routes/index.ts`, `services/api/src/config/env.ts`, `services/api/src/errors/app-error.ts`, and request-context middleware/test.
- `apps/web/src/app/core/models/conversation.models.ts`.
- `apps/web/src/app/core/services/conversation-api.service.ts`.
- `.env.example`.

## Documentation

- Added `docs/architecture/CONVERSATION-ENGINE-ARCHITECTURE.md`.
- Added `docs/api/CONVERSATION-API.md`.
- Added this result report.

## Defects Fixed

- Added the missing persistent conversation metadata field and message request ID needed for metadata and idempotency.
- Added stable owner/status/activity and idempotency indexes through a reversible Sequelize migration.
- Centralized legacy user-ID context parsing and restricted it to non-production.
- Added strict handling for optional cursor/project/conversation identifiers and bounded history/API operations.

## Known Issues

- Cross-process generation locking is not implemented; the process-local queue and DB unique persistence constraint do not prevent duplicate LLM calls across API replicas.
- A real authenticated identity provider/middleware does not exist in this repository. Production conversation routes intentionally return 401 until trusted middleware supplies request context.
- DB migration and real PostgreSQL persistence behavior remain unverified in this environment.
- No deletion, UI, streaming, RAG, memory, summarization, or automatic titles were added.

## Runtime Limitations

- PostgreSQL port 5432 accepted a TCP connection, but `npm --workspace @aios/api run db:test` failed with `password authentication failed for user "aios"`; no database migration was applied or runtime CRUD claimed.
- The optional database integration test was skipped by the default test run.
- Docker was unavailable; no container-based runtime verification was performed.
- No live LLM provider call was attempted; provider/fallback behavior uses deterministic and mocked tests.

## Final Assessment

The conversation orchestration, normalized API, Sequelize repository, prompt/LLM integration, safe failure semantics, process-local concurrency strategy, and tests are implemented. The feature is not declared fully production-complete because its migration/runtime database verification is blocked and the repository has no production authentication middleware. Review can proceed, but those runtime/security prerequisites must be resolved before production use.

## Ready for PROMPT-018R

NO
