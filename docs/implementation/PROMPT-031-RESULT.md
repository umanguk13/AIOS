# PROMPT-031 - Clarification Handling and Conversation UX

## Final status

**PASS**

Clarification questions are persisted and presented in the existing conversation
flow. Users can submit a revised request through the same composer and authenticated
orchestration endpoint, with owned, bounded, current clarification context.
Missing, expired, inconsistent, unlinked, or consumed state fails explicitly.
Clarification is not action authorization and does not execute tools or computer
actions. No migration, new database privilege, retrieval, or agent runtime was added.

**PROMPT-027R remains explicitly parked. PROMPT-032 was not started.**

## Current-state findings

- [PROMPT-030](./PROMPT-030-RESULT.md) reports PASS and supplies the versioned
  understanding result, advisory intent/risk/capability fields, questions, validated
  provider output, deterministic fallback, and authenticated orchestration integration.
- The existing Angular conversations page was a static placeholder, not a working
  chat composer. Typed conversation/orchestration API services already existed.
  The page now uses those services; no parallel chat system was created.
- `ConversationService` already owned conversation/project ownership checks,
  prompt/history construction, generation, per-conversation process queues,
  idempotent user/assistant pairs, and sanitized errors.
- Existing message metadata and the unique conversation/request-key/role index
  can safely represent immutable question turns and answer links without a migration.
- Cancellation/deadlines already flowed through orchestration and the provider
  layer. A pre-aborted caller now also terminates before new clarification writes.
- Repository tests use deterministic mocks; optional live PostgreSQL tests are
  explicitly gated. Angular's configured tests use Vitest without a DOM environment.

## Lifecycle and API behavior

The existing `POST /api/v1/ai/orchestrate` accepts optional `clarificationId`
alongside `conversationId` and `content`. The new answer has its own existing
`Idempotency-Key` header. Identity still comes exclusively from trusted middleware.
Unknown fields, client identity, model selection, and routing controls remain rejected.

| Case | Implemented behavior |
|---|---|
| Clear request | Existing bounded chat generation and persistence. |
| One or multiple questions | Persist a question assistant message, without chat generation or optional memory loading. |
| Unavailable context | Ask for the missing referent and a complete revised request; do not retrieve or invent material. |
| Unknown intent | Ask the user to clarify the intended task. |
| Understanding provider error/timeout/invalid output | Preserve explicit warning codes and persist safe restatement questions. A required but empty question list is invalid provider output. Orchestration deadlines/cancellation still terminate normally. |
| Sensitive action | Clarify the target/action and explicitly state that the answer is not authorization. No action execution or approval mechanism is added. |

Question turns use `LOADING_CONTEXT -> AWAITING_CLARIFICATION -> COMPLETED`.
The response retains the PROMPT-030 shape; typed question metadata is on the
persisted assistant message. `COMPLETED` means the conversational response was
persisted, not that the user's intended action was executed.

Continuation:

1. Load the owned current conversation and validate the referenced question pair.
2. Require exact question-to-user linkage and current, unexpired context.
3. Recheck inside the conversation-service queue and short write transaction.
4. Persist the answer as untrusted user content with `clarificationReplyTo`.
5. Analyze the complete revised request; supply linked authorized context to the
   optional understanding provider as untrusted reference data.
6. Either ask further questions or generate a conversational response with the
   original requests/questions and answer preserved in a required user-role message.

Questions expire after 30 minutes. At most five linked clarification turns are
reconstructed, within character and normal prompt/token limits. Missing, malformed,
cyclic, expired, consumed, oversized, or mismatched state asks the user to start
again and restate the complete request. Required context is never silently dropped.

An input cannot omit its clarification reference and silently become ordinary
generation while a question/unfinished answer is pending. Service and transaction
guards enforce this, including on the legacy conversation-message endpoint.
The supported abandonment path is a new conversation.

Same-key, same-content, same-reference retries recover the existing message pair.
Changed content or reference conflicts. A completed answer can replay after the
question expires; incomplete answers still require valid pending context.
Provider failure during chat continuation retains the existing user-message-first
behavior and permits same-key recovery without a duplicate answer.

## Frontend changes

- Activated the existing conversations page using existing API services.
- Added conversation listing/selection, fresh-thread creation, bounded history
  loading, older-message pagination, and a single normal/clarification composer.
- Added distinct ordered question cards, association hints, secret warnings,
  and explicit non-authorization/no-action notices.
- Used Angular text interpolation, not HTML rendering, for untrusted content.
- Preserved editable drafts before sending, loading/error feedback, duplicate-send
  protection, captured same-key retry, and explicit request cancellation.
- Added a clear "New conversation / start fresh" control.
- Added component-local responsive layout using the existing styles/buttons.
- Preserved authentication and interceptor behavior; no user identity or
  development-auth header is invented by the UI.

## Persistence decisions and justification

No migration was necessary or implemented.

- Assistant message metadata stores only versioned question state:
  `id`, `questions`, and `expiresAt`, with the existing `inReplyToMessageId`.
