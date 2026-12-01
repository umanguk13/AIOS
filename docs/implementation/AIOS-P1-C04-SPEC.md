# AIOS P1-C04 — Specification Preparation Record

**Specification ID:** AIOS-P1-C04-SPEC-001  
**Status:** Proposed for Product Owner review; implementation scope unresolved  
**Preparation date:** 2026-12-01  
**Authority:** Product Owner authorized specification preparation only. No implementation is authorized.

## 1. Purpose and scope finding

This record establishes the evidence boundary for P1-C04 and links the
associated OJ-A1 and OJ-A4 specifications. It does not invent a product
feature, redefine Phase 1 continuation tasks, or authorize implementation.

The canonical file found in the repository is
[AIOS-PHASE-1-TASKS.md](AIOS-PHASE-1-TASKS.md); no file named
`AIOS-PHASE-1-TASKS(6).md` was present. The canonical task list has a
continuation item named **C4** for integrating Assistant/Conversations,
Projects, Memories and Knowledge. That continuation C4 is not identified as
milestone P1-C04, and its own execution report states that protected success
paths remain unverified. It must not be used to infer P1-C04's scope.

The latest milestone report is P1-C03, Knowledge Studio & RAG Foundation,
with disposition **PARTIAL**. It directs the team to stop and await Product
Owner review before beginning P1-C04. It does not define the next milestone's
user problem, feature boundary, success measure, or acceptance scope. The
roadmap also provides dependency tracks, not a P1-C04 feature definition.

**Conclusion:** P1-C04's functional scope is **NOT ESTABLISHED BY CURRENT
REPOSITORY EVIDENCE**. This package records that gap and prepares the separately
authorized OJ-A1 and OJ-A4 design specifications. Those OJ documents do not
become P1-C04 implementation scope unless the Product Owner explicitly
decides so.

## 2. Scope control requirement

| ID | Requirement | Rationale | Priority | Source / evidence | Dependencies | Acceptance criteria | Security / privacy impact | Verification | Approval |
|---|---|---|---|---|---|---|---|---|---|
| P1C04-SCOPE-001 | Do not assign P1-C04 a functional implementation scope until the Product Owner records its user problem, in-scope/out-of-scope behavior, measurable success criteria, and release boundary. Treat OJ-A1 and OJ-A4 as distinct documentation proposals unless explicitly incorporated. | Prevents milestone-number inference from being mistaken for product approval. | P0 | [Phase 1 task list](AIOS-PHASE-1-TASKS.md), [P1-C03 result](AIOS-P1-C03-EXECUTION-RESULT.md), [master roadmap](../sdd/08-roadmap/MASTER-ROADMAP.md), [OpenJarvis assessment](../sdd/02-architecture/OPENJARVIS-REUSE-ASSESSMENT.md). | Product Owner scope decision. | A recorded decision resolves or explicitly defers P1-C04 scope; any implementation task traces to accepted requirements; absent that decision, no P1-C04 implementation begins. | Prevents unauthorized product/data processing and security-boundary changes. | Documentation review; compare the task list, milestone history and decision register. No runtime test. | Product Owner; specialist reviews for accepted trust boundaries. |

No P1-C04 user-facing functional or non-functional product requirements are
asserted in this record because the product scope is unresolved. The detailed
OJ-A1 and OJ-A4 requirements are separate proposals in:

- [OJ-A1 — Inference Provider Contract Specification](../sdd/features/oj-a1-inference-provider/spec.md)
- [OJ-A4 — Trace and Telemetry Privacy Policy Specification](../sdd/features/oj-a4-trace-privacy/spec.md)

## 3. Existing baseline and gaps

