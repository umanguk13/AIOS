# AIOS Phase 1 — Task List

Statuses: `DONE`, `PARTIAL`, `IN_PROGRESS`, `PENDING`, `BLOCKED`. The first
table records the **original local slice**; its green checks are historical.

| ID | Priority | Status | Task and acceptance | Dependencies | Main files/modules | Tests/evidence |
|---|---|---|---|---|---|---|
| P1-BASE-01 | P0 | DONE | Audit current app, accepted PROMPT-034–042 scope, SEC-003 gates, blockers, and baseline. | — | Existing specifications, reports, API/web source | API unit: 259 total, 252 passed, 7 skipped, 0 failed; web: 8 passed; root typecheck passed. |
| P1-ID-01 | P1 | DONE | Add explicitly opt-in development-only browser identity header for a pre-existing synthetic user; default off, session-scoped, strict UUID, no production path. | P1-BASE-01 | Web environment/config, identity service, HTTP interceptor, settings | Identity/interceptor tests pass; production environment remains disabled. |
| P1-PROJ-API | P1 | DONE | Implement owner-scoped list/create/get/update/archive/restore project operations on existing schema; validate fields; no hard delete or schema migration. | P1-BASE-01 | API project service/repository/routes and route composition | 5 service and 2 route tests pass; no DB integration. |
| P1-PROJ-UI | P1 | DONE | Replace project placeholder with real list/create/edit/archive/restore interactions and explicit loading/error/empty states. | P1-PROJ-API, P1-ID-01 | Web project API service, models, page, route/nav | 3 page tests pass; web build passes. |
| P1-MEM-UI | P1 | DONE | Add owner-scoped memory management using existing API; explicit create/update/archive; no implicit memory capture. | P1-BASE-01, P1-ID-01 | Web memory page/service/models, route/nav/settings | 3 page tests pass; web build passes. |
| P1-HEALTH | P1 | DONE | Replace fixed dashboard date and fictional readiness labels with API health endpoint data and truthful unavailable states. | P1-BASE-01 | Web health service, dashboard page, API health alias | 5 dashboard/health-service tests pass; browser showed unavailable state when API was stopped. |
| P1-VERIFY | P0 | DONE | Run focused changed tests, root typecheck, web tests/build; review changes and update reports. | P1-ID-01, P1-PROJ-API, P1-PROJ-UI, P1-MEM-UI, P1-HEALTH | Changed app/API files | Final API 259 passed/7 skipped; web 23 passed; root typecheck and web build pass. |
| P1-RAG | P2 | BLOCKED | Validate semantic knowledge retrieval only after pgvector and approved DB boundary are available; do not substitute non-vector scans. | pgvector evidence; authorized isolated DB | Knowledge services/database | NOT_RUN; PROMPT-027R V2 blocker. |
| P1-DBROLE | P1 | BLOCKED | Verify actual restricted `aios` database role and integration suite under it. | Authorized isolated test DB and role credentials | Database operations | NOT_RUN; PROMPT-037R V2 used `postgres`, not restricted role. |
| P1-PRODAUTH | P0 | BLOCKED | Design/implement production OIDC/BFF only after SEC-003 decisions and all relevant specialist gates are approved. | SEC-003 approval closure and implementation authorization | Identity architecture/API/browser | NOT_RUN; no production identity changes allowed. |
| P1-INFRA | P1 | BLOCKED | Run isolated Keycloak/PostgreSQL experiment only after host resource readiness and explicit Product Owner authorization. | SR-005-R1.1 blocker resolved; explicit authorization | Infrastructure validation | NOT_RUN; no Docker action permitted in this milestone. |
| P1-LIVEAI | P2 | BLOCKED | Perform live-provider quality/cost/latency evaluation only with explicit provider and cost authorization. | Provider approval, secret custody, test protocol | Evaluation harness | NOT_RUN; PROMPT-034 live evaluation remains default-off. |
| P1-AGENT-PUBLIC | P0 | BLOCKED | Public agent/tool execution remains prohibited until threat model, authorization, specialist approvals, and separate implementation authorization. | SEC-003 and capability approval gates | Internal agent services | NOT_RUN; PROMPT-042 is internal-only. |

