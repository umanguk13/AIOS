# Implementation Inventory

**Document ID:** AIOS-INV-001  
**Status:** Current-source audit; see result report for validation scope

Status classifies the module, not every requirement within it. A feature documented in an older result remains unverified until current source/tests support it. Tests listed are source paths, not assertions that this baseline reran them.

| Module | Status | Current source evidence | Related tests / reports | Related migrations / milestone prompts | Limitations / dependencies / next action |
|---|---|---|---|---|---|
| Personal Assistant | PARTIALLY_IMPLEMENTED | `services/api/src/routes/conversation.routes.ts`, `orchestrator.routes.ts`; `apps/web/src/app/features/conversations/` | conversation/orchestrator route/service tests; PROMPT-030–031 | Core/conversation migrations `20260929000001`, `20260930000001`; PROMPT-030–031 | Text flow and clarification exist; no voice/personas/multimodal UX. Define complete UX, identity and release criteria. |
| Memory & Context Engine | PARTIALLY_IMPLEMENTED | `services/api/src/services/memories/`, `services/api/src/services/embeddings/`, `apps/web/src/app/features/memories/` | memory service and UI tests; memory PostgreSQL and embedding tests; `docs/backend/MEMORY-FOUNDATION.md` | Migrations `20261006000001`, `20261007000001`; memory/embedding milestone docs; [Phase 1 result](../../implementation/AIOS-PHASE-1-RESULT.md) | Owner-scoped CRUD and explicit user-memory review/correction/archive UI exist; export/delete and provenance source links remain absent; memory vectors are JSONB arrays, no pgvector similarity; context retrieval is not prompt-wired. |
| AI Intelligence Engine | IMPLEMENTED_WITH_LIMITATIONS | `services/api/src/services/llm/`, `services/api/src/services/orchestrator/`; `services/ai-engine/app/` | LLM/provider/router tests; Python AI-engine tests; PROMPT-030–034 | No dedicated AI model migration; PROMPT-030–034 | Node LLM gateway has OpenAI/Anthropic adapters. Python AI engine is deterministic inference foundation. Cost/SLO and live quality need review. |
| Knowledge Studio | PARTIALLY_IMPLEMENTED | `services/api/src/services/knowledge/`, `services/api/src/services/rag/`, `apps/web/src/app/features/knowledge/` | knowledge service, route, processing, Angular and PostgreSQL tests; P1-C03 execution result | Migrations `20261008000001`, `20261008000002`; PROMPT-025R/026R; 027R blocked | Owner-scoped source/document browsing, source metadata edit/archive, metadata filters, bounded extracted-chunk preview, upload, versioning, processing and chunks. No true collection schema, chunk embeddings, vector search, citations, or RAG answer route. Requires separately approved schema work, pgvector and restricted-role validation. |
| Agent Workforce | IMPLEMENTED_WITH_LIMITATIONS | `services/api/src/services/agents/`, `supervisor-planning/`, `agent-invocation/`, `multi-agent-execution/` | contracts/planning/catalog/authorization tests; PROMPT-035–042 | Migrations `20261115000001`–`20261118000001`; PROMPT-035–042 | Internal bounded foundations; no public route or production runtime. Restricted-role verification remains outstanding. |
| Skills & Tool Registry | PARTIALLY_IMPLEMENTED | Agent catalog capability/version/permission models and services | catalog contract/PostgreSQL tests; PROMPT-039 | Catalog migration `20261117000001`; PROMPT-039 | Agent capability catalog exists; no independent reusable skill/tool registry, general connector registration, or production adapters. |
| Task Execution Engine | IMPLEMENTED_WITH_LIMITATIONS | `services/api/src/services/agent-execution/`, `multi-agent-execution/`; task model | execution contract/adapter tests; PROMPT-038/042 | Migrations `20261116000001`, `20261118000001`; PROMPT-038/042 | Bounded internal execution and parent runs exist, not application-wired; deterministic test adapter only, no durable approval resumption/background worker. |
| Computer & Browser Use | NOT_IMPLEMENTED | No reviewed computer/browser adapter found in application source inventory | None identified | No migration or implementation prompt identified | Define adapters, permission scopes, safe recovery, and user confirmation before implementation. |
| Workflow Automation | PARTIALLY_IMPLEMENTED | `apps/web/src/app/features/workflows/` — local definitions, sequential text operations, manual trigger and run history | [Live guest browser acceptance](../../../tests/browser/phase1_preview.py) | No migration | Tab-local only; definitions/history clear on reload. No backend definitions, scheduler, external action adapter or worker. |
| Desktop & Web Experience | PARTIALLY_IMPLEMENTED | `apps/web/src/app/`; project/memory pages, dashboard health, shell; no desktop runtime identified | Angular project/memory/dashboard and conversation specs; Phase 1 result | No desktop schema/migration; web foundation and PROMPT-031 | Owner-scoped project and explicit user-memory workflows and actual health states are present. Production sign-in remains unavailable; desktop, voice, proactive notifications, and shared desktop/web continuity are not implemented. |
| Security & Privacy | IMPLEMENTED_WITH_LIMITATIONS | `middleware/authentication.middleware.ts`; `services/authorization/`; audit/approval models; web development identity adapter | authorization/authentication tests; web development identity tests; PROMPT-036–038 | Migrations `20261115000001`–`20261116000001`; PROMPT-036–038 | Development identity bridge is opt-in, session-only, and production-disabled. It does not replace production identity; production policy provisioning and restricted `aios` role verification remain unresolved; agent services stay unwired. |
| Integration & Platform Management | PARTIALLY_IMPLEMENTED | config, health aliases, Redis, provider adapters, local content store, Compose; Angular `/api` proxy | config/health/provider tests; Phase 1 dashboard tests/build | No dedicated connector/platform migration identified | Readiness is presented from the health endpoint. No connector UI/API, S3 implementation, backup/restore, updater, or full platform operations surface. |