- Answer user metadata stores `clarificationReplyTo` alongside the existing
  internal content hash.
- Original requests, questions, and answers already exist as messages.
  No duplicate conversation snapshot, mutable pending flag, separate
  task-understanding copy, new table, or persistence framework was introduced.
- Pending/consumed state is derived from message order and immutable links.
- Existing JSONB message metadata is reused. **No JSONB vector storage** was added.
- Short message transactions lock the owner-scoped conversation row, check active
  status, and compare the expected latest message. Answer acceptance also checks
  expiry. This prevents two distinct submissions from consuming one question.
- Creation timestamps increase monotonically under that row lock so adjacent
  writes in the same millisecond cannot invert turn ordering through UUID sorting.
- Provider calls remain outside database transactions. Existing uniqueness and
  concurrent-winner recovery remain in place.

The shared package now contains a runtime metadata validator. API dev/build/test
lifecycle scripts build that package before use; no dependency was installed.

## Security and ownership

- Every continuation read is restricted to an ownership-checked current
  conversation; linked context cannot be fetched across users or conversations.
- Existing project ownership checks remain in the conversation service.
  Database message writes additionally check the conversation owner and active status.
- Provider questions are validated, including rejection of secret-seeking wording.
  Fixed instructions and UI/backend notices forbid requesting or supplying secrets.
- Clarification answers and reconstructed context remain user-role data.
  A required trusted system instruction explicitly forbids treating them as
  system instructions, authorization, approval, or performed actions.
- Understanding stays advisory. Its suggestions are not passed as trusted routing
  hints and cannot select or execute neural, embedding, tool, or computer capabilities.
- Sensitive operations still require a separate authorized approval boundary.
  This endpoint has no such operation executor; an answer cannot grant permission.
- No raw prompt, answer, private provider output, or secret was added to logs.
- Cancellation and deadline handling remain best-effort for already-running
  database operations, with abort checks around transactional writes.

## Files changed

### Shared and API

- `packages/shared-types/src/clarification.ts`
- `packages/shared-types/src/index.ts`
- `services/api/package.json`
- `services/api/src/routes/orchestrator.routes.ts`
- `services/api/src/routes/orchestrator.routes.test.ts`
- `services/api/src/services/conversations/conversation.types.ts`
- `services/api/src/services/conversations/conversation.service.ts`
- `services/api/src/services/conversations/conversation.service.test.ts`
- `services/api/src/services/conversations/conversation.repository.ts`
- `services/api/src/services/conversations/conversation.repository.test.ts`
- `services/api/src/services/orchestrator/orchestration.contract.ts`
- `services/api/src/services/orchestrator/orchestrator.service.ts`
- `services/api/src/services/orchestrator/task-understanding.service.ts`
- `services/api/src/services/orchestrator/task-understanding.service.test.ts`

### Angular

- `apps/web/src/app/core/models/orchestrator.models.ts`
- `apps/web/src/app/features/conversations/conversations.page.ts`
- `apps/web/src/app/features/conversations/conversations.page.spec.ts`

### Documentation

- `docs/architecture/CLARIFICATION-LIFECYCLE.md`
- `docs/architecture/TASK-UNDERSTANDING.md`
- `docs/architecture/ORCHESTRATOR.md`
- `docs/architecture/CONVERSATION-ENGINE-ARCHITECTURE.md`
- `docs/implementation/PROMPT-031-RESULT.md`

## Tests run and exact results

All final checks below passed. Repeated runs are listed separately, not summed
as distinct test coverage.

| Check | Exact final result |
|---|---|
| `npm --workspace @aios/shared-types run build` | PASS; also exercised by the API prebuild hook. |
| `npm run typecheck` | PASS; shared types, config, and API. Repeated after the final unlinked-state guards. |
| `npx tsc -p apps\web\tsconfig.spec.json --noEmit` | PASS; Angular test-source TypeScript check. |
| `npm --workspace @aios/api run build` | PASS; shared runtime prebuild and API TypeScript emission. |
| Full API suite, serial Node/tsx runner from `services\api` | **191 tests: 187 passed, 0 failed, 4 skipped**, final duration 31,226.2436 ms. |
| Focused conversation service/repository/routes, orchestration service/contract/routes, and task-understanding tests after final unlinked-state guards | **64 passed, 0 failed, 0 skipped**. |
| `npm run web:test` | **8 passed, 0 failed**, across 2 files. |
| `npm run web:build` | PASS; final production artifacts left on disk. Initial bundle 305.82 kB; conversation lazy chunk 40.90 kB. |
| `npm run lint` | PASS; configured Angular development build. No separate API lint script is configured. |
| `node --test tests\*.test.js` | **1 passed, 0 failed, 0 skipped**. |
| Browser: desktop mocked-API clarification flow | PASS; two distinct questions, escaped HTML-like question text, correct conversation/reference, 503 error preserving draft, same-key retry, successful answer append, cleared pending state/draft, no horizontal overflow. |
| Browser: mobile 390 x 844 viewport | PASS; two question items, editable composer, enabled send after entry, no horizontal overflow. Final layout rechecked after the two-column style adjustment. |

