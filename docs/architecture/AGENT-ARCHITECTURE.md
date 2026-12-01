# AIOS Agent Architecture

## Purpose and boundary

This document defines the reusable AIOS Core agent contracts and the bounded
internal execution foundation. Definitions, requests, responses, registry
entries, and plans do not by themselves grant permission or start execution.
PROMPT-040 adds a test-only internal invocation service that binds an exact
persistent catalog version and capability to the bounded execution engine.
This is not a production-wired agent runtime.

The current implementation lives in `services/api/src/services/agents/`. Contracts are provider-neutral and are not tied to AIOS Personal.

## Existing architecture and integration

Repository discovery found:

- `services/api/src/services/orchestrator/orchestrator.service.ts` coordinates conversations, memory, task understanding, and the existing capability router.
- `services/api/src/services/orchestrator/task-understanding.service.ts` validates bounded user input and treats model output as untrusted, merging it with deterministic safety signals.
- `services/api/src/services/orchestrator/capability-router.ts` applies deterministic task classification and trusted capability policies.
- `services/api/src/services/llm/llm.service.ts` routes normalized provider-neutral LLM requests and validates responses.
- `services/api/src/middleware/authentication.middleware.ts` establishes request identity; orchestrator routes require authenticated user context.
- Existing API validation uses explicit runtime guards and `AppError`; the agent foundation uses equivalent local contract errors and strict validators.

Authentication currently establishes identity but does not supply a production
identity provider. The internal decision foundation and trusted PostgreSQL-backed
composition are documented in
[AUTHORIZATION-AND-POLICY-ENGINE.md](./AUTHORIZATION-AND-POLICY-ENGINE.md).
The asynchronous agent adapter can use that composition with a server-side
authentication context. Existing synchronous validators remain compatible but
are not wired to the persisted composition or public routes. No production
identity provider or agent runtime is enabled.

The agent contracts are not wired into public routes or the existing
orchestrator. PROMPT-041 adds an internal `SupervisorPlanningService` that
uses the persistent catalog and trusted authorization composition to produce
a bounded planning proposal; it does not execute an agent or invoke the
execution engine. Its current deterministic strategy requires an explicit
structured specialist-task outline and does not decompose arbitrary free text.
The planning architecture is documented in
[SUPERVISOR-PLANNING-ARCHITECTURE.md](./SUPERVISOR-PLANNING-ARCHITECTURE.md).
PROMPT-042 adds a separate internal `MultiAgentExecutionService` that
sequentially executes an explicitly supplied ready plan only through
`AgentInvocationService`. It is not wired to the planner, application
composition, or public routes.

The internal planning flow is:

```mermaid
sequenceDiagram
    actor User
    participant O as Existing Orchestrator
    participant T as TaskUnderstandingService
    participant C as Trusted CapabilityRouter
    participant P as SupervisorPlanningService
    participant R as Persistent AgentCatalogService
    participant A as Trusted Authorization Service

    User->>O: Existing API request (not connected to this flow)
    O->>T: Existing task understanding (separate flow)
    User->>P: Trusted internal call plus structured task outline
    P->>A: Resolve principal and resource ownership
    P->>T: Deterministic intent and clarification checks
    T-->>P: Intent and clarification signals
    P->>R: Resolve exact active owner-scoped specialist snapshots
    P->>A: Evaluate authorization per assignment
    P->>R: Recheck catalog snapshots
    P-->>User: Planning result, not an execution token
    Note over O,A: Planner is not wired into the existing orchestrator or public routes
    Note over P,A: Planning does not execute an agent or create approvals
```

The separate controlled execution lifecycle, durable parent-run metadata,
explicit ephemeral output handoffs, idempotency, cancellation, recovery, and
approval pause are documented in
[MULTI-AGENT-EXECUTION-ARCHITECTURE.md](./MULTI-AGENT-EXECUTION-ARCHITECTURE.md).

