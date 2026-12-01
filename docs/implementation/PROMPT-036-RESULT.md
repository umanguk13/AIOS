# PROMPT-036 — Agent Authorization & Policy Evaluation Foundation

## Final status: PASS

The internal authorization decision service and fail-closed PROMPT-035
integration adapters are implemented and covered by deterministic tests. PASS
applies to this reusable foundation only. It is **not production-ready**: no
production identity, resource ownership, policy/grant, or audit providers are
composed or enabled.

## Repository discovery

- `services/api/src/middleware/authentication.middleware.ts` sets request
  identity only after the injected authentication service resolves it.
- `services/api/src/services/authentication/authentication.types.ts` defines
  identity as user ID, provider, and subject. There is no fine-grained
  permission evaluator. The configured service rejects requests unless the
  non-production development-header option is enabled.
- PROMPT-035 contracts and the process-local `InMemoryAgentRegistry` are under
  `services/api/src/services/agents/`. Activation and request/plan validation
  already depended on injected boolean authorizers; no public agent path or
  execution runtime exists.
- `services/api/src/services/orchestrator/capability-router.ts` applies
  deterministic capability routing, not general resource authorization.
- Existing conversation and knowledge services perform scoped ownership
  checks through their repositories. These checks remain unchanged.
- API errors use `AppError`; API tests use Node's test runner. PostgreSQL
  persistence uses Sequelize migrations, but the authorization foundation
  does not need persistence at this stage.

## Changed files

- `services/api/src/services/authorization/authorization.service.ts` —
  versioned principal/resource/permission/policy/grant/decision/approval/audit
  contracts and deterministic fail-closed evaluator.
- `services/api/src/services/authorization/authorization.agent.ts` — trusted
  context adapters for activation and request/plan authorization.
- `services/api/src/services/authorization/authorization.service.test.ts` —
  focused authorization, integration, approval, timeout, scope, and audit
  security tests.
- `services/api/src/services/agents/agent.contract.ts` — extended agent
  permission identifiers and bounded resource references for plan steps; old
  boolean authorizer contracts remain compatible.
- `docs/architecture/AUTHORIZATION-AND-POLICY-ENGINE.md` — architecture,
  trust boundary, evaluation, scope, audit, approvals, threats, and limits.
- `docs/architecture/AGENT-ARCHITECTURE.md` — links the current authorization
  foundation and states the production composition boundary.
- `docs/implementation/PROMPT-036-RESULT.md` — this result.

## Architecture decisions

- Authorization is an internal API-service foundation. No route, frontend,
  dependency, database model, migration, or provider was added.
- Principal identity and resource ownership are resolved through required
  injected trusted dependencies. Caller-supplied identity/role/owner claims
  are rejected or ignored by the agent adapters.
- The engine consumes bounded synchronous policy/grant snapshots and uses
  fixed declarative conditions, not arbitrary policy code. It enforces
  cardinality limits and an evaluation budget.
- Policies, grants, audit events, approvals, and agent registration remain
  process-local or externally injected; no persistence was added merely to
  enlarge the milestone.
- Agent adapters require a trusted server-side context callback. Request
  `authorizationContextRef` values are not trusted as identity evidence.
- The PROMPT-035 synchronous validator and registry contracts remain
  compatible. New adapters project structured decisions to their existing
  boolean authorization boundary; the service's direct API returns the full
  structured decision.

## Implemented contracts and evaluation

- `AuthorizationPrincipal` and `AuthorizationResource` are versioned and
  runtime-validated. The resource resolver supplies canonical owner,
  application, tenant, and sensitivity data.
- Actions, resource types, and permissions use frozen allowlists. Permission
  definitions declare a version, description, resource/action, and applicable
  scopes.
- Policies have validated status/effect, applicable principal/resource/action/
  permission sets, scope targets, priority, approval flag, and a bounded set
  of deterministic conditions. Unknown conditions and malformed policy or
  grant records fail closed.
- A request is allowed only with a matching allow policy and an unexpired,
  matching grant. An explicit matching deny takes precedence. Missing
  permissions, unknown actions/resources, expired grants, and scope mismatches
  deny. Dependency failures or exceeded evaluation budget return
  `INDETERMINATE`.
