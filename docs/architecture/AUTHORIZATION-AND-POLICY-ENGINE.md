# Authorization and Policy Engine

## Purpose and current boundary

The API has an internal, versioned authorization evaluator and a trusted
asynchronous composition at `services/api/src/services/authorization/`. The
composition resolves authenticated request contexts and canonical resources,
loads policy/grant snapshots from PostgreSQL, persists approval state, and
writes privacy-limited audit events. It does not add public authorization
endpoints, management UI, or an execution runtime.

The existing authentication layer establishes a user identity from an injected
`AuthenticationService`. `authentication.middleware.ts` copies that identity
into request context. The current authentication contract contains user ID,
provider, and subject; it does not issue granular permissions. Development
header authentication is disabled in production, and the default configured
service rejects requests when no supported identity provider is configured.
Existing conversation and knowledge services perform their own user/owner
checks. Those checks remain in place; the new engine is not wired into normal
API routes.

`TrustedAuthenticationContextRegistry` issues short-lived, server-generated
references only after the injected authentication service succeeds. The
composed principal resolver requires an active canonical user row. The
resource resolver derives ownership from database rows for conversations,
tasks, ready knowledge documents, and approvals; registered agents can be
resolved only through an injected trusted catalog. Unsupported or unavailable
resource types fail closed. No default policies or grants are created. The
configured authentication service still rejects requests unless a supported
identity provider is injected; development-header authentication remains
disabled in production.

## Trust boundary and evaluation flow

```mermaid
sequenceDiagram
    participant Caller
    participant Platform as Trusted platform composition
    participant Auth as AuthorizationService
    participant Identity as Principal resolver
    participant Resource as Resource/ownership resolver
    participant Policy as PostgreSQL policy and grant snapshots
    participant Audit as Audit sink

    Caller->>Platform: Request plus authenticated middleware context
    Platform->>Auth: Action, resource reference, permission, trusted context ref
    Auth->>Identity: Resolve context and active canonical user
    Identity-->>Auth: Canonical principal or no identity
    Auth->>Resource: Resolve type and ID
    Resource-->>Auth: Canonical ownership, app, tenant, sensitivity
    Auth->>Policy: Read validated policies and grants
    Policy-->>Auth: Bounded declarative records
    Auth->>Auth: Deny precedence, scope, conditions, grant expiry
    Auth->>Audit: Fixed-field decision record
    Auth-->>Platform: Structured ALLOW / DENY / REQUIRES_APPROVAL / INDETERMINATE
```

The request contains only resource type and ID. Caller-supplied owner,
application, tenant, role, or permission claims are not part of the accepted
decision request. Principal data comes from `AuthorizationPrincipalResolver`;
canonical resource owner, application, tenant, and sensitivity come from
`AuthorizationResourceResolver`. A resolver must authenticate its own data
source and must not echo caller claims as trusted facts.

## Principal and resource model

`AuthorizationPrincipal` is contract-versioned and identifies a principal ID,
principal type (`USER`, `SYSTEM`, `SERVICE`, or `AGENT`), authenticated identity
reference, application scope, optional tenant reference, and the authentication
context reference that was resolved. A mismatch or incomplete identity returns
`INDETERMINATE`; it never becomes an allow.

`AuthorizationResource` is contract-versioned and identifies a resource type
and ID plus canonical owner principal, application scope, tenant reference, and
sensitivity. Resource references are limited to known types (conversation,
knowledge document, file, agent, skill, workflow, task, browser, terminal, and
approval). Unknown or unresolved resources are denied.

## Permissions, policies, and grants

Permission identifiers are a finite registry with a version, description,
resource type, action, and applicable scopes. Unknown permission identifiers,
resource/action mismatches, and unknown actions are denied. Agent permission
declarations remain declarations only.

Policies are validated records, not executable JavaScript. They contain a
version, status, effect, applicable principal/resource/action/permission sets,
scope target, deterministic priority, optional approval requirement, and a
bounded list of supported conditions. Conditions can check owner equality,
tenant/application equality, principal type, or a sensitivity ceiling.
Unknown conditions or malformed policies fail closed.

Grants are separate, principal-bound, optionally agent-bound, permission/action
and resource-bound records with explicit scopes and expiry timestamps. An
allow requires both a matching allow policy and an unexpired matching grant.
When evaluating an agent, the grant's `agentId` must match exactly; a user's
general grant, a supervisor's grant, or an agent's declared permissions cannot
be inherited by another agent.

Rules, in order of safety:

1. Invalid or incomplete trusted context never allows.
2. Explicit matching deny takes precedence over every allow.
3. Missing policy or grant means deny.
4. Unknown action, permission, or resource means deny.
5. Invalid policy/grant data means deny.
6. Expired grants mean deny.
7. Unsupported scope expansion means deny.
8. Policy evaluation/provider failure or the evaluation budget being exceeded
   returns `INDETERMINATE`, which is not allowed.
9. A matching policy requiring approval returns `REQUIRES_APPROVAL`, never
   `ALLOW`.