LLM-generated agent names, capabilities, task types, and permissions are only proposals. Definitions must be registered and validated, operation identifiers must be supported by this platform version, and permissions are evaluated by an injected trusted authorization service.

## Domain model

### AgentDefinition

`AgentDefinition` is versioned independently from the contract (`version` uses semantic versioning; `contractVersion` is `1.0`). It includes:

- Stable `agentId`, name, description, category (`SUPERVISOR`, `SPECIALIST`, `CRITIC`), lifecycle status, owner/scope, and bounded metadata.
- Supported task types and intent categories from existing AIOS task-understanding and routing contracts.
- A set of standardized capabilities, each with a supported operation, input/output schema, declared permission requirements, bounded limits, and contract version.
- Declared permission requirements, dependency references, optional provider/model preferences and routing/resource references, and timestamps.

Capability IDs are a versioned allowlist mapped to existing task operations. Unknown or self-invented capability IDs are rejected. The supported JSON Schema subset is deliberately bounded to primitive types, objects, arrays, enums, property requirements, size limits, and numeric bounds.

Lifecycle values are `DRAFT`, `VALIDATING`, `ACTIVE`, `DISABLED`, and `DEPRECATED`. An invalid definition cannot be registered. The registry also refuses `ACTIVE` registration or activation unless its injected activation authorizer approves it. Disabling an agent removes it from eligible listings and prevents new requests.

`requestedPermissions` and per-capability `requiredPermissions` are declarations, not grants. Capability permissions must be a subset of the definition's declared permissions. The registry does not provide authorization.

### AgentRequest and AgentResponse

`AgentRequest` carries a bounded request ID, agent/capability IDs, contract version, a task or correlation reference, bounded task description and structured input, opaque permitted-context references, an ISO-8601 deadline, resource-budget reference, and authorization-context reference. It does not contain conversation history, credentials, or authorization claims. Input is validated against the registered capability schema and size limits; credential-like field names are rejected.

Request validation rejects unknown or inactive agents, unsupported contract/capability versions, malformed inputs, expired or overlong deadlines, and failed trusted authorization. Deadlines and reported response duration are bounded by the registered capability timeout. Authorization is checked at request validation time against the permission requirements from the registered capability, never against permission claims from request/model output.

`AgentResponse` carries a matching request and agent ID, contract version, outcome (`SUCCEEDED`, `PARTIAL`, `FAILED`, `NEEDS_CLARIFICATION`, `BLOCKED`, `CANCELLED`), structured result, bounded warning codes and evidence references, completion time, duration, and optional safe `AgentError`. The platform validates response identity, shape, size, and output schema. Agent output remains untrusted after validation. Failed and blocked outcomes require a safe error contract; user-facing error messages come from a fixed category-to-message mapping, and arbitrary stack traces/provider content are not part of `AgentError`.

The original agent-contract state vocabulary remains descriptive. PROMPT-038
adds a separate internal execution lifecycle with persisted execution and step
states; it does not change `AgentResponse` outcomes or treat a validated plan
as an execution token.

### AgentCapability and AgentError

An `AgentCapability` identifies one allowlisted capability and supported operation, input/output schemas, required permission identifiers, bounded input/output/time limits, and compatibility version. It is descriptive and cannot itself invoke the operation.

`AgentError` has a bounded code, category, retryability, safe user-facing message, and diagnostic reference. It has no stack-trace, prompt, credential, or provider-error field.

### AgentRegistry

`InMemoryAgentRegistry` supports validated registration, lookup, deterministic eligibility filtering, status updates/disabling, and contract compatibility checks. Duplicate identifiers and invalid definitions/versions are rejected. It returns cloned definitions so consumers cannot mutate stored registration data. It is internal and has no public registration endpoint or persistent storage.

### AgentPlan

An `AgentPlan` has a plan/task ID, contract version, objective, selected agent/version references, steps and dependencies, required capability/permission sets, expected outputs, validation requirements, optional bounded resource estimates, and status (`DRAFT`, `VALIDATING`, `READY`, `REJECTED`, `CANCELLED`).

