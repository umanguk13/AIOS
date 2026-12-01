# PROMPT-041 — Supervisor Planning Foundation Result

## Final status: PASS — scoped internal planning milestone

PROMPT-041 provides a bounded, deterministic planning result for later
review. It does not execute agents, create approval records or permission
grants, add public routes, or wire planning into `createApp`.

## Repository inspection findings

- The existing `AgentPlan`, agent contracts, and plan-structure validator are
  under `services/api/src/services/agents/agent.contract.ts`.
- `AgentCatalogService` is the persistent PostgreSQL catalog boundary. Its
  owner-scoped listing, exact version/capability resolution, and transactional
  current-snapshot check provide the trusted specialist-resolution path.
- `TrustedAuthorizationComposition` resolves the server-issued authentication
  context, canonical principal, and resource ownership, then evaluates
  per-agent permissions. Capability declarations are not grants.
- `AgentInvocationService` delegates exact single-agent requests to
  `AgentExecutionEngine`; neither service is a planning dependency. Planning
  has no execution side effect.
- `TaskUnderstandingService` provides deterministic intent and clarification
  signals. The existing orchestrator remains separate from planning.
- A supervisor-planning service and draft architecture document were already
  present in the workspace. They were reviewed and completed in place; no
  duplicate catalog, authorization, orchestration, or planning service was
  added.

## Implementation and contract decisions

- Planning request and result schema versions and plan version are `1.0`.
  The request accepts a bounded objective and task outline, server-trusted
  authentication context supplied separately from the request body, resource
  references, deadline, idempotency reference, capability scope, and limits.
- Request validation rejects unsupported versions, unknown properties,
  sensitive input keys, malformed or duplicate task/resource references,
  cyclic dependencies, and input/delegation/step limits that exceed platform
  ceilings.
- `DeterministicSupervisorPlanningStrategy` preserves the caller-provided
  structured task outline. It does not invent tasks from unrestricted text or
  call a model. A provider-neutral strategy interface remains available for a
  separately reviewed future implementation.
- Specialist selection is deterministic: task intent is classified, eligible
  owner-scoped catalog records are considered in stable order, and the exact
  active agent version, capability, and adapter are resolved. Plan task order
  and dependency output are normalized for equivalent inputs. Resolution output
  is checked against the selected catalog candidate; deactivation, version
  change, or mismatched resolution fails closed.
- Every assignment contains its exact agent/version/capability, required
  permissions, authorization outcome, expected output, explicit
  `STOP_REMAINING_STEPS_ON_FAILURE` behavior, and input/output/time budget.
  The plan carries aggregate input/output/time estimates.
- The result distinguishes structural validation, authorization evaluation,
  approval-required, ready-for-later-execution, rejection, clarification, and
  indeterminate outcomes. Provider failures return fixed indeterminate issue
  codes. An approval requirement is never converted to allow.
- `READY_FOR_LATER_EXECUTION` is not execution authorization. A later
  invocation must resolve current catalog state and re-evaluate authorization.

## Persistence and integration boundaries

No planning table or migration was added. Planning results are in-memory and
are not durably replayable; the idempotency reference does not provide
persistent idempotency semantics. Existing catalog and authorization
persistence remain authoritative.

No public supervisor/planning route, `createApp` wiring, automatic
multi-agent execution, recursive or parallel delegation, retry loop, external
action adapter, production agent runtime, or PROMPT-042 work was introduced.

## Files updated

- `services/api/src/services/supervisor-planning/supervisor-planning.contract.ts`
- `services/api/src/services/supervisor-planning/supervisor-planning.service.ts`
- `services/api/src/services/supervisor-planning/supervisor-planning.test.ts`
- `services/api/src/services/agents/agent.contract.ts`
- `docs/architecture/SUPERVISOR-PLANNING-ARCHITECTURE.md`
- `docs/architecture/AGENT-ARCHITECTURE.md`
- `docs/architecture/AGENT-CATALOG-ARCHITECTURE.md`
- `docs/architecture/AGENT-INVOCATION-ARCHITECTURE.md`
- `docs/architecture/AGENT-EXECUTION-ENGINE.md`
- `docs/architecture/AUTHORIZATION-AND-POLICY-ENGINE.md`
- `docs/implementation/PROMPT-041-RESULT.md` (this report)

## Verification results

| Command | Result |
|---|---|
| `npx tsx --test services/api/src/services/supervisor-planning/supervisor-planning.test.ts` | 8 passed, 0 failed |
| `npm --workspace @aios/api run test:unit` | 256 total: 249 passed, 7 skipped, 0 failed |
| `npm run build` | Passed; root shared-types, config, and API typechecks |
| `npm run lint` | Passed; configured web lint script runs the Angular development build |
| `npx cross-env ALLOW_TEST_POSTGRES_ADMIN=true npm --workspace @aios/api run test:integration` | 9 passed, 0 failed, 0 skipped |

The focused planning tests cover request validation, unsupported versions,
bounded inputs, dependency cycles and ordering, stable IDs for equivalent
task orderings, explicit budgets and failure behavior, specialist absence,
denial, approval, unowned resources, provider failures, and catalog snapshot
changes. The PostgreSQL catalog integration also verifies planning returns a
bound specialist assignment without adding an execution record.

## PostgreSQL identity and scope

The integration configuration selected database `aios_test` and role
`postgres`; the integration test checks the live database identity against
those configured values. Tests use unique temporary schemas, and the existing
test integration harness applies and removes migrations in that isolated
scope. The successful run used the existing, narrowly constrained
`ALLOW_TEST_POSTGRES_ADMIN=true` test-only override.

The ordinary integration selector was also attempted and stopped at the
configuration guard because the configured role is not the restricted `aios`
role. No credentials or database permissions were changed. No restricted-role
verification is claimed, and no production database was accessed.

## Security and privacy checks

- Canonical principal and resource ownership come from the trusted
  authorization composition, not request-supplied identity claims.
- Catalog selection is owner-scoped and binds an exact active version;
  versions are checked again before a ready result.
- Each specialist's declared permissions are evaluated independently. The
  planner has no grant-creation or agent-execution dependency.
- Sensitive-key task inputs are rejected. Planning records are not persisted,
  and no prompt/content logging or new database storage was introduced.
- Cross-owner references, missing identity, unsafe catalog state, permission
  denial, approval-required outcomes, and indeterminate provider failures
  cannot produce a ready plan.

## Known limitations and deferred work

- The deterministic strategy requires an explicit structured specialist-task
  outline; it does not decompose arbitrary free text.
- Only the catalog's currently supported deterministic test adapter is
  eligible. No live model-assisted planner is enabled.
- Planning has no durable history, transactional idempotency store, or
  reservation against catalog changes after the final snapshot check.
- Restricted `aios` database-role verification remains outstanding.
- Any future execution handoff requires a separately reviewed controlled
  multi-agent boundary; it must not treat a planning result as authorization.

PROMPT-041 is complete. Implementation stops here; PROMPT-042 was not started.
