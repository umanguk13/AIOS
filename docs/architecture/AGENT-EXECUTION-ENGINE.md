# Agent Execution Engine

## Scope and current status

The execution engine is an internal service foundation for validating and
running bounded agent plans. It is not constructed by `createApp`, has no
public API route, and is not enabled for ordinary API traffic. PROMPT-040's
internal invocation service can bind a persistent catalog snapshot to the
engine, but its composition is test-only. The only accepted adapter on that
path is deterministic and test-oriented; it does not invoke shell commands,
external applications, or irreversible operations.

## Responsibilities and boundaries

`AgentExecutionEngine` coordinates request validation, trusted principal and
resource resolution, policy evaluation, approvals, execution state, budgets,
cancellation, and recovery. It depends on:

- The registered Sequelize models for users, trusted authorization, executions,
  steps, events, and approval links.
- An injected `AgentRegistryLookup` for the original active agent/capability
  execution path, or a validated exact catalog snapshot supplied by the
  internal invocation service.
- A catalog-current guard for the invocation path, checked under the same
  transaction that creates the execution record.
- The trusted authorization composition and authentication-context registry
  for canonical identity, resource ownership, policy decisions, and approvals.
- An `AgentExecutionAdapter` for capability/input validation, execution,
  result validation, and cancellation.
- A logger for operational failures that are not safe to return as details.

The engine does not own catalog resolution, authentication-provider setup,
authorization policy, an execution route, or a production runtime adapter.
Callers must provide trusted dependencies explicitly. The invocation flow and
its version binding are described in
[AGENT-INVOCATION-ARCHITECTURE.md](./AGENT-INVOCATION-ARCHITECTURE.md).
The internal `SupervisorPlanningService` can return a structurally validated
`AgentPlan`, but it has no dependency on this engine and does not create an
execution. Its `READY_FOR_LATER_EXECUTION` result is not an execution token;
any later caller must independently resolve the current catalog snapshot and
repeat authorization. The planning result describes per-assignment input,
output, and duration budgets, typed dependency edges, and the bounded policy
of stopping the plan and skipping all remaining steps after a failure. Those
fields do not cause the execution engine to run the plan; its current
invocation path remains single-agent and single-capability. See
[SUPERVISOR-PLANNING-ARCHITECTURE.md](./SUPERVISOR-PLANNING-ARCHITECTURE.md).

PROMPT-042 adds a separate internal `MultiAgentExecutionService`. It persists
one parent run and per-task provenance, then submits each specialist task as a
single-agent invocation through `AgentInvocationService`; it never calls this
engine or an adapter directly. Before a run starts it checks the complete
bounded plan and current exact catalog bindings. Each invocation resolves its
binding again and the engine re-evaluates authorization immediately before
adapter execution. Specialist output handoffs are explicit top-level key
mappings, schema-validated by the engine, bounded by the run and capability
budgets, and held in memory only. They are not stored in parent records or
returned in the run summary.

## Execution request contract

Requests use schema version `1.0` and are validated by
`parseAgentExecutionRequest`. The contract contains:

- Request, agent, agent-version, and requested-capability identifiers.
- An `AgentPlan` with selected agent versions, ordered-by-dependency steps,
  capability IDs, inputs, and optional resource references.
- Optional conversation and task references.
- An idempotency key, UTC deadline, and execution budget.
- Optional JSON metadata, limited to 4 KiB and rejected when it contains
  sensitive-key names.

Unknown top-level request and budget properties are rejected. The complete
serialized request is limited to 96,000 bytes. The original registry path
verifies that the requested agent and capability are active and match the
plan. The catalog invocation path instead requires an exact active
owner-scoped version/capability resolution and rechecks that snapshot
transactionally at execution creation. Both paths validate plan structure,
resolve referenced resources through the trusted resolver, and verify that
non-agent resources belong to the authenticated principal. Inputs and
capability definitions are validated by the adapter before an execution is
created.

## State machines

Execution states are:

