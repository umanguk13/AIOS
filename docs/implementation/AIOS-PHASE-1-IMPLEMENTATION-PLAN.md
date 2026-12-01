# AIOS Phase 1 — Implementation Plan

## Original local-slice guardrails

Implement only application-level work that can be exercised with unit tests
and does not require modifying a database, infrastructure, credentials, or
production identity. Use existing Sequelize schema and service patterns.
Integration tests, migrations, Docker commands, and external services are not
part of this plan's execution.

## Dependency-ordered phases

| Phase | Work | Dependencies | Exit evidence |
|---|---|---|---|
| 0. Baseline | Inspect current specification, accepted milestone evidence, app code, tests, and blockers. | None | Baseline test report and verified source inventory. |
| 1. Local identity boundary | Add an optional browser header bridge for a pre-existing synthetic identity. Keep both web and API flags independently opt-in and production-disabled. | Phase 0 | Unit tests prove no header by default, header only for valid UUID when explicitly enabled, and no production enablement. |
| 2. Project workflow | Add owner-scoped API service/repository/routes against the existing table; add list/create/edit/archive UI. Archive is reversible state, not deletion. | Phase 1 for manual UI exercise; API tests may run independently. | Service/route/page tests; no DB integration. |
| 3. Memory workflow | Add a user-scoped management page using the existing API; allow explicit create/update/archive; explain auth limitation. | Phase 1 for manual UI exercise; current memory API. | Page tests for list/create/update/archive and error states. |
| 4. Honest readiness | Replace static dashboard date/status claims with the health endpoint's actual readiness and dependency states. | Existing health route | Tests for ready, unavailable, and unconfigured responses. |
| 5. Verification | Run focused API and web tests, root typecheck, and web build; review diff and document blockers. | Phases 1–4 | Commands, totals, and limitations in result report. |

## Parallelizable tasks

- Project API and memory UI are independent of one another after baseline.
- Dashboard readiness can be implemented independently.
- Production authentication, pgvector validation, restricted-role verification,
  and Docker experiments cannot be made ready by application code alone; each
  remains gated by its corresponding approvals, evidence, and environment.

## Stop conditions

Stop before any migration or database integration command unless a separately
authorized isolated test database and restricted role are verified. Stop before
Keycloak, Docker, external provider, credential, or production authentication
work. Do not bypass these conditions to make a local UI appear connected.

## Rollback approach

Keep application changes limited to source, tests, and directly related
documentation. No runtime data is altered by this implementation. If a
focused test reveals an unsafe ownership or production-identity path, revert
only the specific newly introduced code after inspecting its current contents;
preserve unrelated workspace changes.

## Continuation execution order

1. Compare actual routes, services, models, migrations and tests with each of
   the twelve [module specs](../sdd/03-modules/); capture gaps before editing.
2. Extend the existing shell, design tokens and dashboard. Register reachable
   destinations; preserve existing conversation, project and memory URLs.
3. Complete independent conversation, knowledge and memory UI against real
   API contracts. Add only bounded owner-scoped APIs using accepted data
   models; verify authentication, malformed input, cross-owner access and
   errors before presenting successful mutations.
4. Expose safe catalog/task/authoring/presentation surfaces. Explicitly label
   missing capabilities and their prerequisites; do not connect internal
   agent adapters or invent a scheduler, execution history or live provider.
5. Run unit checks, root typecheck and Angular build. Start web **and** API
   on loopback, check direct and proxied health, exercise the acceptance
   journeys, inspect console/network, and capture real screenshots.
6. Reconcile results against acceptance case IDs and update the roadmap and
   inventory. Record exact dependency failures without promoting a 401, 503,
   mocked response or component test into a successful persisted journey.

The continuation permits joint local web/API verification, unlike the
original preview. It does not authorize database provisioning or migrations,
administrator-role substitution, credential disclosure, Docker/Keycloak
changes, paid provider activation, or production identity.

**Execution outcome:** steps 1–6 reached joint guest verification and evidence
reconciliation. Normal Node watcher startup and optional Redis waiting were
corrected; the guest preview ran against real Node/Python, with PostgreSQL
readiness and Redis explicitly disabled. The remaining acceptance prerequisite
is a verified isolated owner environment, not another frontend build. See the
[release ledger](AIOS-PHASE-1-EXECUTION-RESULT.md#current-release-evidence).
