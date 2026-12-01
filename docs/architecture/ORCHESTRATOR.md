# AI Orchestrator Execution Contract

## Scope and ownership

`POST /api/v1/ai/orchestrate` coordinates one authenticated, non-streaming conversation request. The route accepts `conversationId`, `content`, and optional `clarificationId`, plus an optional bounded `Idempotency-Key` header. Authenticated user identity and the HTTP `requestId` come from trusted middleware; clients cannot override them in the body. The HTTP request ID is for correlation. The idempotency key identifies the persisted user/assistant pair and defaults to the request ID for compatibility. Each execution also receives a distinct server-generated `executionId`.

`ConversationService.sendMessage` remains the single owner of conversation authorization, prompt rendering, history construction, LLM invocation, output validation, idempotent message persistence, and response metadata. The orchestrator obtains applicable retained memory and calls this service through `DirectLLMExecutionStrategy`; it does not fork the chat pipeline. Provider selection stays in `LLMService` and the existing routing engine.

After the conversation is ownership-checked, `TaskUnderstandingService` returns a versioned advisory understanding in the API response. It reuses `LLMService` with deterministic fallback and bounded structured-output validation. Its intent and capability suggestion do not select a route, authorize an operation, or execute tools; the existing deterministic `CapabilityRouter` remains authoritative for routing. Unavailable context references produce clarification requirements instead of guessed referents. See the [Task Understanding contract](./TASK-UNDERSTANDING.md).

**PROMPT-021R does not introduce autonomous agent execution.** No agents, tools, RAG, embedding lookup, streaming, new persistence tables, ORM, or migration are added. Memory is optional reference context and is never written by this flow.

The deterministic capability router classifies ordinary requests locally and keeps conversational execution on `LLM`. Neural/embedding requests that reach the chat-shaped endpoint are explicitly marked as LLM fallbacks and are not represented as completed specialized work. Trusted server-side callers can supply allowlisted typed task hints; neural selection consults the Python-owned catalog and embeddings use the PROMPT-019R service. No public route accepts routing controls or a model ID. See [capability routing](./CAPABILITY-ROUTING.md) and [the neural model execution boundary](./NEURAL-MODEL-EXECUTION.md).

## Execution lifecycle

The state machine is terminal after `COMPLETED`, `FAILED`, `TIMEOUT`, or `CANCELLED`. The normal path is:

```text
RECEIVED -> VALIDATING -> AUTHORIZING -> LOADING_CONTEXT
  -> RESOLVING_PROMPT -> RESOLVING_MODEL -> EXECUTING_LLM
  -> VALIDATING_RESPONSE -> PERSISTING -> COMPLETED
```

One eligible secondary route may add:

```text
EXECUTING_LLM -> FALLBACK_EXECUTION -> VALIDATING_RESPONSE
```

PROMPT-031 adds the question-only path:

```text
LOADING_CONTEXT -> AWAITING_CLARIFICATION -> COMPLETED
```

This persists questions, not a generated chat answer. Continuation reuses this
endpoint and the owned message history; answers are not action approval.
See [Clarification Lifecycle](./CLARIFICATION-LIFECYCLE.md) for metadata, expiry,
retry, transaction guards, Angular behavior, and limitations.

Any non-terminal state may terminate as `FAILED`, `TIMEOUT`, or `CANCELLED`. The execution contract includes state and per-stage timing telemetry; log fields contain IDs, states, durations, counts, and codes, not user, prompt, memory, or generated content.

## Context and output budgets

