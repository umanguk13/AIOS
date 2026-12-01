# Requirement Traceability Matrix

**Document ID:** AIOS-TRACE-001  
**Status:** Initial baseline; implementation task and result links are milestone-specific

Functional requirement IDs are unique in the 12 module specs. Every module contributes five requirements (60 total). Product requirements are separately identified as `AIOS-PR-*`.

| Requirement IDs | Module spec | Architecture / API / data | Implementation evidence | Tests / result | Status |
|---|---|---|---|---|---|
| AIOS-PA-001..005 | [Personal Assistant](../03-modules/personal-assistant/SPEC.md) | [Conversation API](../../api/CONVERSATION-API.md), [LLM provider architecture](../../architecture/LLM-PROVIDER-ARCHITECTURE.md) | `services/api/src/routes/conversation.routes.ts`, `orchestrator.routes.ts`; `apps/web/src/app/features/conversations/` | conversation/orchestrator route/service tests; no voice/persona tests | Partial |
| AIOS-MEM-001..005 | [Memory](../03-modules/memory-context-engine/SPEC.md) | [Memory foundation](../../backend/MEMORY-FOUNDATION.md), [Data model](../04-data-api/DATA-MODEL.md) | `services/api/src/services/memories/`, `services/api/src/services/embeddings/`, `apps/web/src/app/features/memories/` | memory service/UI/embedding tests; no semantic-retrieval test | Partial; user-scope review/correction/archive UI, export/delete remain absent |
| AIOS-INT-001..005 | [AI Intelligence](../03-modules/ai-intelligence-engine/SPEC.md) | [LLM routing](../../architecture/LLM-ROUTING-ARCHITECTURE.md), [AI engine](../../ai/AI-ENGINE-FOUNDATION.md) | `services/api/src/services/llm/`, `services/ai-engine/app/` | LLM/provider/orchestrator tests and Python tests | Limited |
| AIOS-KNOW-001..005 | [Knowledge](../03-modules/knowledge-studio/SPEC.md) | [Ingestion](../../architecture/KNOWLEDGE-INGESTION.md), [RAG](../../architecture/RAG-KNOWLEDGE-ARCHITECTURE.md) | `services/api/src/services/knowledge/`, migration `20261008000002-document-processing-chunks` | knowledge processing/PostgreSQL tests; PROMPT-027R blocked report | Blocked for retrieval |
| AIOS-AGENT-001..005 | [Agent Workforce](../03-modules/agent-workforce/SPEC.md) | [Agent architecture](../../architecture/AGENT-ARCHITECTURE.md), [authorization](../../architecture/AUTHORIZATION-AND-POLICY-ENGINE.md) | agent/catalog/planning/invocation/execution services | contract, authorization, catalog, planning tests; PROMPT-035..042 reports | Limited/unwired |
| AIOS-SKILL-001..005 | [Skills & Tools](../03-modules/skills-tool-registry/SPEC.md) | [Agent catalog](../../architecture/AGENT-CATALOG-ARCHITECTURE.md) | `services/api/src/services/agents/agent-catalog.*` | catalog tests; PROMPT-039 report | Partial |
| AIOS-EXEC-001..005 | [Task Execution](../03-modules/task-execution-engine/SPEC.md) | [Execution engine](../../architecture/AGENT-EXECUTION-ENGINE.md), [multi-agent](../../architecture/MULTI-AGENT-EXECUTION-ARCHITECTURE.md) | `services/api/src/services/agent-execution/`, `multi-agent-execution/`; migrations 20261116000001, 20261118000001 | execution contract/adapter tests; PROMPT-038/042 reports | Limited/unwired |
| AIOS-COMP-001..005 | [Computer/Browser](../03-modules/computer-browser-use/SPEC.md) | [Security](../06-security/SECURITY-AND-PRIVACY.md) | None identified | None identified | Not implemented |
| AIOS-AUTO-001..005 | [Automation](../03-modules/workflow-automation/SPEC.md) | [Task execution](../03-modules/task-execution-engine/SPEC.md) | None identified | None identified | Not implemented |
| AIOS-UX-001..005 | [Desktop/Web](../03-modules/desktop-web-experience/SPEC.md) | [Frontend architecture](../../frontend/FRONTEND-ARCHITECTURE.md), [API spec](../04-data-api/API-SPECIFICATION.md) | `apps/web/src/app/`; no desktop runtime | Dashboard/project/memory/conversation Angular tests; no desktop tests | Partial; live readiness and project/memory workflows exist; production sign-in/desktop remain absent |
| AIOS-SEC-001..005 | [Security/Privacy](../03-modules/security-privacy/SPEC.md) | [Security architecture](../../architecture/AUTHORIZATION-AND-POLICY-ENGINE.md), [security spec](../06-security/SECURITY-AND-PRIVACY.md) | auth middleware, authorization services/models | auth/authorization tests; restricted-role proof outstanding | Limited |
| AIOS-PLAT-001..005 | [Integration/Platform](../03-modules/integration-platform-management/SPEC.md) | [Configuration](../../development/CONFIGURATION.md), [database](../../database/DATABASE-ARCHITECTURE.md) | `services/api/src/config/`, health, Redis, providers, root Compose | config/health/provider tests | Partial |

