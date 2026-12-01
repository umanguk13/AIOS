# AI Orchestrator

## Request flow

```mermaid
flowchart LR
    A[Authenticated request] --> B[Validate body and idempotency header]
    B --> C[Create execution ID and deadline]
    C --> D[Authorize owned conversation]
    D --> E[Load bounded user/project/conversation memory]
    E --> F[ConversationService]
    F --> G[Existing prompt and bounded history]
    G --> H[LLMService and configured routing]
    H --> I{Retryable primary failure?}
    I -- one eligible fallback --> J[One secondary provider/model]
    I -- no --> K[Validate response]
    J --> K
    K --> L[Persist idempotent assistant message]
    L --> M[Normalized execution response]
```

## Contract

The endpoint is `POST /api/v1/ai/orchestrate`. The body contains only `conversationId` and `content`; the optional `Idempotency-Key` header is bounded and validated. The authenticated user and HTTP request ID are middleware-owned. Request ID is correlation; idempotency key identifies stored messages; execution ID uniquely identifies this orchestration run.

The lifecycle is `RECEIVED -> VALIDATING -> AUTHORIZING -> LOADING_CONTEXT -> RESOLVING_PROMPT -> RESOLVING_MODEL -> EXECUTING_LLM -> VALIDATING_RESPONSE -> PERSISTING -> COMPLETED`. One fallback may move through `FALLBACK_EXECUTION`. Any active state can terminate as `FAILED`, `TIMEOUT`, or `CANCELLED`; terminal states cannot transition again.

`ConversationService.sendMessage` remains the single prompt, LLM, validation, and persistence path. `DirectLLMExecutionStrategy` is the only strategy. **PROMPT-021R does not introduce autonomous agent execution.** There are no tools, RAG, semantic memory lookup, streaming, or memory writes.

## Context, output, and model limits

System prompt and current user message are retained. The configured output reservation is removed from the global context budget before deterministic recent-history selection. Memory is all-or-omit reference context, bounded by configured item, character, and token limits. The conservative `utf8-byte-upper-bound` estimator is shared with model routing; it is not an exact model tokenizer.

Configured model context-window and maximum-output limits are enforced by routing. Existing catalog values are optional: execution `contextBudget` returns `null` for unavailable model-specific limits, while the global budgets still apply. Add accurate provider/model catalog limits to establish model-specific guarantees.

## Reliability and operations

The orchestrator has no retry loop. OpenAI and Anthropic SDK retries are independently bounded to 0–3 by `OPENAI_MAX_RETRIES` and `ANTHROPIC_MAX_RETRIES`; routing permits at most one eligible fallback. Timeout and cancellation do not trigger fallback. Usage fields are included only when available from the provider. Cost is explicitly unavailable until a pricing source is configured.

`ORCHESTRATOR_TIMEOUT_MS` bounds caller wait. Client disconnect propagates cancellation and LLM SDK calls receive the signal and remaining timeout. Memory and database operations are not truly cancellable; cancellation is checked around writes, but already-running operations may finish after the caller has returned.

The database uniqueness constraint prevents duplicate persisted roles for a conversation/idempotency key. In-process locking serializes requests in one process. Across processes, an assistant uniqueness race can return the winner's stored result, but provider calls may already have happened more than once. Exactly-once provider execution and distributed locking are not claimed.

Structured logs carry safe IDs, states, timings, counts, and error codes, never message or memory content. The API exposes sanitized normalized errors. The Angular entry point is `OrchestratorApiService` and its response types describe execution, usage, cost, and context budgets.

See [the architecture execution contract](../architecture/ORCHESTRATOR.md) and [PROMPT-021R implementation report](../implementation/PROMPT-021R-RESULT.md) for configuration and verification details.