Policies and grants are read as bounded PostgreSQL snapshots within a
transaction. Database statements have a fixed timeout; policy/grant counts
remain capped (500 policies, 1,000 grants), and the evaluator retains its
synchronous CPU budget. Agent evaluation remains bounded to 20 resource
references and 32 requested permissions.

## Scope and ownership

The engine supports `SELF`, `RESOURCE`, `APPLICATION`, `TENANT`, and `SYSTEM`.
Each policy and grant carries one explicit scope; the evaluator does not widen
it:

- `SELF` requires the canonical resource owner to equal the principal.
- `RESOURCE` requires the policy/grant to name that exact resource ID.
- `APPLICATION` requires an exact application-scope match.
- `TENANT` requires an explicit matching tenant on principal, resource, and
  policy/grant.
- `SYSTEM` requires a `SYSTEM` principal.

The permission registry limits which scopes each permission can use. The
contract leaves room for future tenants but does not implement tenant
administration or make resources globally visible.

## Decision and audit contracts

Every `AuthorizationDecision` has a unique ID, allowed flag, outcome, canonical
principal reference where resolved, action, resource reference, policy
references, fixed reason codes, evaluation time, optional grant expiry, and
approval-required flag. Internal policy expressions and dependency exception
details are not exposed.

`AuthorizationAuditRecord` contains only decision/principal references,
action, resource reference, policy IDs, outcome, fixed reason codes, timestamp,
and a bounded correlation reference. It never includes credentials, prompts,
conversation bodies, document content, or model output.

If audit recording fails for a would-be allow or approval-required result, the
returned decision becomes `INDETERMINATE` with `AUDIT_UNAVAILABLE`. A denied
decision remains denied. No audit error can turn a denial into an allow.
The trusted composition writes fixed-field audit records transactionally. A
database trigger blocks update and deletion until the configured retention
expires; `AUTHORIZATION_AUDIT_RETENTION_DAYS` defaults to 365 and is capped at
3650. Updates are always rejected; deletion is permitted only after expiry.
An audit write failure converts a would-be allow or approval-required result
to `INDETERMINATE`.

## Agent integration

`authorization.agent.ts` provides activation and request adapters for the
PROMPT-035 `InMemoryAgentRegistry` and validators. These adapters obtain the
trusted authentication context from an injected server-side callback and
ignore the legacy request's caller-supplied `authorizationContextRef`.
Registered capability declarations are still checked by PROMPT-035; a request
or plan is authorized against its capability permissions and referenced
resources through the service.

Agent request evaluation also requires the agent-specific `agent.execute`
permission. Each plan step is evaluated independently with its own agent ID
and resource references. The service does not treat the supervisor as an
authorization principal for specialists. Missing resource references for a
capability permission fail closed. These authorization adapters do not execute
requests or invoke tools; the separate PROMPT-038 engine consumes their
trusted decisions.

The existing registry and validator interfaces remain synchronous and use
boolean adapter results for compatibility. A separate asynchronous adapter
uses the persisted trusted composition and replaces caller-supplied context
references. The service exposes structured decisions. The process-local agent
registry is not enabled by `createApp`. PROMPT-038 adds an internal bounded
execution engine that evaluates `agent.execute` and capability permissions
through this composition before each adapter invocation. PROMPT-040 adds an
internal invocation service that resolves an owner-scoped persistent catalog
snapshot and delegates to that engine. Neither service is wired into
`createApp` or public routes, so normal application agent execution remains
disabled.

The internal supervisor planner evaluates each resolved specialist assignment
through `TrustedAuthorizationComposition.evaluateAgentRequest`, using the
specialist's exact declared permissions, trusted context, and validated
resources. It preserves allow, deny, approval-required, and indeterminate
outcomes; it does not create approval records or turn approval into allow.
Planning is not an authorization grant and does not authorize a later
execution, which must re-evaluate current policy. Identity, resource,
catalog, and authorization-provider failures cannot produce a ready plan and
are returned as indeterminate planning outcomes. See
[SUPERVISOR-PLANNING-ARCHITECTURE.md](./SUPERVISOR-PLANNING-ARCHITECTURE.md).

## Approval boundary

`AuthorizationApproval` is a validated internal contract for pending,
approved, rejected, expired, and cancelled approval records. An approval binds
the requester, optional task/agent, action, one exact resource, resource scope,
requested permissions, reason, creation/expiry, approver, and decision time.
Rows are stored internally. Transitions lock the pending row and re-evaluate
the approver's separate `approval.approve` policy/grant within the transaction.
Approved/rejected records require an approver distinct from the requester; an
`AGENT` principal cannot approve.

`validateApproval` validates the record and, when supplied, checks the exact
intended action, resource, permission set, and agent binding. Pending/rejected
approvals do not authorize actions. Even an approved record is not a permanent
grant or execution token: the eventual action must be fully re-evaluated. There
is no approval endpoint, automatic approval, or approval dashboard. Callers
must load and validate stored approvals through the trusted composition;
caller-created `APPROVED` objects are not trusted.

The internal execution engine links an approval to one step, permission, and
resource. It validates the exact intended use and current expiry before
resuming, then re-evaluates authorization immediately before the adapter call.
Cancellation attempts to transition linked pending approvals to `CANCELLED`
using the requester's trusted context and the separate `approval.cancel`
permission. If that transition is not authorized, the engine records a safe
warning and does not treat the pending approval as execution authority.