## Execution notes

- `P1-BASE-01` was completed before implementation.
- No API integration selector, database migration, Docker operation, or
  external-provider call is authorized by this task list.
- Update statuses only from observed work and test evidence; do not infer
  completion from documentation or typechecking alone.

## Continuation task list

| ID | Depends on | Deliverable / completion evidence |
|---|---|---|
| C1 | — | Audit all twelve modules against source, tests and migrations; preserve the starting gap classifications in the [execution report](AIOS-PHASE-1-EXECUTION-RESULT.md). |
| C2 | C1 | Implement accessible shell and primary routes, dashboard data and status distinctions. Check desktop/mobile layout, keyboard and navigation. |
| C3 | C1 | Extend safe owner-scoped API contracts; test absent identity, invalid inputs, data isolation and dependency errors. No identity accepted from payload. |
| C4 | C2, C3 | Integrate Assistant/Conversations, Projects, Memories and Knowledge. Exercise actual requests, history and state changes where prerequisites exist. |
| C5 | C2, C3 | Connect supported catalog, task, workflow, settings and integration operations. Explain unsupported activity and approval boundaries on the corresponding screens. |
| C6 | C2–C5 | Run regressions/build, verify both processes, probe direct/proxied API; run browser cases B01–B12 including console/network and capture screenshots. |
| C7 | C6 | Reconcile feature and journey results, unresolved failures, formal gates and release decision; do not overwrite historical evidence. |