- Global budgets are configured with `ORCHESTRATOR_CONTEXT_MAX_TOKENS`, `ORCHESTRATOR_OUTPUT_MAX_TOKENS`, `ORCHESTRATOR_MEMORY_MAX_TOKENS`, and `ORCHESTRATOR_HISTORY_MAX_TOKENS`.
- The input estimator is the UTF-8 byte count upper bound (`utf8-byte-upper-bound`), not a model tokenizer and not an exact token count. It is shared by conversation budgeting and routing so both boundaries use the same conservative estimate.
- The existing system prompt and current user message are preserved. The output-token reservation is subtracted before selecting history. Recent history is selected deterministically within the remaining token and character/message bounds. Memory is included only as a whole when it fits; otherwise it is omitted without changing the existing prompt or current request.
- The router enforces configured model context-window and maximum-output limits. Those model fields are optional in the existing catalog. The response `contextBudget` reports `modelContextLimitTokens` and `modelOutputLimitTokens` as `null` when catalog values are unavailable; this means no model-specific guarantee can be made until catalog limits are configured. The global limits still apply.
- Output is validated and bounded by the existing conversation service before persistence.

## Retries, fallback, usage, and cost

The orchestrator adds no retry loop. OpenAI and Anthropic SDK retry settings are independently bounded to 0–3 by `OPENAI_MAX_RETRIES` and `ANTHROPIC_MAX_RETRIES`. The existing router can try at most one eligible secondary provider/model after a retryable primary failure; it does not retry validation, cancellation, timeout, or non-retryable failures. Fallback remains subject to the routing candidates and configured model capabilities. `fallbackUsed` and safe attempt metadata are persisted and returned.

Provider usage is normalized where the adapter supplies it, including cached and reasoning tokens when available. Missing usage fields remain absent rather than being calculated as exact. No pricing table is configured, so cost is explicitly `{ value: null, currency: null, type: "unavailable" }`; no price is inferred.

## Idempotency and concurrency

The database's existing uniqueness constraint on conversation, request key, and role remains the persistence authority. Sequential reuse of an idempotency key and same-process concurrent requests return the persisted response when available; reuse with different user content is a conflict. The in-process conversation lock serializes requests only within one API process. Across processes, the assistant uniqueness race is recovered by reading the winner's persisted assistant message, but both processes can reach the provider before that constraint resolves. This does not guarantee exactly-once provider execution. No distributed lock or new table is introduced.

## Deadline, cancellation, and errors

`ORCHESTRATOR_TIMEOUT_MS` defines a bounded execution deadline. The route also cancels when the client disconnects. Abort signal and remaining timeout are passed through the existing LLM service to supported SDK calls, and the conversation service checks cancellation before assistant persistence. Abort-aware waits bound how long the orchestration caller waits.

Memory retrieval and Sequelize operations do not provide true cancellation. An already-running memory/database operation can continue until it returns; the repository checks cancellation around transactional writes so cancellation observed before transaction completion rolls the write back. Therefore this is best-effort cancellation, not a guarantee that all underlying work stops immediately.

Failures use normalized, sanitized application error codes and the existing API error envelope. Internal provider exception text and credentials are not exposed. Timeout and cancellation are terminal and not fallback-eligible; context-budget and idempotency conflicts are non-retryable.

## Extension boundary and client

`OrchestrationExecutionStrategy` currently has one implementation, `DirectLLMExecutionStrategy`, and its mode is `NON_STREAMING`. This is an internal seam, not a claim that other execution modes exist. The Angular client uses typed request, usage, cost, context-budget, and execution response contracts and can send an idempotency header.

## Configuration

| Variable | Default | Maximum |
|---|---:|---:|
| `ORCHESTRATOR_TIMEOUT_MS` | 60000 | 120000 |
| `ORCHESTRATOR_MEMORY_MAX_ITEMS` | 10 | 50 |
| `ORCHESTRATOR_MEMORY_MAX_CHARACTERS` | 12000 | 50000 |
| `ORCHESTRATOR_CONTEXT_MAX_TOKENS` | 32768 | 200000 |
| `ORCHESTRATOR_OUTPUT_MAX_TOKENS` | 1024 | 50000 |
| `ORCHESTRATOR_MEMORY_MAX_TOKENS` | 2048 | 50000 |
| `ORCHESTRATOR_HISTORY_MAX_TOKENS` | 16384 | 150000 |
| `OPENAI_MAX_RETRIES` | 0 | 3 |
| `ANTHROPIC_MAX_RETRIES` | 0 | 3 |
