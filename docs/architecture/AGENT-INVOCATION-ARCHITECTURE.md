# Agent Invocation Architecture

## Purpose and boundary

`AgentInvocationService` coordinates the persistent agent catalog with the
bounded `AgentExecutionEngine`. It is an internal application service, not an
HTTP endpoint. It is not constructed by `createApp` and does not enable
production agent execution. Its end-to-end composition is exercised only by
dedicated tests through `agent-invocation.test-composition.ts`, which refuses
to construct outside `NODE_ENV=test`.

The invocation service reuses the existing `AgentExecutionRequest` contract.
The authentication context is a separate trusted server-side argument; no
principal ID or permission list is accepted as an identity claim in the
request body. Requests are parsed by `parseAgentExecutionRequest`, including
schema version, identifier, deadline, budget, metadata, sensitive-key, and
serialized-size validation.

## Components and request flow

```mermaid
sequenceDiagram
    participant Caller as Trusted internal caller
    participant I as AgentInvocationService
    participant E as AgentExecutionEngine
    participant C as AgentCatalogService
    participant A as Trusted authorization composition
    participant R as Test adapter registry
    participant DB as PostgreSQL execution/catalog records

    Caller->>I: Request and server-side context reference
    I->>E: Check owner-scoped idempotent replay
    E->>A: Resolve canonical principal
    E->>DB: Find owner/idempotency record and compare fingerprint
    alt Existing identical execution
        E-->>I: Existing sanitized execution history
    else New invocation
        I->>C: Resolve exact agent/version/capability with trusted context
        C->>A: Resolve principal and enforce catalog owner scope
        C->>DB: Read active immutable catalog snapshot
        C-->>I: Definition, capability, permissions, adapter type
        I->>R: Resolve only the declared adapter type
        I->>E: Execute with validated catalog snapshot and adapter
        E->>A: Validate resources and principal
        E->>DB: Lock and recheck catalog snapshot with execution creation
        E->>A: Authorize each step and reauthorize before each adapter call
        A-->>E: ALLOW, DENY, INDETERMINATE, or approval-required
        E->>R: Invoke deterministic test scenario only after authorization
        E->>DB: Persist execution, steps, approvals, and lifecycle events
        E-->>I: Execution state and step references
    end
    I-->>Caller: Bounded result with exact version and opaque references
```

`AgentCatalogService.resolveForExecution(agentId, version, capabilityId,
authenticationContextRef)` is the authoritative resolver. It requires the
canonical caller to own the user-scoped definition and rejects non-active
definitions, versions, or capabilities. It never chooses a latest version.
The resolver returns the declared capability permissions and
`DETERMINISTIC_TEST` adapter type; it does not authorize or invoke the
capability.

The separate `SupervisorPlanningService` can produce a bounded proposal using
the same catalog and trusted authorization boundaries. It does not call this
invocation service, reserve a catalog version, create an execution record, or
create approvals. `READY_FOR_LATER_EXECUTION` is not an invocation token;
invocation must independently resolve an active exact snapshot and authorize
the operation. See
[SUPERVISOR-PLANNING-ARCHITECTURE.md](./SUPERVISOR-PLANNING-ARCHITECTURE.md).
Planning results include their own bounded budgets and dependency/failure
metadata, but this single-agent invocation service does not consume those
multi-step plans. PROMPT-042's separate `MultiAgentExecutionService` validates
the complete plan, uses `resolveForPlan` for preflight metadata, and submits
each task as a new one-step request through this service. Preflight resolution
does not authorize execution; each invocation independently resolves the
catalog again and is authorized by the execution engine. No planning result is
converted directly into an authorization grant.

Invocation is deliberately single-agent and single-capability: the selected
agent, every step, exact version, and requested capability must match the
catalog binding. This prevents delegation or agent-to-agent execution through
this path. The execution engine performs its existing structural plan,
input-schema, resource, budget, and adapter validation rather than duplicating
those rules in the invocation service.

## Capability authorization

Catalog capability permissions are copied from the validated persistent
version snapshot into the engine's trusted in-memory definition for this
invocation. The plan validator requires each step's declared permissions to
exactly match that capability. The engine's existing per-step authorization
then evaluates `agent.execute` and each required capability permission
against canonical resources, using the trusted context and catalog resolver.

The invocation request cannot override these permissions. Agent activation,
catalog ownership, adapter selection, and a prior authorization decision do
not grant execution rights. Explicit deny and indeterminate decisions stop
the operation. An approval-required result pauses through the existing
approval records and engine state; resumption validates the intended use and
re-evaluates authorization. The engine rechecks authorization immediately
before every adapter call and retry.