## Persistence and API boundaries

Policies, grants, approvals, and audit events are persisted by the
`20261115000001-trusted-authorization.ts` migration. Policy/grant mutation and
approval transitions are internal service operations with no public
administration endpoint. Grants have explicit expiry and revocation metadata;
approvals use transaction-locked state transitions; audit events are
privacy-limited and append-only until retention expiry. Principals are resolved
from the authenticated context registry and canonical user rows rather than a
separate principal table. The agent registry remains process-local.

PROMPT-039 adds an internal persistent agent catalog. Its resolver supplies
canonical owner data for `AGENT` resources from catalog rows and participates
in the caller's transaction. Catalog lifecycle mutations require the existing
`agent.activate` permission and are owner-scoped; declared permissions remain
declarations and no grants are automatically provisioned. Catalog resolution
does not authorize execution. PROMPT-040's internal `AgentInvocationService`
resolves one exact active version and capability, then the execution engine
authorizes each step and rechecks authorization before adapter calls. The
engine also locks and verifies the catalog snapshot in the execution-creation
transaction to serialize with deactivation. This invocation composition is
test-only and has no public route or normal application wiring. See
[AGENT-CATALOG-ARCHITECTURE.md](./AGENT-CATALOG-ARCHITECTURE.md) and
[AGENT-INVOCATION-ARCHITECTURE.md](./AGENT-INVOCATION-ARCHITECTURE.md).

PROMPT-042's internal multi-agent execution boundary does not trust the
planner's saved authorization outcomes. It revalidates the plan owner,
resources, and exact catalog bindings before the run, then dispatches each
specialist separately through `AgentInvocationService`, which performs fresh
authorization and the engine's final pre-adapter recheck. An approval-required
child pauses the parent and prevents later steps; the parent does not invent an
approval or resume from a client-supplied approval claim. Since process-local
approval continuation cannot safely return the validated outputs needed by
dependent steps, such a parent run remains paused until cancelled or
interrupted during recovery. See
[MULTI-AGENT-EXECUTION-ARCHITECTURE.md](./MULTI-AGENT-EXECUTION-ARCHITECTURE.md).

PROMPT-038 persists bounded execution, step, event, and approval-link records
in a separate migration. PROMPT-040 uses these same records for catalog-backed
invocation; it adds no invocation table. Stored plans omit objective and step
input payloads; only opaque input/output references and a SHA-256 request
fingerprint are persisted. The fingerprint prevents changed content from
replaying under the same owner/idempotency key without retaining the request
body. Execution events contain fixed lifecycle fields and are protected
against update/delete.

Before production use, AIOS must provide and verify:

- a production authentication service; the current default rejects identity;
- canonical resolution for additional resources such as files, workflows, and
  tools before those types are used;
- a controlled internal process for policy/grant changes, since there is no
  public administration API;
- operational scheduling for expired-approval transitions and retention
  pruning;
- API/orchestrator integration that re-evaluates authorization immediately
  before each side effect.

The application exposes the composition internally but existing API routes
continue to rely on their current authentication and ownership checks. The
authorization schema starts with no default policies or grants, so absence of
explicitly installed records denies access.

## Threats and mitigations

| Threat | Mitigation |
| --- | --- |
| Forged caller identity, role, owner, or tenant | Resolve principal and resource ownership through injected trusted dependencies; decision input accepts only resource type/ID and context reference. |
| Unknown action/resource or permission escalation | Finite action/resource/permission allowlists; exact registry-to-resource/action matching. |
| Allow/deny conflict | Explicit matching deny overrides all allow policies. |
| Stale or broad grants | Grant expiry and exact resource/application/tenant scope matching. |
| Arbitrary policy code | Closed policy and condition schemas; no expression evaluator or user-supplied code. |
| Agent or model self-declaration | Agent permissions come from registered capability contracts; trusted service evaluates each permission; model output never grants. |
| Supervisor-to-specialist escalation | Agent-bound grants match exact agent ID; every plan step is evaluated separately. |
| Approval replay or self-approval | Approval is bound to intended request fields; agent/self approvers denied; execution always re-evaluates; approval is not a grant. |
| Policy provider failure or timeout | Bounded snapshots and evaluation limits; failures/timeouts return non-allow decisions. |
| Audit outage or sensitive logging | No payloads/secrets in records; audit failure converts would-be allow to indeterminate. |

## Current limitations and readiness

This is a trusted internal authorization composition, not a production
authorization deployment. Production identity is not configured by default,
the composition is available to internal services but the agent catalog,
invocation, and execution services are not wired into existing API routes or
domain services, and no policy/grant administration API exists. The
PROMPT-035 process-local registry remains separate from the persistent
catalog. Existing conversation and knowledge ownership checks remain
unchanged. Authorization must be re-evaluated immediately before any future
side effect.

PROMPT-027R remains parked pending native pgvector infrastructure. This work
does not add pgvector or a vector fallback and does not enable a production
agent execution runtime.