`CREATED`, `VALIDATING`, `AUTHORIZATION_PENDING`, `APPROVAL_REQUIRED`, `READY`,
`RUNNING`, `PAUSED`, `CANCELLING`, `CANCELLED`, `COMPLETED`, `FAILED`, and
`EXPIRED`.

The normal path is creation, validation, authorization, readiness, running,
then completion. Authorization may pause the request for approval; after an
approval decision the engine rechecks authorization before continuing.
Cancellation, validation/authorization/adapter failures, and deadlines lead to
terminal cancellation, failure, or expiry. Terminal states do not transition
again. The allowed execution transitions are declared in
`EXECUTION_TRANSITIONS`.

Step states are:

`PENDING`, `VALIDATING`, `AUTHORIZATION_PENDING`, `APPROVAL_REQUIRED`, `READY`,
`RUNNING`, `COMPLETED`, `FAILED`, `SKIPPED`, `CANCELLED`, and `EXPIRED`.

Each step is processed in dependency order. A failed or incomplete dependency
causes remaining work to be skipped; a step reaches a terminal state when it
completes, fails, is cancelled, is skipped, or expires. The allowed transitions
are declared in `STEP_TRANSITIONS`.

## Per-step authorization and approvals

For each step, the engine:

1. Rechecks that the selected agent version and capability remain active.
2. Evaluates `agent.execute` for that agent and each permission required by the
   capability against the applicable canonical resource references.
3. Treats deny and indeterminate decisions as non-allow outcomes. If policy
   requires approval, it persists a trusted authorization approval and an
   execution-to-approval link, then waits.
4. On resumption, validates the approval against its exact action, resource,
   permission, agent, expiry, and intended use. The requester cannot approve
   their own request; the approval service validates the approver separately.
5. Re-evaluates authorization immediately before adapter invocation. A
   retry also requires a fresh authorization decision.

The engine retains the server-side authentication context while the execution
is pending, subject to the existing context registry's expiry and release
rules. Caller-supplied ownership or permission claims are not trusted.

## Adapter interface

`AgentExecutionAdapter` exposes:

- `validateCapability(agentId, capability)`
- `validateInput(agentId, capability, input)`
- `execute({ executionRef, stepId, agentId, capabilityId, input, signal, deadline })`
- `validateResult(capability, result)`
- `cancel(executionRef, stepId)`

The engine enforces the declared capability output schema through response
validation, JSON result constraints, and output-size checks. The only adapter
implemented in this foundation is `DeterministicAgentExecutionAdapter`, which
uses explicit test scenarios. The catalog invocation path rejects any other
adapter instance. No production or unrestricted tool adapter is provided.

## Persistence model

Migration `20261116000001-agent-execution.ts` creates:

- `agent_executions`: requester, agent/capability identity, state, idempotency
  fingerprint, sanitized plan snapshot, budget, deadline, and timestamps.
- `agent_execution_steps`: per-step identity, state, opaque input/output
  references, authorization-decision reference, retry count, and output size.
- `agent_execution_events`: append-only lifecycle and recovery events.
- `agent_execution_approvals`: links to the trusted authorization approvals.

Foreign keys, check constraints, and indexes enforce the expected relationships,
states, bounded values, and owner/idempotency uniqueness. A database trigger
rejects updates and deletes to execution lifecycle events.

The persisted plan snapshot includes plan and agent identifiers, dependencies,
permissions, and resource references, but excludes the objective and step
inputs. Input and output payloads are not written to these execution tables;
their references are opaque UUIDs. Outputs are available in the in-memory
result while the current process has them, not from a later persisted replay.

## Idempotency and concurrency

The engine fingerprints the canonical complete request with SHA-256. A unique
constraint on requester principal plus idempotency key makes a same-request
replay return the existing execution and a changed request conflict. The
invocation service checks this owner-scoped replay before resolving the current
catalog state, so a replay can retrieve an existing execution after version
deactivation; a new request still requires an active exact version.
Execution creation and lifecycle updates use database transactions and row
locks. In the invocation path, catalog definition/version locks and snapshot
checks serialize new execution creation against catalog deactivation. A
per-principal active-execution limit is enforced before creation; the default
maximum is two.