## Phase 1 requirement-to-task-to-result closure

The [Phase 1 task list](../../implementation/AIOS-PHASE-1-TASKS.md) and
[execution result](../../implementation/AIOS-PHASE-1-RESULT.md) close the
following application-scope work without changing production identity or
database/infra authorization:

| Requirements | Task IDs | Implementation/test evidence | Result and remaining gap |
|---|---|---|---|
| AIOS-UX-001, AIOS-UX-002 | P1-PROJ-API, P1-PROJ-UI, P1-HEALTH | `services/api/src/services/projects/`, `services/api/src/routes/project.routes.ts`, `apps/web/src/app/features/projects/`, `apps/web/src/app/features/dashboard/` | Unit/UI tests and web build pass; authentication remains unavailable by default, no DB integration run. |
| AIOS-MEM-001, AIOS-MEM-003, AIOS-MEM-004 | P1-MEM-UI | Existing owner-scoped memory API; `apps/web/src/app/features/memories/` | UI tests pass for explicit user memory create/review/update/archive; export/delete and provenance links remain unimplemented. |
| AIOS-SEC-002-FR-031, AIOS-SEC-002-FR-033 | P1-ID-01 | Existing server development adapter; `apps/web/src/app/core/services/development-identity.service.ts`; interceptor tests | Bridge is opt-in, session-only, and production-disabled. It is not a BFF/OIDC implementation or production authentication. |

These are partial requirement mappings; full requirement closure remains
dependent on the module specifications' unresolved production and lifecycle
criteria.

## Historical requirement-to-task-to-result baseline

Earlier PROMPT-035–042 reports remain historical milestone evidence. Phase 1
task IDs are specific to the increment and do not replace the canonical
requirement IDs. Future work must continue mapping exact requirements to
approved tasks, files, tests, migration state, command results, and remaining
limitations.

See [Module Traceability](MODULE-TRACEABILITY.md) and [Test Coverage Matrix](TEST-COVERAGE-MATRIX.md).

## Feature traceability — Production Identity and Trusted Authorization

The new feature is a Draft proposal; its requirements and acceptance scenarios do not assert implementation or test execution.