| Area | Evidence-based baseline | Gap / interpretation |
|---|---|---|
| Assistant and LLM | The Node API has a typed asynchronous `LLMProvider.generate`, provider registry, normalized response/errors, routing policy, bounded fallback, timeout and `AbortSignal` handling. OpenAI, Anthropic and test adapters exist. | There is no provider stream method; current OpenAI/Anthropic adapters declare `streaming: false`. Health is optional and its boolean semantics do not distinguish configuration, reachability and model readiness. Provider locality is not represented in routing profiles. |
| Python AI engine | The Python FastAPI boundary exposes a bounded deterministic inference/model registry foundation. Node owns application services and LLM adapters. | It is not the LLM gateway and does not establish a production neural model or local LLM host. Do not move Node provider responsibilities or application data ownership into Python. |
| Model configuration | Provider capability flags and model profiles are validated against the registered provider. Provider listing currently reports `health: not_checked`. | No safe model inventory contract for providers, context errors from every adapter, capability/config validation policy for locality, or actual streaming contract is implemented. |
| Trace and telemetry | RAG defines a content-free telemetry event interface. LLM route logs include request/operation/provider/model/rule/count/latency metadata and prompt identifiers/checksums. Authorization audit records and persistence foundations exist separately. | No general privacy-approved trace/telemetry sink, owner-scoped trace reader, or approved trace retention policy is established by these interfaces. A telemetry interface is not proof of durable telemetry implementation. |
| P1-C03 Knowledge Studio | [P1-C03 execution result](AIOS-P1-C03-EXECUTION-RESULT.md) records PARTIAL. | Preserve all limitations recorded in that report; this specification does not close any P1-C03 gap. |

## 4. Architecture boundaries to preserve

1. Angular + TypeScript remains the frontend.
2. Node.js + Express + TypeScript remains the application API, LLM gateway,
   authorization and Sequelize owner.
3. PostgreSQL remains the application source of truth; persistence changes
   require separately approved schema and database work.
4. Python remains the existing AI-engine boundary for its established
   inference responsibilities. It does not become a duplicate product backend.
5. Provider SDKs remain behind Node provider adapters. Browser clients never
   receive provider credentials or call providers directly.
6. Streaming transport, model locality, telemetry storage and retention are
   proposals requiring the decisions and approvals recorded in
   [DECISIONS-AND-APPROVALS](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md).
7. No OpenJarvis code, dependencies, configuration or runtime is imported.
   The [reuse assessment](../sdd/02-architecture/OPENJARVIS-REUSE-ASSESSMENT.md)
   is advisory only.

## 5. Requirements status vocabulary

- **VERIFIED IN REPOSITORY:** supported by currently inspected source, not a
  claim of production runtime validation.
- **PARTIALLY VERIFIED:** source exists but integration, runtime or positive
  authenticated behavior is unverified.
- **PROPOSED:** target behavior awaiting Product Owner and applicable
  specialist review.
- **BLOCKED:** a known approval, infrastructure or trust-boundary prerequisite
  prevents execution.
- **DEFERRED:** explicitly outside this specification package.
- **UNRESOLVED:** repository evidence does not settle the product or policy
  choice.

## 6. Out of scope

- All application implementation, tests, migrations, schemas, configuration,
  secrets, dependencies or production code changes.
- Database connections, role changes, PostgreSQL migrations or pgvector work.
- Docker actions or modifications to existing Docker resources.
- Keycloak, OIDC, BFF, identity or authentication changes.
- External provider calls, credential checks, paid evaluation or spending.
- Public agent/tool/browser/shell/host execution or autonomous actions.
- Automatic memory capture or unapproved data collection.
- Any resolution of P1-C03 limitations or changes to milestone/inventory
  status.

## 7. Mandatory gates

P1-DBROLE, P1-RAG, P1-PRODAUTH, P1-INFRA, P1-LIVEAI and
P1-AGENT-PUBLIC remain unchanged. See the [task register](AIOS-P1-C04-TASKS.md)
and [decision/approval register](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md).

**Implementation status:** NOT AUTHORIZED. This document is a specification
preparation artifact only.

## 8. Phase 0 execution-request reconciliation (2026-12-01)

**Current scope-lock outcome: BLOCKED.** The Product Owner's subsequent
execution request authorizes Phase 0 inspection and a proposal when scope is
unresolved; it explicitly prohibits inventing or implementing unapproved
scope. It does not name a P1-C04 business feature. Sections 1-7 above remain
the historical preparation record, not evidence of functional approval.

The request also explicitly keeps **OJ-A1 and OJ-A4 separate and proposed**.
Their requirements, implementation rows and acceptance cases in this package
are not P1-C04 implementation authorization. Continuation C4 is still distinct.
No application implementation or Phase 1 implementation sequence is started.