- The supported scopes are `SELF`, `RESOURCE`, `APPLICATION`, `TENANT`, and
  `SYSTEM`; the evaluator does not widen scope.
- Approval-required policies return `REQUIRES_APPROVAL`, never `ALLOW`.
- Audit contains only fixed reason codes and references. Audit failure changes
  a would-be allow/approval result to `INDETERMINATE`; it cannot grant access.

## Agent integration

- Activation can use the trusted activation adapter and the `agent.activate`
  permission.
- Requests require agent-specific `agent.execute` authorization and evaluate
  registered capability permissions against each resolved resource reference.
- Plans evaluate each agent step independently. Grants must bind the exact
  agent ID, so a supervisor's grant or another agent's grant is not inherited.
- PROMPT-035 still validates agent status, capability declaration, plan shape,
  and permission equality. Missing resource references for a requested
  resource permission fail closed.
- There is no agent execution, tool invocation, public registration path, or
  autonomous loop.

## Approval and audit boundaries

The approval contract validates status, requester, action, resource,
permission/action consistency, creation/expiry, approver, and decision time.
Approval must be distinct from the requester; an agent cannot approve. An
approved record is checked against trusted approver identity and a separate
`approval.approve` decision. When intended-use details are supplied, every
bound field must match. An approval is not a permission grant; the eventual
action must be re-evaluated. No automatic approval, persistent approval store,
or endpoint was introduced.

Audit records exclude credentials, prompts, conversation bodies, document
content, and model output. A failed audit sink cannot convert a denial into an
allow and prevents a would-be allow from being returned as allowed.

## Security tests

Eight focused authorization tests pass. Coverage includes trusted/missing
identity, caller-supplied owner rejection, owner and scope checks, allow/deny
precedence, missing/unknown/expired permissions, invalid conditions/scope,
provider failure, evaluation timeout, required approval, audit privacy/failure,
agent-specific grants, activation/request/plan adapters, and approval expiry,
self-approval, unauthorized approver, and intended-use mismatch.

## Regression and build results

- `npm --workspace @aios/api run typecheck` — passed.
- `npm run typecheck` — passed (shared types, config, and API).
- `npm --workspace @aios/api run test:unit` — **227 tests total; 223 passed,
  4 skipped, 0 failed**. The four skipped tests are reported as skipped, not
  passed. The run includes PROMPT-035 agent contracts and existing task
  understanding/orchestrator regressions.
- `npx tsx --test services\api\src\services\authorization\authorization.service.test.ts`
  — **8 passed, 0 skipped, 0 failed**.
- `npm run lint` — passed; the repository lint script builds the Angular web
  app in development configuration.
- Database integration tests — not run; this change adds no migrations or
  database persistence.
- No live provider or external network calls were made.

## Database/configuration changes

None. No Sequelize migration, model, environment setting, or new dependency was
added. The registry remains process-local; policy, grant, ownership, identity,
approval, and audit implementations are injected and have no production
storage/provider in this milestone.

## Known limitations and production readiness

- The authentication service currently provides identity only. No verified
  production principal-context resolver is composed.
- No canonical production resource/ownership resolver, policy/grant source, or
  privacy-safe audit sink is composed.
- Policy/grant/identity/resource/audit dependencies are synchronous
  process-local snapshot ports. Their implementations must remain bounded;
  synchronous JavaScript cannot interrupt a dependency that blocks the event
  loop.
- The authorization service is not wired into API routes or the existing
  orchestrator. Any future side effect must use trusted platform composition
  and re-evaluate authorization immediately before execution.
- Approvals have no persistent trusted store; caller-created approval objects
  must not be accepted as stored approvals.

These limitations prevent a production-readiness claim but do not prevent
using the implemented, tested internal decision foundation as the next
integration boundary.

PROMPT-027R remains parked pending native pgvector infrastructure. No
pgvector or JSONB vector fallback was introduced. No agent execution runtime
was added.

## Stop gate

Changed code and documentation were inspected. Typechecks, the focused
authorization tests, the complete API unit/regression suite, and the repository
lint/build check passed. Deny-by-default, escalation boundaries, approval
binding, and audit privacy are verified. No migration safety review was
required. Stop at PROMPT-036; do not start PROMPT-037.
