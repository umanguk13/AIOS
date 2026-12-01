# Conversation API

All responses use the existing `{ success, data, requestId }` envelope. Conversation IDs are UUIDs. Conversation identity comes from the injected `AuthenticationService` and is copied into request context; it never comes from a request body or query parameter. The repository has no production identity provider yet, so the configured default rejects unauthenticated requests with 401.

Development/test may explicitly set `DEV_AUTH_ENABLED=true` and send `X-Development-User-ID` with a UUID. The adapter is disabled by default and always rejects in production. The legacy `X-User-ID` header is not an identity source. This development adapter is not production authentication.

## Endpoints

The [Assistant gateway OpenAPI contract](assistant-gateway.openapi.yaml) describes the separate
`GET /api/v1/ai/assistant-options` and `POST /api/v1/ai/orchestrate` routes. The gateway can stream
actual orchestration stages, not tokens: all three adapters implement only `generate()` and return a
completed response. Explicit reply selection is restricted to the configured local deterministic
adapter, not remote credentials or spend. Disconnect requests cancellation through the existing
abort signal. A user message or racing completed reply may already be committed; reload history and
retry with the original idempotency key and unchanged body rather than creating another turn.

- `POST /api/v1/conversations` with optional `projectId`, `title`, and `metadata` creates an active conversation without an LLM call.
- `GET /api/v1/conversations?status=&projectId=&q=&limit=&cursor=` returns a bounded owner-scoped keyset page, ordered by updated time, creation time, and ID descending. Optional `q` matches a literal case-insensitive title substring, not a wildcard pattern. Omit it for all titles; supplied values must be nonblank, NUL-free, and at most 300 characters. Repeat the same filters with the next cursor.
- `GET /api/v1/conversations/:conversationId` returns the caller's normalized conversation DTO.
- `PATCH /api/v1/conversations/:conversationId` updates title and/or merges JSON metadata.
- `GET /api/v1/conversations/:conversationId/messages?limit=&cursor=` returns bounded history pages, each oldest-to-newest.
- `PUT /api/v1/conversations/:conversationId/messages/:messageId/feedback` accepts exactly `{ "rating": "helpful" }`, `{ "rating": "unhelpful" }` or `{ "rating": null }` (clear). It returns the updated assistant message DTO. `metadata.feedback` is the selected rating or absent; unrelated metadata is retained. Only active conversations owned by the caller accept feedback. Archived threads return 409; out-of-scope threads and missing or non-assistant messages return 404.
- `POST /api/v1/conversations/:conversationId/messages` accepts exactly `{ "content": "..." }`. It persists the user message, uses `assistant.default`, invokes the normal LLM routing/provider/fallback pipeline, persists the normalized assistant response, and returns conversation, user message, and assistant message DTOs.
- `POST /api/v1/conversations/:conversationId/archive` archives idempotently; request body must be empty.

There is no delete endpoint. Archived conversations remain readable but reject new messages.

See the [OpenAPI contract for title search and feedback](conversations.openapi.yaml).

## Request and Response Rules

Client request bodies cannot provide `userId`, message `role`, prompt ID/version, provider, or model. Unknown fields are rejected. Assistant/system messages are backend-controlled. Project IDs are checked against the authenticated user's ownership.

Message and page DTOs are normalized and do not expose Sequelize state. Assistant metadata may include request ID, provider/model identifiers, safe latency and usage values, prompt ID/version/checksum, and the ID of the user message answered. It never includes raw SDK payloads or headers.

The `X-Request-ID` header is the idempotency key for message generation. Retrying the same key and content returns the previous result after successful generation; changing content with the same key returns `CONVERSATION_IDEMPOTENCY_CONFLICT`. A failed generation leaves the persisted user message and no assistant message; retrying the same request ID may attempt generation again.

## Errors

Conversation errors use the established API error envelope. Codes include `CONVERSATION_NOT_FOUND`, `CONVERSATION_ACCESS_DENIED`, `CONVERSATION_ARCHIVED`, `CONVERSATION_INVALID`, `CONVERSATION_MESSAGE_INVALID`, `CONVERSATION_MESSAGE_TOO_LARGE`, `CONVERSATION_CONTEXT_LIMIT`, `CONVERSATION_GENERATION_FAILED`, `CONVERSATION_GENERATION_IN_PROGRESS`, and `CONVERSATION_IDEMPOTENCY_CONFLICT`. Cross-user reads are reported as not found to avoid resource disclosure.

## Limits

Page size defaults to 20 and is capped at 100. User/assistant character limits, maximum context history messages, approximate context characters, and metadata bytes are configured with `CONVERSATION_MAX_*` settings. Context token estimates are not exact token accounting. Only persisted conversation messages are used; no memory or retrieval is performed.