Plan validation requires active, matching registered agent versions; validates every step's input against its declared capability; rejects missing, duplicate, self-referential, or cyclic dependencies; and requires plan-level capabilities and permissions to exactly match its steps. A step must request exactly the permissions declared by the selected capability. Each step is then authorized using the trusted authorization service and the caller-provided authorization-context reference. A valid plan is returned as `READY`; this transition cannot be performed through the status-update helper. Rejected plans cannot be made ready.

Plan status never changes agent status, authorization results, cancellation, or approval requirements. `READY` means only that the proposed plan passed current structural and authorization checks; it is not an execution token.

## Supervisor, specialist, and critic boundaries

- **Supervisor (future):** receives validated task understanding, proposes decomposition, selects eligible agent references, expresses dependencies, and consolidates validated specialist results. It cannot grant permissions or bypass trusted routing.
- **Specialist (future):** declares capabilities, receives a validated bounded request, operates only under separately authorized capabilities, and returns structured output or safe errors.
- **Critic/verification agent (future):** checks outputs and evidence, identifies missing requirements and unsupported conclusions, and returns findings. It cannot turn findings into an execution authorization.

These are categories/contracts, not implemented autonomous roles.

## Internal supervisor planning (PROMPT-041)

`SupervisorPlanningService` accepts bounded structured specialist tasks,
validates dependency order and resource ownership, resolves exact active
catalog versions, uses `validateAgentPlanStructure`, estimates aggregate
input/output/time budgets, returns explicit dependency edges and per-task
failure behavior, and evaluates trusted authorization separately for each
assignment.
Only an all-allow result may be marked `READY_FOR_LATER_EXECUTION`; an
approval-required result remains pending and no approval record is created.
The planner is non-persistent, not exposed by a route, and has no dependency
on the invocation or execution service. Its stable result ID does not provide
durable idempotency. A later execution must resolve current catalog state and
reauthorize independently. Catalog, identity, or resource provider failures
remain indeterminate rather than producing a ready plan.
Optional output handoffs declare a required top-level source output key from a
direct dependency and an absent target input key. The planner checks these
keys against current capability schemas; it never includes output values.

## Security model

- Runtime validation applies at definition, request, response, error, and plan boundaries. Input/output size, collection, depth, time, and schema bounds prevent unbounded payloads.
- Only allowlisted task operations, capabilities, and permission identifiers are accepted.
- A definition's permission declarations are requests. Activation is gated separately; request and plan permissions are checked by trusted injected authorization services.
- Requests contain only opaque context references, not unrestricted conversation history or secrets. Metadata rejects credential-like keys, and agent data is not logged by this foundation.
- Unknown, inactive, incompatible, unauthorized, malformed, or oversized requests fail explicitly.
- Model and agent outputs remain untrusted. Validation confirms structure, not truthfulness or safety of arbitrary content.
- Agent status changes do not authorize actions or bypass cancellation/approval boundaries. There is no public management API.
- No production capability routing, provider enablement, authentication, authorization, or task-understanding behavior is changed.

## Bounded internal execution foundation (PROMPT-038)

`services/api/src/services/agent-execution/` contains an internal
`AgentExecutionEngine`, versioned request/state contracts, and a deterministic
adapter. The engine is not constructed by `createApp`, exposed through an API
route, or enabled for normal application traffic. The deterministic adapter
only runs explicitly configured in-memory scenarios; it does not execute
commands, access external applications, modify files, or perform irreversible
actions.

The engine validates the request and plan, enforces caller budgets against
hard ceilings, resolves referenced resources through the trusted authorization
composition, persists the execution and ordered steps, authorizes each step,
and re-evaluates authorization immediately before each adapter invocation.
Agent execution requires an exact agent-bound `agent.execute` permission and
matching policy/grant; each declared capability permission is also checked
against its canonical resource. Approval records are linked to a single
execution step and are revalidated for intended use before resumption.
Self-approval is rejected by the existing authorization composition.