Approval transitions are serialized by the trusted authorization service.
Concurrent approval attempts cannot both successfully transition the same
pending approval.

## Budgets and limits

Requests may choose lower limits but cannot raise these code-level ceilings:

| Limit | Maximum |
|---|---:|
| Steps per execution | 20 |
| Execution duration | 120,000 ms |
| Retries per step | 1 |
| Aggregate input bytes | 32,768 |
| Aggregate output bytes | 32,768 |
| Execution units | 32 |
| Concurrent executions per principal | 2 |

An individual step's timeout is bounded by both its capability timeout and the
execution deadline. Execution units are consumed for adapter attempts,
including retries. The request contract also bounds metadata to 4 KiB and the
serialized request to 96,000 bytes. These limits are constants enforced by the
engine, not deployment settings.

## Failure, retry, timeout, and cancellation

Structured `AgentExecutionError` codes represent validation, authorization,
ownership, idempotency, limit, transition, timeout, cancellation, recovery, and
adapter failures. Unexpected adapter errors are logged with a bounded
diagnostic reference and do not expose arbitrary exception details as an
execution result.

Only adapter failures explicitly marked both retryable and idempotent may be
retried, and only within the request retry budget and before its deadline. Each
attempt consumes an execution unit and is reauthorized. A timeout or
cancellation asks the adapter to stop; if it cannot confirm that operation has
stopped, the engine fails the execution as recovery-uncertain rather than
assuming that work is safe to replay. Output-size overages fail the execution.

Cancellation of an in-progress adapter operation uses an abort signal and the
adapter's cancellation result. Pending approval cancellation is requested
through trusted authorization. Unconfirmed cancellation is not reported as a
confirmed cancellation.

## Interrupted-execution reconciliation

`reconcileInterruptedExecutions` scans a bounded batch of nonterminal persisted
executions and locks each row before updating it. It marks pending steps
skipped, other active steps failed with `EXECUTION_RECOVERY_UNCERTAIN`, and the
execution failed. It does not replay adapter work. The default batch size is
500 and the accepted range is 1–500.

Pending plans, retained authentication contexts, and temporary approved tokens
are process-local. Consequently, an execution waiting for approval cannot be
resumed after process state is lost; reconciliation fails it instead. Durable
cross-process resumption is not implemented.

The multi-agent service preserves an approval-required child state as
`WAITING_FOR_APPROVAL` and stops all later steps. Because this invocation
boundary does not expose a safe resume operation that recovers validated
outputs for dependent steps, a multi-agent run does not resume after approval
in this milestone. Parent-run reconciliation marks it `INTERRUPTED` without
replay; see
[MULTI-AGENT-EXECUTION-ARCHITECTURE.md](./MULTI-AGENT-EXECUTION-ARCHITECTURE.md).

## Security boundaries

- The engine has no public route and is not composed into the normal API app;
  the catalog invocation composition is test-only.
- Principal identity, resource ownership, policy, and approval decisions come
  from trusted server-side services, not request claims.
- Authorization is fail-closed and repeated before each capability invocation.
- Persistent execution data excludes step input/output payloads and plan
  objectives; lifecycle event rows are protected by a database trigger.
- The only provided adapter is deterministic test code. No shell, browser,
  filesystem, or general-purpose external-tool capability is implemented.
- Database permissions, trusted production agent-catalog provisioning,
  production identity, deployment controls, and an approved production adapter
  require separate review and verification.

## Limitations and future integration points

The repository has a persistent internal agent catalog and test-only
catalog-to-engine invocation, but lacks a production invocation/runtime
composition, production authentication and catalog provisioning, durable
approval resumption after restart, distributed concurrency coordination, and a
production adapter. These are future integration points, not currently
available capabilities. Any such integration must retain the bounded request
contract, trusted per-step authorization, scoped database access, cancellation
semantics, and explicit deployment review.
