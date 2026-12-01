# Controlled Multi-Agent Execution Architecture

## Purpose and boundary

`MultiAgentExecutionService` executes a bounded, already-planned sequence of
specialist tasks. It is an internal service only: it adds no public route,
production application wiring, autonomous worker, recursive delegation, or
parallel specialist execution. Every specialist invocation is re-resolved and
dispatched through `AgentInvocationService`; this service never calls
`AgentExecutionEngine` or an adapter directly.

The supervisor planning result is a bounded plan object, not an authorization
token. The execution service checks its schema and exact task/assignment
bindings, re-resolves all exact catalog versions, validates resource ownership
and output handoffs, then invokes each specialist sequentially. The invocation
service and execution engine remain responsible for current authorization,
approval creation, input/output schema validation, and the final authorization
check immediately before the adapter call.

## Interfaces and extension points

- `MultiAgentExecutionRequest` carries a caller-known run UUID, request and
  idempotency references, explicit plan version, a ready
  `SupervisorPlanningResult`, trusted resource references, an absolute
  deadline, and caller limits bounded by the platform ceilings. Trusted
  authentication context is a separate service argument.
- `MultiAgentExecutionService.execute` validates the complete bounded plan
  before creating a run. It persists run/step lifecycle metadata and invokes
  one task at a time through `AgentInvocationService`.
- `AgentInvocationService.resolveForPlan` exposes exact current catalog
  metadata for plan preflight without authorizing or executing it.
  `AgentInvocationService.invokeWithOutputs` uses the ordinary invocation
  path and returns validated output values only to the current in-process
  caller; the standard `invoke` result remains output-free.
- `SpecialistOutputHandoff` explicitly maps one required top-level output key
  from a direct dependency to one previously absent top-level input key. The
  source output has already passed the catalog capability's output schema and
  size limit; the resulting target input is checked again by normal invocation
  validation. Values are held only in memory and never included in the run
  result or persisted.

Only exact active user-owned `SPECIALIST` catalog entries with the currently
supported `DETERMINISTIC_TEST` adapter can pass preflight. Preflight metadata
does not authorize an invocation: each call resolves the catalog again and
the execution engine evaluates current policy and grants. Unknown fields,
unsupported plan versions, stale assignments, cycles, non-direct handoffs,
unowned resources, malformed inputs, and budget overages fail closed before
execution.

## Lifecycle, idempotency, and recovery

Run states are `PENDING`, `RUNNING`, `CANCELLING`, `WAITING_FOR_APPROVAL`,
`COMPLETED`, `PARTIALLY_COMPLETED`, `FAILED`, `CANCELLED`,
`BUDGET_EXCEEDED`, and `INTERRUPTED`. Steps are persisted as
`PENDING`, `RUNNING`, `WAITING_FOR_APPROVAL`, `COMPLETED`, `FAILED`,
`SKIPPED`, or `CANCELLED`. State changes and fixed-field append-only events
are committed transactionally. A failed step stops the run and skips remaining
steps; completed earlier steps remain visible in the bounded status result.

The run row has a unique owner/idempotency key and a fingerprint of the
complete normalized request. An identical duplicate returns the existing
status and never starts another execution; changed content with that key is a
conflict. A step is marked `RUNNING` before its invocation. A process restart
does not replay it: bounded reconciliation marks nonterminal runs
`INTERRUPTED`, with active steps failed and pending steps skipped. Completed
child invocation history remains in the existing execution tables.

Cancellation is explicit and takes effect at a safe step boundary. Before a
step starts, cancellation prevents that invocation. During an invocation, the
run records a cancellation request and waits for the bounded child invocation
to return; it does not claim that an in-flight side effect was cancelled.
Cancellation of a paused child is delegated to `AgentInvocationService`.
Unconfirmed cancellation remains unconfirmed.

## Approval behavior

The existing engine may return `APPROVAL_REQUIRED` and create trusted
step-scoped approval records. The multi-agent run then enters
`WAITING_FOR_APPROVAL`, records the child invocation reference, and executes no
later step. The current approval context and prepared plan are process-local;
the invocation boundary does not yet expose a safe resume operation that
returns the validated output needed for downstream handoffs. Therefore this
milestone does not resume a multi-agent run after approval. It does not infer
approval from the planning result or invent an approval bypass. Such a run may
be cancelled; after process restart it is reconciled as `INTERRUPTED`.

## Persistence and data handling

The multi-agent migration adds owner-scoped run rows, per-step provenance and
status rows, and immutable lifecycle events. Records retain only identifiers,
exact agent/version/capability bindings, dependencies, invocation and
authorization references, byte counts, fixed state/error codes, budgets, and
timestamps. The request fingerprint is a SHA-256 digest. Raw objectives,
prompts, inputs, outputs, and authentication contexts are not persisted.
Validated output values are ephemeral to the current execution call.

No background scheduler, retry loop, exactly-once guarantee, cross-process
approval continuation, or public run/history API is provided. A status lookup,
cancellation, and recovery operation remain internal service methods scoped
to the canonical owner.

## Security boundaries and limitations

- A planning result's prior authorization outcomes are informational only.
- Current catalog records, canonical principal, and resource ownership are
  revalidated; each specialist authorization is re-evaluated at invocation.
- A specialist receives only its declared base input and explicitly mapped,
  bounded outputs from direct dependencies; private prompts and unselected
  output fields are not handed off.
- Failure, cancellation, approval, budget exhaustion, and interruption stop
  later work. No automatic replay occurs when the outcome may be uncertain.
- The test composition is not wired into the production application, and no
  external action adapter is available.

See [SUPERVISOR-PLANNING-ARCHITECTURE.md](./SUPERVISOR-PLANNING-ARCHITECTURE.md),
[AGENT-INVOCATION-ARCHITECTURE.md](./AGENT-INVOCATION-ARCHITECTURE.md),
[AGENT-EXECUTION-ENGINE.md](./AGENT-EXECUTION-ENGINE.md),
[AUTHORIZATION-AND-POLICY-ENGINE.md](./AUTHORIZATION-AND-POLICY-ENGINE.md),
and [DATABASE-ARCHITECTURE.md](../database/DATABASE-ARCHITECTURE.md).