The default hard ceilings are 20 steps, 120 seconds, one retry per step,
32 KiB of input and output, 32 execution units, and two concurrent executions
per principal. Requests may choose lower budgets; they cannot raise these
ceilings. Payloads are not stored in execution tables. Plans are persisted
without objectives or step inputs, and input/output references are opaque
UUIDs; only per-step output byte counts are persisted for aggregate budget
accounting. A SHA-256 request fingerprint binds idempotency to the complete
validated request without persisting its payload; replay with changed request
content is a conflict.

Lifecycle changes and fixed-field immutable events are persisted transactionally.
Cancellation is confirmed only when the adapter or safe point confirms it;
an uncertain operation fails closed. Startup reconciliation marks interrupted
non-terminal work failed rather than replaying an operation whose side effects
cannot be known. These safeguards are not a claim of exactly-once execution.

## Future production execution architecture

Any later enabled runtime must separately introduce controlled wiring,
operational scheduling, reviewed adapters, and production authorization
provisioning. It must not infer authorization from a definition or `READY`
plan. Recursive delegation, if ever supported, must be explicitly bounded and
cycle-safe.

## Limitations and deferred work

The registry is process-local and non-persistent; the capability and JSON Schema allowlists are intentionally finite. There is no API or Angular management UI, production-wired agent runtime, agent-to-agent messaging, supervisor/critic runtime, real browser/terminal/tool execution, workflow automation, or new LLM integration. Authorization records are persisted separately from the agent registry and execution records. PROMPT-027R remains parked pending native pgvector infrastructure; no vector fallback is introduced.

## Persistent catalog foundation (PROMPT-039)

`AgentCatalogService` and migration `20261117000001-agent-catalog.ts` add an
internal PostgreSQL-backed catalog for user-owned definitions, immutable
version snapshots, capability declarations, and append-only catalog events.
It validates stored versions against the existing agent contract and
authorization permission registry. Catalog mutation requires owner checks and
the trusted `agent.activate` decision; declaring permissions does not create
grants. Only `USER` ownership is supported.

The catalog can resolve an exact active version and capability for an internal
caller, but this resolution does not authorize an invocation. PROMPT-040's
internal `AgentInvocationService` binds the resolution to a single-capability
execution request, and the engine rechecks the catalog snapshot within its
creation transaction and performs trusted per-step authorization. Only the
deterministic test adapter type can resolve; the invocation composition is
test-only and neither it nor the engine is wired to `createApp` or public
routes. See [AGENT-CATALOG-ARCHITECTURE.md](./AGENT-CATALOG-ARCHITECTURE.md)
and [AGENT-INVOCATION-ARCHITECTURE.md](./AGENT-INVOCATION-ARCHITECTURE.md)
for lifecycle, persistence, and security details.

## Controlled multi-agent execution (PROMPT-042)

`MultiAgentExecutionService` persists owner-scoped run, ordered step, and
fixed-field event metadata. It validates the complete bounded plan, exact
catalog identities, dependencies, budgets, resources, and handoff declarations
before execution. Each step is invoked sequentially through
`AgentInvocationService`; authorization is independently evaluated for every
specialist invocation. Only explicit handoff mappings pass selected,
schema-validated output properties in memory to a dependent step. Run records
contain provenance, references, byte counts, lifecycle states, and a request
fingerprint, but never task payloads or specialist output values.

The run ID and owner-scoped idempotency key make retries deterministic; changed
request content conflicts rather than replaying. Failure stops subsequent
steps. Cancellation takes effect at a safe boundary while a child invocation
is active. Recovery marks nonterminal runs interrupted without replaying
children. An approval-required child pauses the parent and prevents later
steps; the parent is not resumable in this milestone because its validated
output continuation is process-local. No public route, autonomous planner
loop, or direct adapter execution is added.
