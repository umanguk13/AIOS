# PROMPT-020R Result

## Status

Completed

## Implementation

Added an API orchestration service and authenticated `POST /api/v1/ai/orchestrate` route. The request accepts only a conversation ID and message content. User identity is taken from authenticated request context, and request correlation is supplied by the request-ID middleware.

The orchestrator first loads the conversation through the existing ownership-checking `ConversationService`, then retrieves bounded active memory for the authenticated user's user, project, and conversation scopes. It passes memory as explicitly labeled reference context to the existing `ConversationService.sendMessage` path. That service remains the only path for prompt rendering, bounded conversation history, LLM routing, output validation, idempotency, and message persistence.

The typed Angular `OrchestratorApiService` posts to the route and uses the existing HTTP interceptor for request-ID propagation.

## Safety and Boundaries

- Client-supplied identity, role, prompt, provider, model, memory, and other unsupported fields are rejected.
- Memory retrieval uses the conversation's project/conversation ownership context and the existing `MemoryContextService`; memory data is never logged.
- Memory context has configured item and character limits. If it cannot fit beside the existing prompt and current message, it is omitted and the ordinary conversation path continues.
- Structured orchestrator telemetry records correlation/owner IDs, counts, stage timings, and error codes only.
- The timeout bounds caller wait but cannot cancel an already-running provider/database operation.
- No direct provider SDK usage, automatic embeddings, RAG, autonomous agents, tool execution, or memory writes were added.

## Configuration

- `ORCHESTRATOR_TIMEOUT_MS`: default 60000, maximum 120000.
- `ORCHESTRATOR_MEMORY_MAX_ITEMS`: default 10, maximum 50.
- `ORCHESTRATOR_MEMORY_MAX_CHARACTERS`: default 12000, maximum 50000.

## Documentation

Updated `docs/architecture/ORCHESTRATOR.md`, `docs/ai/ORCHESTRATOR.md`, and `docs/review/PROMPT-020.md` to describe the implemented flow and its explicit limitations.

## Tests and Validation

- `npm run typecheck`: PASS.
- `npm test`: PASS; API suite 104 passed, 3 skipped; root smoke test passed.
- Targeted orchestrator, route, and conversation tests: PASS.
- PostgreSQL integration suite: PASS; 5 passed against `aios_test`, including all three memory scopes, request idempotency, and cross-user denial.
- `npm run web:test`: PASS; 1 test passed.
- `npm run web:build`: PASS.
- `npm run lint`: PASS; configured Angular development build passed.

No live external provider call or migration was required.
