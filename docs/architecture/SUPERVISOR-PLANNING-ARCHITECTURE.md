# Supervisor Planning Architecture

## Purpose and boundary

`SupervisorPlanningService` builds an internal, bounded proposal assigning
explicit specialist tasks to exact owner-scoped agent catalog versions. It
validates structure, resources, budgets, and current authorization outcomes.
It does not execute agents, create approval records, persist plans, or expose
an API route. It is not wired into the production application composition.

The implementation is under
`services/api/src/services/supervisor-planning/`. It reuses the agent plan
validator, persistent catalog, deterministic task understanding, and trusted
authorization composition. The request's trusted authentication context is a
separate server-side argument; the request body cannot supply a trusted
principal or authorization decision.

## Components and flow

```mermaid
sequenceDiagram
    participant Caller as Trusted internal caller
    participant P as SupervisorPlanningService
    participant T as TaskUnderstandingService
    participant C as AgentCatalogService
    participant V as Agent plan validator
    participant A as Trusted authorization composition

    Caller->>P: Bounded request plus trusted context reference
    P->>A: Resolve canonical principal and referenced resource owners
    P->>T: Deterministically classify objective and task descriptions
    T-->>P: Intent and clarification signals
    P->>C: List owner-scoped eligible specialists
    P->>C: Resolve exact active version and capability
    P->>V: Validate inputs, capabilities, permissions, and dependencies
    P->>A: Evaluate authorization independently for each assignment
    P->>C: Recheck all exact catalog snapshots
    P-->>Caller: Bounded planning result; no execution side effect
```

The current `DeterministicSupervisorPlanningStrategy` copies the
caller-provided structured specialist-task outline. It does not derive a
multi-step decomposition from arbitrary free text or call a model. The
existing `TaskUnderstandingService` is used asynchronously in its deterministic
no-provider mode to classify descriptions and request clarification when
intent is unknown. Task understanding is not an authorization source.

## Request contract

Requests use schema version `1.0` and include:

- A bounded request ID and idempotency reference.
- A bounded-text objective or an opaque conversation, task, or document
  reference.
- One to eight specialist task definitions, each with a task ID, description,
  structured JSON input, expected output, optional exact capability ID,
dependencies, and permitted resource references.
- Optional bounded output handoffs mapping one required top-level output key
  from a direct dependency to one absent top-level input key on the dependent
  task. Handoff keys cannot name credential-like fields.
- A finite list of permitted capability IDs.
- An absolute UTC deadline and caller limits that cannot exceed platform
  ceilings.
- The authentication context is supplied separately by the trusted internal
  caller. The planner resolves its canonical principal; request-supplied
  principal or permission claims are not accepted.

Unknown fields, invalid capability identifiers, duplicate IDs, invalid
dependencies, cycles, sensitive input keys, malformed resource references,
and oversized input are rejected. The request is limited to 96,000 serialized
bytes. Resource references are limited to conversation, task, and document
types. The trusted context is resolved to the canonical principal before
planning proceeds.

## Planning states and transitions

Planning is a request/response operation, not a persisted lifecycle. Results
use these statuses:

- `NEEDS_CLARIFICATION`: deterministic understanding cannot identify a
  sufficient task intent.
- `REJECTED`: invalid plan structure, unavailable specialist/capability,
  unowned resource, changed catalog snapshot, denied authorization, exhausted
  budget, or expired deadline.
- `APPROVAL_REQUIRED`: at least one assignment needs authorization approval.
- `INDETERMINATE`: trusted identity or policy evaluation cannot be established.
- `READY_FOR_LATER_EXECUTION`: all structural, ownership, budget, snapshot,
  and authorization checks pass at planning time.

The contained `AgentPlan` is `VALIDATING` until all checks pass; it becomes
`READY` only for `READY_FOR_LATER_EXECUTION`. That status is not a token,
approval, or guarantee that future execution will be authorized. A later
execution caller must independently resolve current catalog records and
re-evaluate authorization.

## Specialist selection and plan validation

For each task, the service obtains owner-scoped eligible catalog versions by
deterministically understood intent. It considers only active specialist
versions and capabilities declared by the request, and only the
`DETERMINISTIC_TEST` adapter type currently accepted by catalog execution
resolution. It resolves the exact agent, version, and capability; it never
selects a mutable “latest” version.

The service constructs an `AgentPlan` and calls
`validateAgentPlanStructure` with the exact selected definitions. This checks
the capability input schema, declared permissions, agent/version binding,
dependency graph, and plan structure. The service computes aggregate input,
declared maximum output, and duration estimates from the selected capability
limits and rejects plans exceeding request limits or the absolute deadline.

## Per-assignment authorization and approvals