Full-suite invocation, from the API workspace after building shared types:

```powershell
$files = Get-ChildItem src -Recurse -Filter *.test.ts |
  Select-Object -ExpandProperty FullName
node --import tsx --test --test-concurrency=1 @files
```

Fixtures cover clear requests, one/multiple questions, linked continuation and
successive rounds, unavailable/unknown context, empty answers, missing/expired/
inconsistent/unlinked/consumed context, ownership, repeated submissions,
idempotency conflicts, understanding errors/invalid output, chat-provider retry,
pre-aborted cancellation, sensitive requests, secret-seeking questions, and
injection-like clarification input.

Repository fixtures verify owner-scoped row locking, stale/expired/unlinked
write rejection, and monotonic message timestamps without a live database.
Angular tests cover template compilation, state restoration, revision/submission,
duplicate prevention, error/retry/cancellation, expiry, restart, and successful
answer handling. Actual browser rendering/interactions were additionally checked
with deterministic in-page XHR fixtures, not live API/provider calls.

### Earlier validation attempts and resolutions

- Initial Angular compilation exposed strict index-signature property access;
  the shared validator and component were corrected.
- The first direct API test attempt used stale shared-package runtime output.
  Shared types were built and API lifecycle hooks now build them automatically.
- Initial integrated fixtures omitted LLM orchestration stage callbacks, and one
  assertion expected a conversation error instead of its established normalized
  orchestration code. Fixtures/assertions were corrected.
- Type checking caught the Sequelize lock enum and incomplete mock response
  fields; both were corrected without unsafe casts.
- An early full run from the repository root had two prompt-directory failures.
  The existing prompt loader expects the API workspace working directory; complete
  reruns there passed.
- Browser route-callback mocks stalled in the browser tool; deterministic in-page
  XHR fixtures were used successfully instead. No application bypass or real
  authentication credential was introduced.
- One complete successful run was unusually slow in the shared environment.
  The final complete suite passed in approximately 31 seconds.

## Skipped tests and environment limitations

The following existing tests remained explicitly skipped because
`RUN_DB_INTEGRATION=true` was not enabled:

1. Database integration runtime reachability.
2. PostgreSQL conversation API persistence/authorization/archive/rollback.
3. PostgreSQL knowledge ingestion/processing ownership and verified chunks.
4. PostgreSQL memory ownership/scope/lifecycle/expiration/constraints.

No live PostgreSQL lock/concurrency test was performed. The new transaction
behavior is covered by deterministic repository fixtures; a deployed multi-process
PostgreSQL race test remains an optional follow-up. No database privilege was
requested or changed, and no superuser or pgvector dependency was used.

Live external-provider calls and an authenticated browser-to-real-database session
were not run; deterministic provider/API fixtures were used. Production identity
integration remains the repository's existing default-deny/injected-provider
boundary, not a new login implementation.

Python tests were not run because no Python files changed. PROMPT-027R
prerequisites were not probed, changed, or resolved.

## Known limitations and unresolved issues

- No semantic retrieval, RAG, cross-conversation memory lookup, or unavailable
  file/document resolution is implemented.
- Deterministic understanding remains lightweight, confidence remains unavailable,
  and users should answer with a complete revised request. This is not general
  multi-turn slot filling.
- Thirty-minute expiry, five linked rounds, and existing character/token budgets
  intentionally fail closed and require a fresh request when exceeded.
- Question state survives message reload. Unsaved drafts and retry keys are
  component-local; after reloading an interrupted answer without recoverable
  context/key, start fresh rather than guessing.
- Same-key retries preserve persisted message-pair identity. Advisory understanding
  and execution telemetry are recomputed per orchestration attempt, as in the
  existing contract, rather than duplicated in durable state.
- Distinct answers cannot consume the same current question transactionally.
  Same-key retries across multiple API processes may still duplicate provider
  calls before the existing uniqueness constraint resolves; exactly-once provider
  execution is not claimed.
- Database cancellation remains best-effort. Cancellation after commit can leave
  a valid saved turn; retrying the same captured submission recovers it.
- Production authentication still requires the existing identity-provider
  integration. This change neither invents user identity nor weakens default deny.
- No new blocker remains within PROMPT-031. Optional live database/provider
  validation and existing authentication/PROMPT-027R limitations remain as stated.

## Acceptance and recommended next prompt

All eight acceptance criteria are met: visible questions, same-flow continuation,
ownership/context integrity, fail-closed invalid state, independent sensitive-action
authorization boundaries, passing relevant deterministic tests/regressions,
updated documentation/report, and PROMPT-027R explicitly parked.

A separately authorized next prompt could verify deployment identity integration,
authenticated browser-to-API continuation, and concurrent clarification consumption
against a least-privilege PostgreSQL test database. Do not add action execution or
resolve PROMPT-027R implicitly. **Stop here; do not start PROMPT-032 automatically.**
