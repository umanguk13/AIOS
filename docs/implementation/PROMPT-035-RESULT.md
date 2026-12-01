# PROMPT-035 — Agent Architecture & Contract Foundation

## Final status: PASS

Implemented and tested reusable internal agent definition, request/response, registry, and planning contracts. The milestone introduces no agent execution or public registration surface.

## Repository discovery

- **Repository shape:** Node.js/TypeScript API under `services/api`, Angular web app under `apps/web`, shared types/config packages, and a Python AI engine under `services/ai-engine`.
- **Orchestrator:** `services/api/src/services/orchestrator/orchestrator.service.ts` coordinates task understanding, conversations, memory, and existing capability routing.
- **Task understanding:** `task-understanding.service.ts` supports deterministic behavior plus optional provider output, bounded validation, safety-signal merging, and safe fallback. The factory enables its LLM provider only from existing configuration.
- **Capability routing:** `capability-router.ts` applies deterministic task classification and trusted policy. Trusted internal task hints are guarded; routing decisions are separate from agent declarations.
- **LLM abstraction:** `services/api/src/services/llm/llm.service.ts` uses the existing provider registry/router and normalized request/response contracts. No provider or client was added.
- **Shared contracts and validation:** `packages/shared-types/src/task-understanding.ts` contains task understanding types; existing API boundaries use explicit runtime guards and `AppError`. New agent types remain internal to the API service.
- **Authentication/authorization:** `authentication.middleware.ts` establishes identity. The current authentication service exposes user/provider/subject identity only; no fine-grained permission evaluator exists in the repository. The agent request and plan validators therefore require an injected trusted authorization service and fail closed on denial. No user-controlled permission grant or new authorization implementation was introduced.
- **Task, conversation, routes:** Existing orchestration/task-understanding and clarification contracts remain unchanged. The route registry has no agent route; none was added.
- **Logging/errors:** The API uses a structured logger and operational `AppError` conventions. Agent payloads are not logged by this foundation; agent errors expose fixed safe messages and diagnostic references rather than provider text or stack traces.
- **Tests/docs:** API tests use Node's test runner with deterministic fixtures. Existing task-understanding/orchestrator regression tests were included in the unit run. Prior milestone documentation is under `docs/architecture` and `docs/implementation`.

## Changed files

- `services/api/src/services/agents/agent.contract.ts` — versioned domain contracts and runtime validation for definitions, schemas, requests, responses, safe errors, and plans.
- `services/api/src/services/agents/agent.registry.ts` — in-memory registry with activation authorization, deterministic filtering, defensive clones, status updates, and disable support.
- `services/api/src/services/agents/agent.contract.test.ts` — focused validation, registry, authorization, status, schema, and dependency tests.
- `docs/architecture/AGENT-ARCHITECTURE.md` — architecture, trust model, contracts, future boundaries, and sequence diagram.
- `docs/implementation/PROMPT-035-RESULT.md` — this result.

## Architecture decisions

- Agent contract version is `1.0`; agent definition versions use semantic versioning.
- Capability identifiers map to a finite allowlist of existing task operations. Permission identifiers are declarations and never grants.
- Definition activation requires an injected activation authorizer. Requests and plans require an injected trusted permission evaluator; plan permissions must exactly match permissions declared by the selected capabilities.
- Requests carry bounded structured input and opaque context references, not unrestricted conversation history or credentials. Capability schemas, byte limits, deadlines, and response duration are checked.
- Plans reject unknown/inactive agents, incompatible versions, unsupported capabilities, permission escalation, malformed inputs, missing dependencies, and dependency cycles. `READY` is produced only by successful validation and never authorizes execution.
- No new public API, frontend surface, database migration, provider configuration, dependency, or authentication behavior was added.

## Implemented contracts

- `AgentDefinition`, `AgentCapability`, permission declaration, ownership/scope, lifecycle status, model preference references, dependencies, and supported task/intent declarations.
- Versioned `AgentRequest`, `AgentResponse`, and `AgentError`; bounded JSON Schema subset validation and safe fixed error messages.
- Process-local `InMemoryAgentRegistry` with duplicate rejection, compatibility lookup, activation gating, filtering, and disable support.
- `AgentPlan` with declared resources, required capabilities/permissions, step dependencies, cycle detection, validation requirements, and safe planning-only status transitions.
- Supervisor, specialist, critic, and future execution-state boundaries are documented without implementing runtime behavior.

## Tests executed

- `npm --workspace @aios/api run typecheck` — passed.
- `npm run typecheck` — passed.
- `npm --workspace @aios/api run test:unit` — **219 tests; 215 passed, 4 skipped, 0 failed**. Includes the new agent contract tests and existing task-understanding/orchestrator regression tests.

No live provider calls or external network dependencies were used.

## Security verification

- Unknown, inactive, unsupported-version, malformed, oversized, and unauthorized requests fail validation.
- Permission declarations alone cannot authorize an agent; active registration requires a trusted activation authorizer, and request/plan validation requires a trusted authorization decision.
- Plan steps cannot add permissions beyond their registered capability, and plan-level declarations must match the validated step set.
- Response identity and output schema are checked. Warnings are codes; user-facing errors are category-mapped safe strings; internal stack traces and arbitrary provider errors are not represented.
- No agent executor, tool adapter, agent-to-agent messaging, public registration endpoint, or autonomous loop was introduced.
- Repository authentication currently establishes identity but has no granular permission engine. A trusted evaluator must be supplied by platform composition before any future request/planning flow is enabled; this milestone does not claim that a production authorization provider now exists.

## Database/configuration changes

None. No migration, PostgreSQL/pgvector work, LLM provider enablement, or production routing change was made.

## Known limitations and deferred functionality

The registry is process-local. There is no agent API, management UI, execution runtime, tool invocation, task delegation, durable scheduling, or production fine-grained permission evaluator. Those require subsequent milestones and explicit controls.

PROMPT-027R remains parked pending native pgvector infrastructure. No JSONB vector fallback was introduced.

No unrestricted agent execution was introduced. Stop at PROMPT-035; do not start PROMPT-036 until the user uploads this result for explicit review.