Disposition: C1/C2/C3/C7 complete for the bounded local scope; C4/C5
implementation delivered with protected persistence and gated capabilities
unverified. C6 guest/browser/build checks completed, authorized success paths
blocked. See [task and verification evidence](AIOS-PHASE-1-EXECUTION-RESULT.md#current-release-evidence)
and [browser outcomes](AIOS-PHASE-1-ACCEPTANCE-TESTS.md#observed-browser-outcomes).

## P1-C01 — Complete AI Assistant and LLM Integration

| Work item | Status | Scope and evidence |
|---|---|---|
| Repository audit | DONE | Audited the Assistant/Conversations UI, API routes, models, orchestration, provider adapters, Python engine, ownership checks, migrations, tests, and local identity/database configuration. |
| Assistant UI | DONE | Reused the existing responsive Assistant workspace: history/search, composer, Markdown/code, copy, retry/regenerate, cancellation, status/error states, and truthful context/provider disclosures. |
| Conversation integration | PARTIAL | Existing Angular-to-Node contracts and persistence services are covered by route/service tests. Authenticated persistence and browser CRUD remain blocked because no approved isolated synthetic-user environment was verified. |
| LLM integration | PARTIAL | Provider-neutral routing, OpenAI/Anthropic adapters, deterministic test adapter, error mapping, cancellation, configured fallback, and usage metadata exist and pass unit tests. No live provider response was authorized or verified. |
| Context boundaries | DONE | Existing personal/project scope is surfaced; knowledge, agents, tools, tasks, and workflows are explicitly not invoked by the composer. No fake citations or tool calls were added. |
| Automated tests | DONE | API unit, Angular, root TypeScript, production build, and Python engine test results are recorded in [P1-C01 execution result](AIOS-P1-C01-EXECUTION-RESULT.md). |
| Browser validation | PARTIAL | Assistant rendered at desktop and mobile sizes; real guest screenshots were captured. Protected create/send/history journeys were not attempted without the isolated identity/API prerequisites. |
| R1 environment discovery | DONE | Read-only follow-up classified the environment `NOT_READY`; the distinct test DB selector and historical bootstrap are not current proof of an authorized role/account boundary. No DB/API connection or authenticated browser action was attempted. See [R1 result](AIOS-P1-C01-R1-EXECUTION-RESULT.md). |

### P1-C01-LIVE-01 — OpenAI Responses API

| Work item | Status | Scope and evidence |
|---|---|---|
| Existing adapter and SDK audit | DONE | Reused the existing provider-neutral OpenAI Responses adapter; installed SDK is `openai@7.25.0` on Node `v26.13.1`. No duplicate adapter or browser credential path was added. |
| Backend model configuration | DONE | `OPENAI_MODEL` now takes precedence, with `OPENAI_DEFAULT_MODEL` retained as a fallback. The example uses preferred `gpt-6-luna`; default provider routing remains deterministic `test`. |
| Backend-only credential boundary | DONE | Provider credentials remain server-side; API provider metadata tests confirm no credentials are returned to clients. No Angular credential configuration was added. |
| Mocked contract and safety tests | DONE | Focused mocked API suite passed: 73/73 tests, including OpenAI/Anthropic adapters, routing/fallback, error handling, timeout propagation, cancellation, `store: false`, and provider metadata boundary. |
| Live API connectivity and credential testing | NOT_AUTHORIZED | Product Owner explicitly prohibited live calls, credential testing, paid calls, and spending. None were attempted; model availability and live compatibility remain unverified. |
| Authenticated persisted Assistant journey | BLOCKED | R1 environment readiness is `NOT_READY`; no database/API/browser acceptance was attempted. |

**P1-C01 disposition remains PARTIAL, not complete.** Preserve historical
C1–C7 records above. P1-C02 work does not change the P1-C01 or R1 disposition;
see the [P1-C01 execution result](AIOS-P1-C01-EXECUTION-RESULT.md) and
[R1 environment result](AIOS-P1-C01-R1-EXECUTION-RESULT.md), plus the
[LIVE-01 execution result](AIOS-P1-C01-LIVE-01-EXECUTION-RESULT.md).

## P1-C02 — Memory management and context-composition foundation

| Work item | Status | Scope and evidence |
|---|---|---|
| Repository audit | DONE | Confirmed owner-scoped Memory CRUD, exact-key pagination/filters, existing orchestration memory reads, and owner-scoped project lookup. No database or infrastructure inspection beyond repository configuration was used. |
| Memory workspace | DONE | Replaced the basic list with API-backed overview, user/project creation, exact-key search, scope/category/status filters, pagination, detail inspection, value/description editing, archive confirmation, restore, and resilient states. No automatic capture or semantic-search claim. |
| Memory lifecycle API | DONE | Added owner-scoped overview and restore operations, including idempotent active restore and conflict handling. Route/service tests use mocks; no migration or database connection. |
| Context composition | DONE | Added typed user/project/conversation memory sections, owner-scoped project context, provenance, internal-ID exclusion from prompt serialization, and bounded memory/project context. Conversation history remains delegated; knowledge retrieval is explicitly unavailable. |
| Orchestration integration | DONE | Uses the existing Memory and Project services; source failures are logged with sanitized codes and represented as unavailable context rather than fabricated data. |
| Automated verification | DONE | API unit: 289 total, 282 passed, 7 integration tests skipped, 0 failed; Angular: 46 passed; root TypeScript check and Angular production build passed. |
| Browser validation | PARTIAL | Memory route rendered in the Angular preview at 390×844 with no horizontal overflow. API-dependent requests returned errors because Node API was not started; no authenticated action was attempted. |
| Authenticated persistence and semantic retrieval | BLOCKED | R1 remains `NOT_READY`; no authorized isolated test identity/database exists in verified evidence. Semantic knowledge retrieval is not wired or claimed. |

**P1-C02 disposition: PARTIAL.** Code and offline verification are complete
for the bounded scope, but authenticated persistence and positive-path browser
acceptance remain unverified. Stop here and wait for Product Owner review
before P1-C03.

## P1-C03 — Knowledge Studio & RAG Foundation (2026-12-01)

| Work item | Status | Scope and evidence |
|---|---|---|
| Architecture audit | DONE | Existing ingestion, four UTF-8 text processors, deterministic chunking, scoped browsing, RAG contracts, and P1-C02 context separation audited. No collection schema exists; adding one requires a prohibited migration. See [P1-C03 execution result](AIOS-P1-C03-EXECUTION-RESULT.md). |
| Collection/source/document lifecycle | PARTIAL | Added owner-scoped source metadata update/archive, document metadata filters, and bounded extracted-chunk inspection. First-class collections remain blocked pending approved schema work. |
| Processing/chunking | PARTIAL | Reused the existing four tested text processors, immutable versions, and deterministic chunk lifecycle. Offline tests pass; database persistence was not verified. |
| Embedding/retrieval foundation | BLOCKED | Existing provider-neutral embedding and RAG contracts remain; no chunk vector storage/retrieval strategy or pgvector. No live provider/database operation. |
| Assistant integration | BLOCKED | P1-C02 keeps knowledge explicitly unavailable; no retrieval evidence exists for safe integration or citations. |
| Frontend and acceptance | PARTIAL | Metadata filtering and document preview UI added. Angular tests/build and mobile rendering pass; authenticated API persistence remains unverified. |

**P1-C03 disposition: PARTIAL.** See the [dated execution report](AIOS-P1-C03-EXECUTION-RESULT.md) and [acceptance outcomes](AIOS-PHASE-1-ACCEPTANCE-TESTS.md#p1-c03-outcomes-2026-12-01). Stop here and wait for Product Owner review before P1-C04.

## OpenJarvis architecture & reuse assessment (2026-12-01, documentation only)

See the [OpenJarvis architecture & reuse assessment](../sdd/02-architecture/OPENJARVIS-REUSE-ASSESSMENT.md). It is an advisory design reference, not a milestone result.

- **No status change.** No work item or disposition above changed.
- **P1-C03 remains PARTIAL** with all its limitations:
  - Only four supported formats: TXT, Markdown, JSON and CSV.
  - No first-class Collection entity.
  - No native pgvector vector persistence.
  - No semantic retrieval and no real knowledge citations.
  - No Knowledge-to-Assistant retrieval integration.
  - Authenticated database persistence and cross-owner browser verification remain unverified.
- **No BLOCKED row is unblocked** by OpenJarvis features.
- **P1-C04 has not started.** It still waits for Product Owner review.
- **Proposals only.** The assessment's proposed milestones (OJ-A1..A7) and deferred items (OJ-D1..D5) are not authorized tasks. Retrieval fusion (OJ-A5) stays blocked on native pgvector (Track 4).
- **Nothing was run or added.** No code, dependency, database, Docker, Keycloak or provider action was performed.

## P1-C04 / OJ-A1 / OJ-A4 specification preparation (2026-12-01)

The Product Owner authorized a documentation-only specification preparation
step. See the [preparation result](AIOS-P1-C04-SPEC-PREPARATION-RESULT.md),
[P1-C04 scope record](AIOS-P1-C04-SPEC.md), [OJ-A1 inference provider
specification](../sdd/features/oj-a1-inference-provider/spec.md), and
[OJ-A4 trace/telemetry privacy specification](../sdd/features/oj-a4-trace-privacy/spec.md).

- This authorization does not authorize implementation.
- P1-C04's product scope remains unresolved. The continuation task C4 above is
  not treated as P1-C04.
- P1-C03 remains PARTIAL. The historical stop instruction above remains valid
  for implementation.
- Existing blocked items, milestone dispositions and module inventory status
  are unchanged. Retention and deletion timing remain Product Owner decisions.

## P1-C04 Phase 0 scope reconciliation (2026-12-01)

The subsequent execution request requires scope lock before application work.
Repository inspection still finds no approved P1-C04 functional scope.
The [candidate proposal](AIOS-P1-C04-SPEC.md#9-candidate-scope-v1-manual-task-inspection-and-correction)
is manual-task inspection and pending title/description correction, reusing
the existing task board; it is not an approved milestone definition.
See the [decision request](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#5-phase-0-product-owner-decision-request-2026-12-01),
[P1-C04 tracker](AIOS-P1-C04-TASKS.md#7-phase-0-execution-request-2026-12-01)
and [Phase 0 execution report](AIOS-P1-C04-EXECUTION-RESULT.md).

**Scope lock: BLOCKED pending explicit Product Owner approval.** No application
implementation started. C4 continuation is not P1-C04; OJ-A1/OJ-A4 stay
separate, proposed and unauthorized. C01/C02/C03 remain PARTIAL; their history,
all blocked items and SEC-003 specialist gates are unchanged.

## P1-C04 approved scope and implementation sequencing (2026-12-01)

On 2026-12-01 the Product Owner approved **P1-C04: Manual Task Inspection and
Correction — Candidate v1**, recorded as
[DEC-P1C04-01](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01)
(`ACCEPTED_BY_PRODUCT_OWNER`, role only). The Phase 0 section above is
preserved as history. Scope lock is now **LOCKED to candidate v1**.

The documentation-only planning produced:

- the [implementation sequence](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md):
  five capability-based slices S1-S5 / P1C04-IMPL-01 to P1C04-IMPL-05;
- the updated [task register](AIOS-P1-C04-TASKS.md#8-implementation-task-register-2026-12-01);
- the [traceability](AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md#7-approved-scope-slice-traceability-2026-12-01);
- the [approval-readiness matrix](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#7-specialist-approval-readiness-matrix-2026-12-01);
- the [planning result](AIOS-P1-C04-PLANNING-RESULT.md).

Statuses in this table use the P1-C04 tracker vocabulary (`NOT_STARTED`,
`IN_PROGRESS`, `BLOCKED`, `IMPLEMENTED`, `VERIFIED`, `ACCEPTED`), not the
vocabulary of this file's first table.

| P1-C04 item | Status | Evidence boundary |
|---|---|---|
| Scope decision (P1C04-IMPL-00) | VERIFIED | Product Owner decision recorded; Architecture review pending. Not ACCEPTED. |
| Planning (P1C04-P1-01) | VERIFIED | Documentation only |
| S1-S4 (P1C04-IMPL-01 to P1C04-IMPL-04) | BLOCKED | AP-P1C04-ARCH-01, AP-P1C04-SEC-01 and AP-P1C04-PRIV-01 are PENDING; separate Product Owner implementation and test authorization NOT GRANTED |
| S5 (P1C04-IMPL-05) | BLOCKED | AP-P1C04-DBA-01 and AP-P1C04-OPS-01 PENDING; P1-DBROLE and R1 readiness prerequisites NOT MET |

**First slice S1 is not eligible to start.** No application code, test, build,
database, Docker, identity or provider action was performed. P1-DBROLE,
P1-RAG, P1-PRODAUTH, P1-INFRA, P1-LIVEAI, P1-AGENT-PUBLIC and all nine SEC-003
specialist gates are unchanged. C01, C02 and C03 remain PARTIAL. C4
continuation is not P1-C04; OJ-A1 and OJ-A4 remain separate and unauthorized.

### P1-C04 S1 review authorization update (2026-12-01)

The Product Owner has conditionally authorized S1 implementation subject to
the mandatory specialist reviews and their conditions. The three
Architecture, Security and Privacy requests are recorded in the
[S1 review-package report](AIOS-P1-C04-S1-REVIEW-PACKAGE-EXECUTION-REPORT.md).
All three approvals are `PENDING_REVIEW`; S1 remains BLOCKED. Offline
test/typecheck authorization is separate and NOT GRANTED. No Phase 1 gate or
milestone status changed.