## Repository-wide evidence

### Product continuation: verified changes

| Area | Current implementation and evidence boundary |
|---|---|
| Desktop/Web and Personal Assistant | 14 reachable web destinations, command palette, responsive navigation, profile and themes. Assistant/Conversations share a workspace with scoped rename/archive, Markdown and reply details. Guest Chrome verified navigation, not authorized history or chat responses. No desktop runtime. |
| Memory, Projects, Knowledge | Explicit memory management adds category/exact-key filtering. Projects retained. Angular Knowledge Studio integrates protected source/document lists, source creation, upload and processing, displays source IDs and filters loaded document titles. No live authenticated persistence, semantic search or citations verified. |
| Tasks and workflows | `routes/task.routes.ts` adds owner-scoped list/create/manual status update using existing `Task`. No automated execution implied. Workflows output and history verified for manually triggered local text steps only. No migrations. |
| AI and integrations | `GET /api/v1/ai/providers` exposes authenticated adapter configuration metadata, health `not_checked`. Node→Python deterministic CPU inference verified (`[1,2,3]` → sum 6, count 3), independent of provider spend/chat. Real direct/proxied readiness HTTP 200. |
| Agents, Skills, Computer, Security | User-facing capability guides only. No public agent catalog/planning/execution, standalone tool registry, host adapter or production sign-in. |

Continuation checks: 263 API tests passed, 7 skipped; one repository test,
38 Angular tests and 21 Python tests passed. Explicit UTF-8 TXT/Markdown
file-to-draft insertion was verified without uploading or persisting an attachment.
Typecheck and Angular build
passed. The [release decision](../../implementation/AIOS-PHASE-1-EXECUTION-RESULT.md)
remains partial: guest denials are not successful persisted journeys.

For feature-level starting gaps across these twelve modules, see the
[Phase 1 continuation audit and verification ledger](../../implementation/AIOS-PHASE-1-EXECUTION-RESULT.md).
The route/model/service baseline there is deliberately separate from browser,
database and provider evidence. In particular, the existing `Task` model
is not a worker, internal sequential agent runs are not a workflow engine,
and capability permission models are not an independently usable tool catalog.

- Web: `apps/web/src/app/app.routes.ts` and feature pages, including projects, memories, and live dashboard readiness.
- API: `services/api/src/app.ts`, `src/routes/`, `src/services/`.
- Python: `services/ai-engine/app/` and `tests/`.
- Shared packages: `packages/shared-types/`, `packages/config/`.
- Schema: `services/api/src/database/models/` and `src/database/migrations/`.
- Cross-cutting tests: `services/api/src/**/*.test.ts`, `services/ai-engine/tests/`, `tests/`.
- Infrastructure: root `docker-compose.yml`; no `infrastructure/` directory was found despite an older README layout entry.
- SDD: no Spec Kit configuration or feature-spec workflow was found in the repository. No tool installation or global setup was performed.

## Historical report reconciliation

The repository includes result reports through PROMPT-042. Relevant milestone evidence:

| Milestone | Reported scope/status | Current interpretation |
|---|---|---|
| PROMPT-027R | BLOCKED: native pgvector installation unavailable; restricted-role concern also recorded | Remains an infrastructure blocker; no vector retrieval source found. |
| PROMPT-030–031 | PASS: advisory task understanding and persisted clarification flow | Current orchestrator and Angular conversation source/tests are present; no action authorization or execution was implied. |
| PROMPT-032–033 | PASS: synthetic offline evaluation and default-off provider integration | Evaluation reports are synthetic; no live provider quality claim. |
| PROMPT-034 | PARTIAL: offline evaluation complete, live-provider evaluation gated/blocked | Live quality, latency, cost, and calibration remain unknown. |
| PROMPT-035–036 | PASS: agent contracts/registry and authorization evaluator foundation | No production identity or route/runtime enablement. |
| PROMPT-037–038 | PASS/PARTIAL scoped persistence/execution with security follow-up | Elevated-role runs do not prove restricted-role least privilege. |
| PROMPT-039–041 | PASS scoped catalog, invocation, and supervisor planning | Internal foundations; planning is not authorization or execution. |
| PROMPT-042 | PASS: bounded internal sequential multi-agent execution | Result and corresponding source/migration are present; not public or production-wired. |

These are historical report results; PROMPT-034 through PROMPT-042 were not rerun in Phase 1. PROMPT-042 is not merely proposed, but it does not make agent execution a production feature. PROMPT-037 through 042 reports explicitly do not establish restricted-role verification. Phase 1 separately ran its current API/web tests and build, as listed in the [Phase 1 result](../../implementation/AIOS-PHASE-1-RESULT.md); those checks do not prove database integration or production readiness.

## External architecture assessments

| Date | Assessment | Effect on this inventory |
|---|---|---|
| 2026-12-01 | [OpenJarvis architecture & reuse assessment](OPENJARVIS-REUSE-ASSESSMENT.md) (`AIOS-ARCH-OJ-001`, advisory) | None. It is a documentation-only design reference, based on static reading of OpenJarvis at commit `3b143af`. No OpenJarvis code, dependency or runtime was added, installed or executed. No module status in this inventory changed. P1-C03 remains PARTIAL with all its recorded limitations. The proposed follow-up milestones (OJ-A1..A7) are not authorized implementation tasks. |

## Specification preparation records

The [P1-C04 / OJ-A1 / OJ-A4 preparation package](../../implementation/AIOS-P1-C04-SPEC-PREPARATION-RESULT.md)
adds documentation links and proposed requirements only. P1-C04 scope remains
unresolved; P1-C03 remains PARTIAL. No module status, implementation evidence
or milestone disposition in this inventory changed.

## P1-C04 Phase 0 reconciliation (2026-12-01)

The [Phase 0 report](../../implementation/AIOS-P1-C04-EXECUTION-RESULT.md)
records a documentation-only scope proposal, not implementation evidence.
Existing manual-task list/create/complete/cancel code was inspected; the
[candidate](../../implementation/AIOS-P1-C04-SPEC.md#9-candidate-scope-v1-manual-task-inspection-and-correction)
would add fresh detail and pending title/description correction using that
same board, API, service and model. These additions are **not implemented**.

P1-C04 scope lock remains BLOCKED pending explicit Product Owner approval.
No module row/status above changed, no prior milestone was accepted, and no
database, identity, infrastructure or provider gate was cleared. OJ-A1/OJ-A4
remain separate proposed milestones.

## P1-C04 approved scope and planning (2026-12-01)

The Product Owner selected candidate v1, *Manual Task Inspection and
Correction*, as P1-C04's scope
([DEC-P1C04-01](../../implementation/AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01)).
The [implementation sequence](../../implementation/AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md)
plans fresh task detail and pending title/description correction for the
existing manual-task board, API, service and model.

These are planned, **not implemented**. In current source, task detail and
metadata correction do not exist:

- `ManualTaskService` provides only `list`, `create` and `finish`.
- The router exposes only `GET` and `POST /tasks` and the status-only
  `PATCH /tasks/:id`.

No module row or status above changed. Specialist reviews are pending and
every P1-C04 slice is BLOCKED. No database, identity, infrastructure or
provider gate was cleared. See the
[planning result](../../implementation/AIOS-P1-C04-PLANNING-RESULT.md).

### P1-C04 S1 specialist review requests (2026-12-01)

Product Owner S1 implementation authorization is conditionally recorded;
the Architecture, Security and Privacy reviews remain `PENDING_REVIEW`.
S1 is still BLOCKED. Offline test/typecheck authorization is separate and
NOT GRANTED. This governance update changes no module row or implementation
status. See the
[S1 review-package report](../../implementation/AIOS-P1-C04-S1-REVIEW-PACKAGE-EXECUTION-REPORT.md).
