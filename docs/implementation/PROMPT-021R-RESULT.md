# PROMPT-021R Result

## Status

Completed with documented operational limitations.

## Implementation Summary

PROMPT-021R hardens the existing orchestrator with an explicit execution contract and lifecycle while retaining `ConversationService.sendMessage` as the single path for prompt rendering, LLM invocation, response validation, idempotency, and persistence. `DirectLLMExecutionStrategy` is the only strategy and is non-streaming.

Each run has a server-generated `executionId`, the middleware-provided HTTP `requestId`, and a separately validated idempotency key (defaulting to request ID for compatibility). The authenticated user and owned conversation remain authoritative; request content cannot choose user, project, prompt, provider, model, memory, or execution strategy.

## Execution Contract

- Lifecycle states: `RECEIVED`, `VALIDATING`, `AUTHORIZING`, `LOADING_CONTEXT`, `RESOLVING_PROMPT`, `RESOLVING_MODEL`, `EXECUTING_LLM`, optional `FALLBACK_EXECUTION`, `VALIDATING_RESPONSE`, `PERSISTING`, and terminal `COMPLETED`, `FAILED`, `TIMEOUT`, or `CANCELLED`.
- Invalid stage transitions and transitions from terminal states are rejected.
- Output reservation is subtracted from the global context budget before deterministic recent-history selection. The system prompt and current request are retained. Memory is bounded and included only as a whole when it fits.
- The shared `utf8-byte-upper-bound` estimate is deliberately conservative and is not an exact model tokenizer.
- Routing enforces configured model context/output limits. When a model profile does not specify a limit, response context metadata explicitly returns `null`; global context/output limits remain active.
- Provider usage is normalized where available. No pricing source is configured, so cost is reported as unavailable rather than estimated from invented prices.
- The orchestrator does not retry. OpenAI and Anthropic SDK retries are independently configurable from 0–3. Existing routing permits at most one eligible secondary provider/model for retryable failures.
- Deadline and client disconnect cancellation propagate to supported provider SDK calls. Abort-aware waits bound caller latency and cancellation is checked around persistence.
- The existing database uniqueness constraint remains authoritative for persisted role/idempotency pairs. A cross-process assistant-insert race returns the winner's stored response when possible, but duplicate provider work is still possible before that race resolves.
- Errors are normalized and sanitized. Telemetry records safe identifiers, states, durations, counts, and error codes without prompt, memory, user-message, or assistant-response content.

**PROMPT-021R does not introduce autonomous agent execution.** No tools, RAG, streaming, memory writes, new database tables, ORM, or migrations were added.

## Acceptance Checklist

| Requirement | Result | Evidence / limitation |
|---|---|---|
| Explicit execution and response contracts | PASS | Typed internal execution and public Angular/API response contracts |
| Deterministic lifecycle and terminal-state handling | PASS | State-machine unit tests cover valid, fallback, invalid, and terminal transitions |
| Correlation ID distinct from execution and idempotency IDs | PASS | Route, service, and PostgreSQL coverage |
| Authenticated identity and conversation ownership | PASS | Existing middleware and conversation service remain authoritative; PostgreSQL cross-user denial verified |
| Bounded context, history, memory, and output reservation | PASS | Conversation/orchestrator tests and PostgreSQL request assertions |
| Provider/model-specific context and output limits | PARTIAL | Configured values are enforced and returned; existing model catalog can omit these values, surfaced as `null` |
| Normalized provider usage and cost | PASS | Available usage is normalized; cost explicitly unavailable without pricing data |
| Bounded retries and one eligible fallback | PASS | Existing SDK retries are capped at 3; router fallback remains limited to one eligible secondary |
| Timeout and cancellation propagation | PARTIAL | SDK signal/deadline propagation and persistence checks are in place; memory/Sequelize operations are not truly cancellable |
| Idempotency and concurrent persistence behavior | PASS WITH LIMITATION | PostgreSQL verifies stable-key retries and duplicate-row prevention; cross-process provider execution is not exactly once |
| Sanitized errors and content-free telemetry | PASS | Normalized errors and structured logs omit message/memory content |
| Typed Angular request/response contract | PASS | Angular build and test pass; optional idempotency header supported |
| No autonomous agents, tools, RAG, or new persistence infrastructure | PASS | Direct conversation strategy only; no schema migration |

## Documentation

- Updated [architecture contract](../architecture/ORCHESTRATOR.md) with lifecycle, budgets, limits, fallback, retries, cancellation, concurrency, usage/cost, and configuration.
- Updated [AI orchestrator guide](../ai/ORCHESTRATOR.md) with request flow and operational boundaries.

## Tests and Validation

| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS; configured Angular development build |
| `npm test` | PASS; API 114 passed, 3 skipped; root smoke test 1 passed |
| `npm run web:test` | PASS; 1 test passed |
| `npm run web:build` | PASS |
| `npm --workspace @aios/api run test` | PASS; 114 passed, 3 skipped |
| `DOTENV_CONFIG_PATH='D:\Project\AIOS\.env' npm --workspace @aios/api run test:integration` | PASS; 5 PostgreSQL integration tests passed against `aios_test` |

Provider live tests were NOT RUN; no live provider credentials were used. The Angular suite currently contains only its existing component test; route and contract coverage is provided by API tests and PostgreSQL integration.

## Operational Limitations

1. Populate accurate per-model context-window and output-token limits in the existing routing catalog; until then model-specific limits are explicitly unavailable.
2. Add pricing data before reporting estimated or actual cost.
3. Memory retrieval and database calls cannot be forcibly interrupted once in progress; cancellation bounds caller wait and provider calls but is best-effort for persistence dependencies.
4. Existing per-conversation locking is process-local. Database uniqueness prevents duplicate stored messages, but concurrent API processes can still perform duplicate provider generation.
5. The estimator is not a provider tokenizer, and its byte-based upper bound may be conservative.

## Readiness

The implementation is ready for continued integration work with the above limitations explicit. It does not claim exact provider token accounting, priced cost, exactly-once provider execution, or fully cancellable database operations.