Conversation and task ownership checks remain in the execution engine's
trusted resource resolution path. Unresolved, unavailable, or cross-owner
resources fail closed. The invocation service does not copy or replace those
ownership rules.

## Catalog snapshot and deactivation consistency

The service resolves one immutable definition/version/capability snapshot.
Before a new execution row is created, the engine opens its normal creation
transaction and asks the catalog to lock the definition and version rows,
then verify that the persisted capability and permission declarations still
match the resolved snapshot. Catalog deactivation uses the same definition
then version lock order.

If deactivation wins the lock first, no new execution record is created. If
execution creation wins first, the execution is bound to the exact resolved
version and capability in its execution and step records. Later deactivation
does not rewrite that history or replace the in-flight snapshot. Each
unstarted step still undergoes fresh authorization; a changed policy or grant
can block it, and existing cancellation rules remain available. Deactivation
does not itself authorize, cancel, or resume an execution.

## Idempotency and persistence

The engine's existing owner-scoped idempotency key and SHA-256 request
fingerprint provide invocation replay semantics. Identical replay returns the
existing execution; changed request content with the same key is a conflict.
The invocation service checks replay before catalog resolution, so a valid
owner can retrieve an existing execution's history even after the catalog
version is later disabled or deprecated. A new request must still resolve an
active catalog version.

No separate invocation table or second state machine is added. Each invocation
uses the PROMPT-038 execution record as its durable history. Execution rows
store the exact `agentId`, `agentVersion`, and requested capability;
step rows store each step's agent version, capability, state, opaque output
reference, and authorization-decision reference. Existing append-only
execution events, approval links, idempotency constraints, and recovery
behavior remain authoritative.

The standard `invoke` result remains output-free. The internal-only
`invokeWithOutputs` variant returns capability-schema-validated output values
to its current in-process caller for explicit, bounded handoffs. It does not
persist or return those values in the ordinary invocation result, and a
persisted idempotent replay cannot recover output payloads; a caller requiring
a handoff must fail closed when an output is unavailable. The preflight
`resolveForPlan` method returns current exact catalog metadata without
authorizing or invoking a capability.

The returned invocation ID is the execution row's unique internal ID; the
opaque `executionRef` remains the reference used by the execution service.
Results include status, timestamps, exact version/capability, bounded
structured errors, step statuses, opaque output references, and decision
references. Raw adapter outputs, private prompts, plans, credentials, policy
details, and arbitrary execution metadata are not returned by the invocation
service.

## Adapter and execution boundaries

The adapter type comes only from the catalog. The invocation service resolves
it through an injected trusted adapter registry and fails if the adapter is
not registered. In this milestone the catalog resolves only
`DETERMINISTIC_TEST`, and the test composition registers only the existing
`DeterministicAgentExecutionAdapter`. It runs explicit test scenarios; no
external action adapter or arbitrary code execution is available.

Execution budgets, deadlines, retries, approvals, output limits, cancellation,
and interrupted-execution reconciliation remain owned by
`AgentExecutionEngine`. Its request ceilings are unchanged. The invocation
service provides ordinary invocation, scoped output handoff, plan preflight,
owner-scoped history lookup, and cancellation delegation; it does not replace
engine authorization or output validation.

The multi-agent boundary pauses at `WAITING_FOR_APPROVAL` and starts no later
specialist. The existing engine's pending plan and approval context are
process-local, and this invocation interface does not yet expose a safe
resume result containing the validated output required by a dependent task.
The run therefore cannot resume after approval in this milestone; it may be
cancelled or reconciled as interrupted. See
[MULTI-AGENT-EXECUTION-ARCHITECTURE.md](./MULTI-AGENT-EXECUTION-ARCHITECTURE.md).

## Limitations and future integration points

- Only canonical user-owned catalog definitions are supported.
- An invocation can select one agent, one exact version, and one capability.
- Only deterministic test scenarios can execute; no production adapter exists.
- No invocation, catalog-management, or approval route/UI is exposed.
- No production authentication, provisioning, authorization-policy setup, or
  execution runtime is enabled.
- The test composition is not used by `createApp`; normal API traffic cannot
  invoke the engine through this work.

Any later production integration requires separately reviewed identity and
provisioning, adapter registration, policy/grant administration, deployment
controls, and database least-privilege verification. Restricted `aios` role
verification remains deferred.

See [AGENT-CATALOG-ARCHITECTURE.md](./AGENT-CATALOG-ARCHITECTURE.md),
[AGENT-EXECUTION-ENGINE.md](./AGENT-EXECUTION-ENGINE.md), and
[AUTHORIZATION-AND-POLICY-ENGINE.md](./AUTHORIZATION-AND-POLICY-ENGINE.md).
