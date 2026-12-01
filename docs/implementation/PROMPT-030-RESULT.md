# PROMPT-030 — AIOS Task Understanding & Intent Contract Result

## Final Status

**PASS**

All PROMPT-030 acceptance criteria are met. Task understanding is integrated as an advisory result on the existing authenticated orchestration path; capability routing, authorization, conversation generation, and persistence remain under their existing owners. PROMPT-027R remains unresolved and was not implemented or modified.

## Repository Findings and Design Decisions

- The project is a TypeScript monorepo. The supported authenticated chat entry point is `POST /api/v1/ai/orchestrate`.
- `ConversationService` remains responsible for owned-conversation checks, LLM generation, output validation, idempotent persistence, and conversation behavior.
- `LLMService` already provides the provider-neutral model boundary. Task understanding reuses it through an injected provider seam; tests use deterministic fixtures.
- `CapabilityRouter` already classifies tasks and applies the trusted capability policy. The new model-assisted classification is not passed as a trusted task hint and cannot select a route or model.
- No existing task-understanding, intent, or clarification contract was found that could be extended. The new versioned contract is exported by `@aios/shared-types` for API and Angular consumers.
- The authorized current conversation identifier is the only context reference offered to the service. Files, prior tasks, and other conversations are not searched.
- Knowledge intent does not imply retrieval. No pgvector, semantic retrieval, RAG, database, or schema work was performed.

## Contract and Service

Added schema version `1.0` with request correlation, extensible intent categories, evidence-backed entities and constraints, context references and resolution, requested outcome, advisory capability and risk suggestions, clarification questions, nullable confidence, method, and fixed warning codes.

`TaskUnderstandingService` validates and normalizes provider output before returning it. It rejects malformed JSON, missing required fields, unsupported values, oversized output, invented entity values, ungrounded evidence, and clarification prompts requesting secrets. Any context identifier that does not match the authorized available context is demoted to an unresolved reference. Provider errors, provider timeouts, and invalid output return the deterministic result with distinct warning codes. Caller cancellation and orchestration deadlines continue through the existing cancellation/timeout boundary.

Confidence is always `null`; any model-provided numeric score is discarded because no calibration has been measured. Deterministic safety signals override lower model risk estimates, unresolved/unknown intent requires clarification, and sensitive actions add a confirmation requirement. None of these fields grants permission or initiates an action.

## Integration Points

- Task understanding runs after the conversation has been loaded through the existing ownership-checking service.
- The API includes `taskUnderstanding` in the existing orchestration response.
- The Angular response model uses the shared contract.
- The current deterministic `CapabilityRouter`, neural execution boundary, authentication, message generation, and persistence behavior are unchanged.
- No new database tables, migration, framework, provider SDK, or public routing control was added.

## Files Changed

- `packages/shared-types/src/task-understanding.ts`
- `packages/shared-types/src/index.ts`
- `services/api/src/services/orchestrator/task-understanding.service.ts`
- `services/api/src/services/orchestrator/task-understanding.service.test.ts`
- `services/api/src/services/orchestrator/orchestrator.service.ts`
- `services/api/src/services/orchestrator/orchestrator.factory.ts`
- `services/api/src/services/orchestrator/orchestrator.service.test.ts`
- `services/api/src/routes/orchestrator.routes.test.ts`
- `services/api/src/app.ts`
- `apps/web/tsconfig.json`
- `apps/web/src/app/core/models/orchestrator.models.ts`
- `docs/architecture/TASK-UNDERSTANDING.md`
- `docs/architecture/ORCHESTRATOR.md`
- `docs/implementation/PROMPT-030-RESULT.md`

## Tests Run

| Check | Result |
|---|---|
| `npm run typecheck` | PASS — shared types, config, and API TypeScript projects |
| Full API tests, run serially with `node --import tsx --test --test-concurrency=1` over `services/api/src/**/*.test.ts` | PASS — 179 tests: 175 passed, 0 failed, 4 skipped |
| `node --test tests/*.test.js` | PASS — 1 passed |
| Focused task-understanding, orchestration, and route tests | PASS — 25 passed; authenticated route tests also passed 2/2 |
| `npm run lint` | PASS — configured workspace lint command completes the Angular development build; no separate API lint script is configured |
| `npm run web:build` | PASS — Angular production build |
| `npm run web:test` | PASS — 1 passed |
| Live external provider calls | NOT RUN — deterministic injected provider fixtures used |

The first parallel `npm test` attempt encountered a timing-sensitive failure in the pre-existing `AI client distinguishes model deadlines from transport connection timeouts` test while typecheck and Angular builds were running concurrently. The AI client test file passed in isolation (5/5), and the complete API suite passed on a serial rerun (175 passed, 4 skipped). The four skipped tests are database integration tests, disabled unless explicitly enabled. No PostgreSQL integration suite was needed because this change adds no database behavior; no superuser or pgvector dependency was used.

Python tests were not run because no Python files changed. PROMPT-027R's database/pgvector prerequisites were not probed or changed.

## Security Assessment

- Model output is parsed as untrusted data and fully bounded/validated before return.
- Evidence must match request text; entity values cannot be supplied unless present in the request.
- Context references resolve only against the authorized current conversation supplied by the orchestration layer; all other references remain unresolved.
- Provider logs contain no raw user prompt, model output, or secret.
- The model result cannot grant authorization, override routing policy, select a neural model, or execute a tool. Sensitive-operation classification only asks for clarification/confirmation.
- Prompt-injection-like text is passed as request data with an explicit untrusted-input system instruction; tests use a fake provider and make no live external call.

## Compatibility and Regression Assessment

- Existing authentication and conversation ownership checks are unchanged.
- Existing deterministic capability routing and trusted-only neural/embedding execution are unchanged.
- Conversation message generation, idempotency, and persistence semantics are unchanged; no result is stored in a new table or message metadata.
- The orchestration response adds a `taskUnderstanding` field and the Angular contract is updated to match it.
- Typecheck, API regression tests, root smoke test, Angular test, production build, and configured lint/build check passed as reported above.

## Known Limitations

- Deterministic extraction is intentionally lightweight and does not resolve arbitrary references or understand full conversational history.
- No file lookup, prior-task lookup, cross-conversation memory search, semantic retrieval, or RAG is performed.
- The configured LLM may add latency and provider cost; the call is bounded by the existing message limit, output limit, and orchestration deadline.
- Confidence remains unavailable, and the risk label is advisory rather than an authorization decision.
- A clarification requirement is returned to the caller; no clarification-specific persistence workflow or UI is introduced in this milestone.
- PROMPT-027R remains blocked by the previously reported pgvector availability and database least-privilege issues. This task did not resolve either prerequisite.

## Recommended Next Prompt and Unresolved Dependencies

Do not start another milestone automatically. A separately approved next prompt may define how clients consume `clarificationRequired` and may evaluate a dedicated intent-classification model, with measured calibration and an explicit policy boundary.

PROMPT-027R remains parked until its pgvector provisioning and database least-privilege prerequisites are resolved by the appropriate administrator. No PROMPT-031 work was started.