| Requirement IDs | Feature spec | Architecture / contracts | Current source evidence | Acceptance tests | Status |
|---|---|---|---|---|---|
| AIOS-SEC-002-FR-001..007 | [Production Identity and Trusted Authorization](../features/production-identity-authorization/spec.md) | [Plan and identity/session contracts](../features/production-identity-authorization/plan.md) | authentication middleware/service/types and authentication tests | AT-001..AT-005, AT-024 | Product Owner selected self-hosted Keycloak; implementation and specialist approval pending |
| AIOS-SEC-002-FR-008..012 | Same | Principal/resource and Node-Python contracts in feature plan | context registry; trusted principal/resource resolver; AI-engine client and Python app | AT-006..AT-010 | Partial foundations; complete ownership/service identity not implemented |
| AIOS-SEC-002-FR-013..018 | Same | Authorization/policy/grant contracts in feature plan | evaluator/composition and policy/grant models; policy version history/admin remain incomplete | AT-011..AT-014, AT-024 | Internal foundation; production provisioning/route integration not implemented |
| AIOS-SEC-002-FR-019..024 | Same | Approval and execution contracts in feature plan | approval model/lifecycle and agent execution linkage; no public UX | AT-015..AT-018, AT-025 | Internal foundation; production workflow not implemented |
| AIOS-SEC-002-FR-025..027 | Same | Audit contract and operations requirements in feature plan | audit model, trigger and configured 365-day default (not approved policy) | AT-019..AT-021 | Partial foundation; operations/retention policy unresolved |
| AIOS-SEC-002-FR-028..030 | Same | Database role and production enablement plan | DB config and historical `postgres`-role integration evidence; `aios` restricted role unverified | AT-022..AT-026 | Blocked pending authorized role/security review |
| AIOS-SEC-002-FR-031, FR-033 | Same | [Node BFF/session/CSRF contracts](../features/production-identity-authorization/plan.md), [approval register](../features/production-identity-authorization/approval-register.md) | No BFF/session implementation; rejecting auth remains default; opt-in web development-header bridge and non-production server adapter exist | AT-028..AT-029 | Product Owner BFF decision recorded; Security/Engineering approval and production implementation pending |
| AIOS-SEC-002-FR-032 | Same | Independent Keycloak instance and principal namespace contract in [spec](../features/production-identity-authorization/spec.md) | No Keycloak deployment or identity mapping implementation | AT-027 | Product Owner topology/no-sync decisions recorded; verification pending |
| AIOS-SEC-002-FR-034..040 | Same | [Desktop-to-local-BFF architecture and trust boundaries](../features/production-identity-authorization/plan.md), [decision and approval registers](../features/production-identity-authorization/decisions.md) | No desktop runtime or local IPC implementation identified | AT-030..AT-038 | Product Owner selected local-BFF boundary; desktop shell/channel/session design and Security/Engineering validation pending |

Current source/test paths and historical evidence are detailed in the feature spec and result report. No new requirement is classified implemented or verified by this documentation change.

## Feature traceability — Keycloak Infrastructure and Deployment Foundation

`AIOS-SPEC-SEC-003` is a proposed infrastructure specification. All tests are proposed; no Keycloak deployment or infrastructure acceptance test was executed for this documentation task.

| Requirement IDs | Feature spec | Architecture / contracts | Current source evidence | Acceptance tests | Status |
|---|---|---|---|---|---|
| AIOS-SEC-003-FR-001..035 | [Keycloak Infrastructure and Deployment Foundation](../features/keycloak-infrastructure/spec.md) | [Deployment and operations plan](../features/keycloak-infrastructure/plan.md), [decisions](../features/keycloak-infrastructure/decisions.md), [approval register](../features/keycloak-infrastructure/approval-register.md), [privacy review](../features/keycloak-infrastructure/reviews/privacy-review.md), [evidence matrix](../features/keycloak-infrastructure/reviews/evidence-closure-matrix.md), [technical evidence plan](../features/keycloak-infrastructure/reviews/technical-evidence-plan.md), [SR-006 consolidated readiness](../features/keycloak-infrastructure/reviews/AIOS-SEC-003-SR-006-RESULT.md) | Root `docker-compose.yml` defines PostgreSQL and Redis only; no Keycloak service, dedicated Keycloak database/role, cloud deployment, or backup/restore evidence; actual `aios` role grants remain unverified | AT-SEC003-001..AT-SEC003-029; supplemental [SR3-AT-001..025](../features/keycloak-infrastructure/reviews/acceptance-test-plan.md) | DOCUMENTED_ONLY — DEC-SEC003-01..03 have Product Owner selections subject to specialist validation; DEC-SEC003-04/05 remain candidate directions and DEC-SEC003-06/07 retain deferred details; SR-005-R1.1 host capacity remains blocked (last recorded Windows available memory 0.801 GiB vs 4.75 GiB planning precondition); privacy/legal/location/retention/notice items remain open; nine specialist approvals pending; no infrastructure tests executed |