### 8.1 Current evidence and missing requirements

| Evidence inspected | Finding relevant to scope |
|---|---|
| [Current Phase 1 tasks](AIOS-PHASE-1-TASKS.md) and [decision register](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md) | C4 integrates Assistant/Conversations, Projects, Memories and Knowledge; it is not P1-C04. DEC-P1C04-01 remains open. No accepted functional P1-C04 requirement is identified. |
| [C01 report](AIOS-P1-C01-EXECUTION-RESULT.md), [R1 readiness](AIOS-P1-C01-R1-EXECUTION-RESULT.md), [LIVE-01 report](AIOS-P1-C01-LIVE-01-EXECUTION-RESULT.md), [C02 report within the continuation report](AIOS-PHASE-1-EXECUTION-RESULT.md#p1-c02--memory-management-and-context-composition-foundation-2026-11-30), [C03 report](AIOS-P1-C03-EXECUTION-RESULT.md), and [acceptance ledger](AIOS-PHASE-1-ACCEPTANCE-TESTS.md) | C01/C02/C03 remain PARTIAL. C02 has no separately named execution report in the inspected milestone files; its implementation and acceptance records are embedded in the Phase 1 reports. R1 is NOT_READY. Historical test passes are not new acceptance evidence. |
| [Implementation inventory](../sdd/02-architecture/IMPLEMENTATION-INVENTORY.md) and [roadmap](../sdd/08-roadmap/MASTER-ROADMAP.md) | Manual task tracking already exists, while agent execution is internal and production-gated. Neither document selects P1-C04's product scope. |
| [ManualTaskService](../../services/api/src/services/tasks/manual-task.service.ts#L11) | Implements owner/type-scoped list, create and finish only. `workspace_manual` isolation and a six-field DTO already exist. Finish atomically restricts transitions to pending records and handles repeated/conflicting terminal requests. No detail or metadata-correction method is present. |
| [Task routes](../../services/api/src/routes/task.routes.ts#L6) and [route registry](../../services/api/src/routes/index.ts#L62) | Existing endpoints are GET/POST `/api/v1/tasks` and status-only PATCH `/api/v1/tasks/:id`. Ownership comes from authenticated context, not the body. |
| [TasksPage](../../apps/web/src/app/features/tasks/tasks.page.ts#L29) and [TaskApiService](../../apps/web/src/app/core/services/task-api.service.ts#L12) | The board already lists, creates, paginates, completes and cancels manual tasks. It has no fresh-record detail request or title/description editing workflow. Rebuilding these existing operations would duplicate work. |
| [Task model](../../services/api/src/database/models/task.model.ts#L13) | Existing title and nullable description columns support a bounded correction feature without a schema change. Priority, due dates or new lifecycle fields are not part of this proposal. |
| [Task route test](../../services/api/src/routes/task.routes.test.ts#L14) and [project UI tests](../../apps/web/src/app/features/projects/projects.page.spec.ts) | Existing patterns cover fake-model route contracts and Angular component behavior. These are reusable test techniques, not evidence of a database-backed task journey. |

Conflicts and missing decisions:

- The earlier package is mainly an OJ-A1/A4 design package, not an accepted
  P1-C04 product spec. The new instruction resolves their separation but not
  P1-C04's business objective.
- The [Task Execution Engine module spec](../sdd/03-modules/task-execution-engine/SPEC.md)
  describes execution foundations, not approval to expose agents or to expand
  manual task tracking. Manual completion is a user assertion, not a verified
  execution result.
- The [API baseline](../sdd/04-data-api/API-SPECIFICATION.md) omits the existing
  manual-task routes from its endpoint table. Actual route source is the
  evidence for reuse; the omission is not permission to create a second API.
  Reconcile that documentation with any future approved task.
- Product scope, terminal-record edit policy, concurrent-edit behavior and
  the distinction between offline verification and release acceptance require
  an explicit decision. Proposed answers follow; none is approved.
- No current isolated database, restricted role or authenticated browser
  readiness is established. This inspection did not recheck the environment.

## 9. Candidate scope v1: manual task inspection and correction

**PROPOSAL ONLY; not the locked P1-C04 scope.**

### 9.1 Business objective and selection rationale

Allow an owner to inspect the latest saved manual task and correct its title
or description while it is pending, without creating a replacement task or
dispatching an agent. The existing list/create/finish board is retained.

This is a candidate because it extends evidenced application code and existing
columns, not because P1-C04's number implies a task feature. It is separate
from both continuation C4 and the already delivered continuation task board.
The Product Owner may select a different business objective.

| Candidate considered | Recommendation |
|---|---|
| Inspect/correct existing manual tasks | Proposed bounded increment: reusable API/service/UI/model, no new persistence or AI dependency. |
| Complete Knowledge collections, semantic retrieval or citations | Do not select under this authorization: schema, pgvector and database gates remain blocked. Do not relabel unfinished C03 work as complete. |
| Public agent execution, workflow scheduling or provider/telemetry extensions | Excluded: agent/infrastructure/provider gates apply; OJ-A1/A4 are explicitly separate. |
| Complete authenticated acceptance of earlier milestones | Still necessary, but not a new P1-C04 feature and not executable under the current database/identity restrictions. |

### 9.2 Proposed responsibilities and data boundary

| Area | Candidate responsibility |
|---|---|
| User-facing capability | Select a manual task on `/tasks`, fetch fresh details, edit pending title/description, save or discard the draft, and inspect terminal tasks read-only. |
| Frontend | Extend the existing TasksPage and TaskApiService. Reuse shell, theme, design tokens, form/card/status patterns and error handling. No new navigation destination or alternative client store. |
| Backend | Extend ManualTaskService and createTaskRouter with owner/type-scoped detail and metadata operations, existing validation helpers, response envelopes and central error middleware. No parallel task service/backend. |
| Persistence | Existing Sequelize Task and PostgreSQL only. A future approved runtime update changes only title/description and the normal updated timestamp. No migration, new column, direct DB operation or schema claim now. |
| Ownership | Trusted `request.context.userId` plus `type = workspace_manual` on every read/write. No owner, type, project or conversation reassignment. |
| Dependencies | Existing task board, Express authentication context, ManualTaskService, Task model, Angular API client and existing testing patterns. No dependency on Assistant, Memory, Knowledge, Python inference, agents or OJ-A1/A4. |
| Privacy/security | Task text remains owner data; render as text, not executable/HTML content. Do not log bodies, add telemetry, change retention, expose execution payloads or enable a new identity path. |

Candidate API shape, subject to Architecture/Security review:

- GET `/api/v1/tasks/:id`: return the existing DTO fields only:
  `id`, `title`, `description`, `status`, `createdAt`, `updatedAt`.
- PATCH `/api/v1/tasks/:id/metadata`: accept a nonempty object containing only
  `title` and/or `description`. Keeping a separate metadata path preserves the
  existing status-only PATCH `/api/v1/tasks/:id` contract.
- Existing list/create/complete/cancel behavior remains unchanged. The new
  paths above are not implemented endpoints and are not added to the current
  API inventory as if they existed.

### 9.3 Candidate requirements (all proposed)

| ID | Proposed behavior and measurable boundary |
|---|---|
| P1C04-PROP-01 | Fetch current manual-task details by valid UUID for the authenticated owner; return only the existing six DTO fields. Missing, foreign-owner or non-manual records return the same not-found response. |
| P1C04-PROP-02 | Correct title/description on pending manual tasks only. Title trims to 1-300 characters; description is null or a string of at most 4000 characters, with null clearing it and omission preserving it. Reject an empty patch, wrong types and unsupported fields. Preserve description text rather than silently normalizing it. |
| P1C04-PROP-03 | Use an atomic owner/type/id/pending update predicate so a concurrent complete/cancel cannot be overwritten by metadata editing. A terminal record returns 409; no owner/type/execution fields or completion timestamps change. Concurrent metadata-only edits use last-write-wins within the same owner, explicitly without an optimistic-version or multi-editor guarantee. |
| P1C04-PROP-04 | Provide fresh detail loading, pending-only editing, discard, saving and success/error states in the existing task board. Disable duplicate saves, preserve drafts on failure, show terminal details read-only and never present a failed save as success. |
| P1C04-PROP-05 | Preserve existing list/create/pagination and status-only finish contracts, including same-terminal idempotency and conflicting-terminal rejection. Do not dispatch tools, agents, workflows, LLMs or Python inference, and do not expose input/output/error payloads. |
| P1C04-PROP-06 | Preserve the Angular/Express/Sequelize/PostgreSQL boundaries and all existing identity, security, database and infrastructure gates. No schema, dependency, configuration, local-runtime, telemetry or retention change; no fallback production store or mock production path. |
| P1C04-PROP-07 | Report offline service/route/frontend/type/build evidence separately from persisted/authenticated/cross-owner acceptance. A mocked pass cannot close environment gates or yield milestone ACCEPTED status. |

These are candidate requirements for a Product Owner decision, not accepted
requirements or authorized implementation tasks. Proposed acceptance cases are
in the [traceability addendum](AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md#6-phase-0-candidate-acceptance-2026-12-01).

### 9.4 Exclusions and blocked functionality

- No new list/search/filter feature, priority, due date, assignment,
  project/conversation linking, archive/delete, reopen or terminal editing.
- No task execution, scheduler, background worker, approval-resumption
  engine, agent/tool exposure, browser/computer automation or host action.
- No Assistant/Memory/Knowledge integration, collections, embeddings,
  similarity scanning, native pgvector work, retrieval or citations.
- No OJ-A1/OJ-A4 work, provider streaming/fallback change, telemetry sink,
  local inference, credentials, live or paid provider calls.
- No authentication/session/BFF changes, migrations, Docker action or deployment.
- No database connection/write or restricted-role verification during this execution;
  future PostgreSQL-backed runtime acceptance requires separate authorization.
- No claim that C01/C02/C03 authenticated persistence, cross-owner browser
  journeys or any existing blocked requirement has been verified.

### 9.5 Acceptance and stop boundary

The candidate's functional acceptance requires the proposed behavior and its
regressions to pass, including authorized persisted reload and cross-owner
checks. Those database/browser checks remain BLOCKED. An offline-only
implementation result, if later authorized, must remain explicitly limited;
it cannot be treated as full P1-C04 acceptance.

The [Product Owner decision request](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#5-phase-0-product-owner-decision-request-2026-12-01)
asks for approval, revision or rejection of this exact candidate. Scope approval
enables Phase 1 planning; it does not substitute for applicable specialist or
environment approvals. **Stop here; no application implementation before the
scope gate and relevant approvals are satisfied.**

## 10. Approved scope record (2026-12-01)

This section is append-only. Sections 8 and 9 are preserved as the historical
proposal text, including their "proposal only" and "candidate" wording.

On 2026-12-01 the Product Owner selected **candidate v1** as P1-C04's
functional scope:
[DEC-P1C04-01](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01),
status `ACCEPTED_BY_PRODUCT_OWNER`, recorded by role only.

| Item | Current status |
|---|---|
| Business objective (section 9.1) | Approved |
| Responsibilities, data boundary and candidate API shape (section 9.2) | Approved as scope. Contract details remain subject to AP-P1C04-ARCH-01 and AP-P1C04-SEC-01. |
| P1C04-PROP-01 through P1C04-PROP-07 (section 9.3) | Approved P1-C04 requirements. The `PROP` IDs are kept unchanged for traceability. |
| Exclusions (section 9.4), plus the instruction's explicit exclusions | Approved. They also exclude archive, delete and reopen, OJ-A1 and OJ-A4, and production mock fallbacks. |
| Acceptance and stop boundary (section 9.5) | Approved. Offline evidence cannot yield milestone ACCEPTED. |
| Rules confirmed by the decision | Pending-only correction; title trimmed to 1-300 characters; description nullable, up to 4,000 characters; atomic pending-only predicate; same-owner last-write-wins without an optimistic-version guarantee; status-only PATCH stays compatible. |

Specialist reviews and environment gates are unaffected. No application code
is authorized by this record. The implementation sequence, slice breakdown
and first-slice readiness are in
[AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md).
Implementation-level open items OI-C04-01 to OI-C04-05 (sequence section 4.2)
clarify how the approved rules are applied. They do not change scope.