Each resolved assignment is evaluated independently through
`TrustedAuthorizationComposition.evaluateAgentRequest`, using its exact agent,
declared capability permissions, trusted authentication context, and
owner-validated resource references. The planner preserves `ALLOW`, `DENY`,
`REQUIRES_APPROVAL`, and `INDETERMINATE` outcomes and their fixed reason codes.
Authorization-provider exceptions fail closed as `INDETERMINATE`, with no
fabricated decision reference.

The planner does not grant permissions, create approval records, approve a
request, or convert an approval requirement into `ALLOW`. It does not treat the
supervisor as the specialist's authorization principal. A catalog snapshot
check revalidates the exact selected versions and capabilities before a result
can be returned as ready; a mismatch rejects the result.

The result includes typed task-dependency edges, the expected output contract,
explicit output-handoff mappings, per-assignment input/output/time budgets,
and the fixed failure behavior
`STOP_REMAINING_STEPS_ON_FAILURE`. The aggregate `AgentPlan` resource
estimate includes maximum output bytes as well as input and duration. These
are planning constraints and estimates; they do not schedule or execute any
step or contain specialist output values. Handoff declarations are checked
against the resolved source output and target input schemas, including that
the source key is required and the target key is allowed.

## Persistence, idempotency, and concurrency

Planning state is not persisted and no planning database migration or table is
present. The result ID is deterministically derived from the normalized
request, trusted principal, and selected exact agent/version/capability
assignments. The request's idempotency reference is not backed by a durable
replay or conflict store; it does not provide persisted idempotency semantics.

Catalog-current validation uses the existing transactional catalog guard and
consistent lock ordering. Because no planning row is reserved, a returned
`READY_FOR_LATER_EXECUTION` result can become stale immediately after the
check. Execution must re-resolve and reauthorize rather than trusting this
result as a capability.

## Budgets, failures, and limits

Absolute planning limits are eight specialist steps, delegation depth exactly
one, 120,000 ms aggregate declared duration, 32 KiB aggregate input, 32 KiB
aggregate declared output, 20 distinct resource references, and a 96,000-byte
serialized request. Caller-supplied limits may be lower, never higher.
Dependencies can order the bounded steps but do not cause recursive
delegation.

Invalid input fails with a typed planning request error. Unavailable
specialists and capabilities, resource ownership failures, budget violations,
deadline expiry, catalog changes, and authorization results remain explicit
in the result. Identity, catalog, and trusted-resource provider failures
produce an `INDETERMINATE` result with a fixed issue code, never a partial
ready plan. Planning does not retry, run adapters, or perform cancellation
because it starts no execution.

## Database verification limitation

The PostgreSQL integration selector was run against the isolated `aios_test`
database using the configured `postgres` role and the existing
`ALLOW_TEST_POSTGRES_ADMIN=true` test-only guard. Integration tests create
unique temporary schemas and clean them up. This verifies behavior under that
development test role only; it is not restricted-role verification, and the
restricted `aios` role remains unverified. No credentials or database
permissions were changed.

## Security boundaries and limitations

- There is no public planning route or production application wiring.
- The caller cannot supply a trusted principal or authorization result.
- Every resource is resolved through the trusted composition and bound to the
  canonical caller's ownership.
- Candidate selection is restricted to exact active user-owned catalog
  snapshots and the deterministic test adapter type.
- Capability permissions are declarations; only trusted authorization
  decisions determine planning outcomes.
- The planner returns a proposal and does not invoke
  `AgentInvocationService` or `AgentExecutionEngine`. PROMPT-042's separate
  `MultiAgentExecutionService` consumes a ready result only after fresh
  catalog, ownership, structure, and invocation-time authorization checks.
- There is no free-text task decomposition, persistent plan history,
  distributed planning lock, or durable idempotency implementation.

Future work may add a separately reviewed decomposition provider or persisted
planning history. The controlled internal execution boundary and its
constraints are documented in
[MULTI-AGENT-EXECUTION-ARCHITECTURE.md](./MULTI-AGENT-EXECUTION-ARCHITECTURE.md).

See [AGENT-ARCHITECTURE.md](./AGENT-ARCHITECTURE.md),
[AGENT-CATALOG-ARCHITECTURE.md](./AGENT-CATALOG-ARCHITECTURE.md),
[AGENT-INVOCATION-ARCHITECTURE.md](./AGENT-INVOCATION-ARCHITECTURE.md),
[AGENT-EXECUTION-ENGINE.md](./AGENT-EXECUTION-ENGINE.md), and
[AUTHORIZATION-AND-POLICY-ENGINE.md](./AUTHORIZATION-AND-POLICY-ENGINE.md).
