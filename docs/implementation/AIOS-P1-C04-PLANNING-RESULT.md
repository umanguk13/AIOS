# AIOS P1-C04 — Approved Scope, Implementation Sequencing and Approval Readiness

**Report ID:** AIOS-P1-C04-EXEC-002  
**Date:** 2026-12-01  
**Task:** P1C04-P1-01: VERIFIED (documentation only)  
**Scope decision:** DEC-P1C04-01, `ACCEPTED_BY_PRODUCT_OWNER` (recorded by role only)  
**Specialist approvals:** none received; all applicable reviews PENDING  
**First slice:** S1 / P1C04-IMPL-01: BLOCKED, not eligible to start  
**Application implementation, tests, builds:** NONE

## 1. Task ID and objective

P1C04-P1-01 covered the following work:

- Recorded the Product Owner's approval of **P1-C04: Manual Task Inspection
  and Correction — Candidate v1**.
- Audited the approved scope against current documents and source.
- Produced small, independently reviewable implementation slices.
- Reconciled the specialist approvals each slice needs.
- Assessed whether the first slice may start.

The instruction authorized repository inspection, documentation, sequencing
and approval analysis only. It explicitly withheld authorization for
application code, test runs, builds, and database, infrastructure, identity
and provider operations.

## 2. Product Owner scope decision recorded

[DEC-P1C04-01](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01)
records the following:

- the approved scope;
- the candidate rules: pending-only correction; title trimmed to 1-300
  characters; description nullable, up to 4,000 characters; atomic
  pending-only update; same-owner last-write-wins without an
  optimistic-version guarantee; status-only PATCH kept compatible;
- the explicit exclusions;
- the date (2026-12-01) and status (`ACCEPTED_BY_PRODUCT_OWNER`).

The decision owner is recorded as "Product Owner" by role. The instruction
supplied no individual identity, so none was invented. Rationale was not
separately stated; the record points to
[SPEC section 9.1](AIOS-P1-C04-SPEC.md#91-business-objective-and-selection-rationale).

History is preserved:

- DEC-P1C04-01's original `OPEN` row and the Phase 0
  `PENDING_PRODUCT_OWNER_REVIEW` request remain unedited.
- P1C04-PROP-01 to P1C04-PROP-07 and AC-C04-PROP-01 to AC-C04-PROP-10 keep
  their IDs and are now the approved requirements and acceptance cases.

The decision is not a specialist approval. It authorizes no implementation and
changes no gate.

## 3. Repository inspection performed

**Documents inspected:**

- All P1-C04 specification, architecture, task, traceability, decision and
  Phase 0 records.
- The current [Phase 1 task list](AIOS-PHASE-1-TASKS.md), the
  [implementation inventory](../sdd/02-architecture/IMPLEMENTATION-INVENTORY.md),
  the [master roadmap](../sdd/08-roadmap/MASTER-ROADMAP.md) and the
  [SEC-003 approval register](../sdd/features/keycloak-infrastructure/approval-register.md).
- The [R1 readiness result](AIOS-P1-C01-R1-EXECUTION-RESULT.md), the
  [P1-C03 report](AIOS-P1-C03-EXECUTION-RESULT.md) and the
  [API specification](../sdd/04-data-api/API-SPECIFICATION.md).

**Source inspected (read only):**

- API: `ManualTaskService`, `createTaskRouter`, route registration, the
  `Task` model and the core and trusted-authorization migrations.
- Validation and error handling: validation helpers, `AppError` codes, the
  error and request-logging middleware and the development identity adapter.
- Tests: the task route contract test.
- Angular: `TasksPage` and `TaskApiService`, plus the representative
  project and knowledge test specs.
- Comparison patterns: the project-service update pattern and the
  trusted-authorization TASK resolver.
- Scripts: the root, API and web `package.json` scripts.

Every target named in the sequence was confirmed against source. See the
[verified-target audit](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md#3-repository-audit--verified-targets).
No source file was executed, imported or changed.

## 4. Files created or modified

Created:

- [AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md)
  (AIOS-P1-C04-SEQ-001): approved-scope summary, verified-target audit,
  discrepancies and open items, sequencing rationale, slices S1-S5 with every
  required field, cross-slice compatibility, first-slice readiness and stop
  boundary.
- This planning result.

Appended dated sections; earlier text is unchanged:

| Document | Added section |
|---|---|
| [Decision and approval register](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md) | Section 6: Product Owner scope decision. Section 7: approval-readiness matrix, S5 prerequisites, Product Owner authorizations still required, and the unchanged gate table. |
| [Specification](AIOS-P1-C04-SPEC.md) | Section 10: approved scope record. |
| [Architecture and design](AIOS-P1-C04-ARCHITECTURE-DESIGN.md) | Section 11: design review package pointer; design not approved. |
| [Task tracker](AIOS-P1-C04-TASKS.md) | Section 8: implementation task register with dependencies and statuses. |
| [Traceability and acceptance](AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md) | Section 7: requirement, slice, acceptance and test-case traceability. |
| [Phase 0 report](AIOS-P1-C04-EXECUTION-RESULT.md) | Section 15: pointer to this result. |
| [Phase 1 task list](AIOS-PHASE-1-TASKS.md) | Dated P1-C04 approved-scope section. |
| [Implementation inventory](../sdd/02-architecture/IMPLEMENTATION-INVENTORY.md) | Dated section; no module status changed. |
| [Master roadmap](../sdd/08-roadmap/MASTER-ROADMAP.md) | Dated subsection inserted before *Release gates*. No existing line was deleted or rewritten; the earlier "open" wording remains as history. |

No application source, test, manifest, lockfile, migration, configuration,
environment file or historical report was edited.

## 5. Proposed implementation sequence

I adjusted the proposed layer split (service first, then HTTP) into a
capability split (backend read, then backend write) for three reasons:

- The existing route test already exercises the real service over fake models
  through HTTP.
- A service-only slice would need a new harness or would leave unreachable
  methods.
- Read and write carry different risks that Security can review separately.

See the [rationale](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md#5-sequencing-rationale).

| Order | Slice / task | Objective | Changes (proposed) | Status |
|---|---|---|---|---|
| 1 | S1 / P1C04-IMPL-01 | Owner- and type-scoped manual-task detail, `GET /api/v1/tasks/:id` | Three existing API files; no new file | BLOCKED |
| 2 | S2 / P1C04-IMPL-02 | Pending-only title/description correction, `PATCH /api/v1/tasks/:id/metadata`, with one atomic predicated update | Same three files | BLOCKED |
| 3 | S3 / P1C04-IMPL-03 | Angular detail, edit, save, discard and read-only experience in `TasksPage` | Two existing web files; two new spec files, starting with characterization tests | BLOCKED |
| 4 | S4 / P1C04-IMPL-04 | Integrated offline regression, accessibility and responsive checks; API specification reconciliation | Tests only for gaps; documentation | BLOCKED; maximum VERIFIED (offline) |
| 5 | S5 / P1C04-IMPL-05 | Persisted, authenticated and cross-owner acceptance | Possibly a gated PostgreSQL integration test; no schema change | BLOCKED by environment gates |

The sequence records these discrepancies:

- D-01 to D-02: the expected gaps in detail and correction.
- D-03: no frontend task tests exist.
- D-04: the create flow trims the description and sends `''`.
- D-05: the project-service update pattern conflicts with the approved rules.
- D-06: the API specification omits the task routes.
- D-07: the Angular status union is narrower than the model's.
- D-08: the `tasks` table is shared with internal authorization foundations.
- D-09: fake-model tests cannot prove SQL atomicity.
- D-10: test-script environment loading.

It also records five open implementation items, OI-C04-01 to OI-C04-05. None
changes the approved scope.

## 6. Specialist approvals still pending

| Approval / authorization | Applies to | Status |
|---|---|---|
| AP-P1C04-ARCH-01 (Architecture) | S1, S2, S3; S5 design | PENDING; request package ready |
| AP-P1C04-SEC-01 (Security) | S1, S2, S3; S5 design | PENDING; request package ready |
| AP-P1C04-PRIV-01 (Privacy) | S1, S2, S3 | PENDING; request package ready |
| AP-P1C04-DBA-01 (DBA, new request) | S5 | PENDING; prerequisites not met |
| AP-P1C04-OPS-01 (Operations, new request) | S5 | PENDING; prerequisites not met |
| Product Owner per-slice implementation authorization | S1-S4 | NOT GRANTED |
| Product Owner authorization to run offline tests and builds | S1-S4 | NOT GRANTED |
| Product Owner database/runtime acceptance authorization | S5 | NOT GRANTED |
| Open items OI-C04-01 to OI-C04-05 | S1 (OI-C04-03), S2 (OI-C04-02, OI-C04-05), S3 (OI-C04-01, OI-C04-04) | OPEN |

S5 prerequisites all remain unmet:

- a verified isolated environment;
- a verified restricted `aios` role;
- approved synthetic identities;
- an explicitly enabled non-production identity;
- a safe test and rollback protocol.

Under R1 they stand at PARTIAL, NOT VERIFIED or NOT ENABLED. The `postgres`
role is never accepted as evidence. See the
[readiness matrix](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#7-specialist-approval-readiness-matrix-2026-12-01).

## 7. Existing gates (unchanged)

| Gate | Status |
|---|---|
| P1-DBROLE | BLOCKED (unchanged) |
| P1-RAG / native pgvector | BLOCKED (unchanged) |
| P1-PRODAUTH | BLOCKED (unchanged) |
| P1-INFRA | BLOCKED (unchanged) |
| P1-LIVEAI | BLOCKED (unchanged) |
| P1-AGENT-PUBLIC | BLOCKED (unchanged) |
| SEC-003: SEC-SEC003-01/02, ENG-SEC003-01/02, DBA-SEC003-01/02, OPS-SEC003-01/02/03 | PENDING (unchanged) |
| P1-C01, P1-C02, P1-C03 | PARTIAL (unchanged); R1 NOT_READY (unchanged) |

P1-C03 keeps all its recorded limitations:

- four formats only;
- no Collection entity;
- no native pgvector persistence;
- no semantic retrieval;
- no real citations;
- no Knowledge-to-Assistant integration;
- authenticated persistence and cross-owner browser verification unverified.

Continuation C4 is not P1-C04. OJ-A1 and OJ-A4 remain separate, proposed and
unauthorized.

## 8. First candidate slice and eligibility

**S1 / P1C04-IMPL-01, owner- and type-scoped manual-task detail.**

**Eligible to start: NO. Status: BLOCKED.**

- **Satisfied:**
  - The Product Owner scope decision is recorded.
  - Requirements are traced to the slice.
  - Targets are verified in source.
  - No schema, dependency or configuration change is needed (static check).
- **Blocking:**
  - AP-P1C04-ARCH-01, AP-P1C04-SEC-01 and AP-P1C04-PRIV-01 have no reviewer
    evidence.
  - No separate Product Owner implementation and test authorization names S1.
- **To resolve with the reviews:** OI-C04-03 (query-string policy).

DBA, Operations and environment gates are not needed for offline S1. See the
[first-slice readiness assessment](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md#9-first-slice-readiness-assessment).

## 9. Security and privacy findings (static planning review only)

These are planning observations, not specialist approvals.

- The existing `ManualTaskService.finish` already uses the atomic
  owner/type/id/pending predicate that S2 should follow.
- Identity comes only from trusted `request.context.userId` and is checked
  before ID validation.
- The error and request-logging middleware does not log request bodies. Task
  UUIDs appear in logged request paths, as they already do for the existing
  PATCH.
- The six-field DTO projection excludes execution fields (`input`, `output`,
  `error`, `startedAt`, `completedAt`) and links.
- The shared `tasks` table is also read by the internal trusted-authorization
  resolver without a type filter. P1-C04 must not change ID, owner, type or
  status semantics (D-08).
- Metadata correction overwrites in place with no application edit history.
  Copies in backups and write-ahead logs fall under unchanged, unreviewed
  operational policy.

## 10. Checks executed and results

All checks were file-only documentation and preservation checks. They used a
one-off Node standard-library script and
`git --no-pager diff --no-index --numstat --ignore-space-at-eol` against
pre-edit copies.

| Check | Result |
|---|---|
| Local links and heading/line anchors in the 11 created or edited documents | PASS: 225 local links resolved, including 78 heading anchors and 25 line anchors; 0 failures |
| Table well-formedness (consistent column counts) | PASS: 62 tables, 623 rows; 0 column-count or delimiter errors |
| Traceability: 7 approved requirements, 10 acceptance cases, unique test-case definitions | PASS: each of P1C04-PROP-01..07 has one §7.1 row; each of AC-C04-PROP-01..10 has one §7.2 row; 44 unique test-case definitions, all 44 traced and no undefined references; the 41 acceptance-case definitions before §7 remain unique |
| Append-only preservation | PASS: 8 documents keep their pre-edit bytes as an exact prefix; the roadmap section was inserted before `## Release gates`, and line diffs show 0 deleted lines in all 9 edited documents |
| Protected-file preservation | PASS: 1,712 baseline file hashes unchanged and none missing; the only new files are the 2 documents listed in §4; size and modification time unchanged for 2 environment files, whose contents were not read |

These are file checks only. They are not application tests, database
verification or acceptance.

## 11. Checks not run and reasons

| Category | Result and reason |
|---|---|
| Unit, API contract and integration tests | NOT_RUN: test execution not authorized; no application change exists. |
| Frontend tests | NOT_RUN: not authorized; no UI change exists. |
| Build and type-check | NOT_RUN: builds not authorized; documentation only. |
| Database-backed tests | BLOCKED: database operations prohibited; P1-DBROLE and R1 prerequisites unmet. |
| Authenticated browser and cross-owner tests | BLOCKED: no authorized persisted environment or synthetic identities. |
| Security and privacy verification | Static planning review only; no specialist sign-off. |
| Manual acceptance | NOT_RUN: the behavior is not implemented. |
| Docker, Keycloak, provider, deployment | NOT_RUN: prohibited and not needed. |

## 12. Remaining limitations

- Planned endpoints, UI and tests do not exist. Every acceptance case is
  NOT_RUN or BLOCKED.
- The `T-S*` test cases exist only in the plan.
- Route contracts depend on Architecture and Security review, and some
  details are still open items.
- Deployed schema compatibility, SQL atomicity under PostgreSQL and the
  `updatedAt` behavior are unverified (D-09).
- The API specification still omits the existing task routes (D-06),
  deferred to S4.
- Without S5, P1-C04 can reach at most PARTIAL.

## 13. Change summary

Documentation only:

- 2 new Markdown documents.
- 9 existing Markdown documents with appended or inserted dated sections and
  no deleted lines: 334 lines added and 0 deleted in total (decisions 93,
  traceability 56, architecture 38, Phase 1 tasks 34, task register 30,
  specification 26, roadmap 22, inventory 21, P1-C04 execution result 14).
- 0 application, test, configuration, migration, manifest or environment
  files.

## 14. Recommended next action and stop

1. Route the review package to Architecture (AP-P1C04-ARCH-01), Security
   (AP-P1C04-SEC-01) and Privacy (AP-P1C04-PRIV-01). Record each reviewer's
   role, date, decision and conditions.
2. Resolve OI-C04-03 with those reviews.
3. If the reviews approve, the Product Owner issues a separate S1
   implementation instruction that names the permitted files, the offline
   verification commands and the stop point.

**STOP. No application code may change until the specialist reviews are
recorded and the Product Owner separately authorizes S1.**

## 15. Acceptance coverage review (2026-12-01)

The initial drafting checks and change totals in sections 10 and 13 are
preserved as historical results. This follow-up reviews acceptance completeness,
not just the presence of test IDs in a traceability table.

Two gaps were confirmed in the draft and corrected:

1. AC-C04-PROP-05 already required completion **and** cancellation race
   protection, but T-S2-08 and T-S5-03 described completion only. Both now
   require separately reported completion-wins and cancellation-wins
   subcases: a 409 and no metadata overwrite of the post-transition record.
   Fake-model assertions remain distinct from blocked PostgreSQL evidence.
2. AC-C04-PROP-06 already required usable keyboard controls and narrow layout,
   but T-S4-08 was optional. It is now required rendered UI evidence at 320
   CSS pixels wide, with explicit readability, overflow, focus and keyboard
   checks. Separate local UI/browser authorization is still NOT GRANTED.
   Without that evidence S4 cannot be VERIFIED and AC-C04-PROP-06 is incomplete.

Updated documents: the [sequence](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md),
[traceability](AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md),
[approval matrix](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md),
[task register](AIOS-P1-C04-TASKS.md), and this report. Existing test IDs are
retained; there are still 44 planned test-case definitions, with both race
variants explicitly required under the two race case IDs.

The source recheck confirmed the current service, routes, model, route
registration, validation/authentication/error helpers, Angular page/client
and route test still provide only the existing manual-task operations.
The approved specification, inventory, Phase 1 gates and SEC-003 records
were also rechecked. No new implementation or specialist evidence was found.

File-only verification: **PASS**.

- 11 planning-package documents checked: 231 local links, 78 heading anchors,
  25 source-line anchors, and 62 tables with 623 rows.
- All 7 approved requirements, 10 acceptance mappings and 44 unique planned
  test definitions traced; the 41 earlier acceptance definitions remain
  unique. Both required race variants and the required narrow-viewport check
  were checked explicitly, not inferred from test-ID presence.
- Against the pre-repair snapshot, 1,718 other files retain their SHA-256
  hashes; only the five documents named above changed, with no added or
  removed workspace files. Size and modification time of the two environment
  files are unchanged; their contents were not read.
- Historical acceptance/task sections and the exact Product Owner decision
  remain unchanged; this report update is append-only. S1's readiness text
  also clarifies that fake-model contract verification is not persisted
  ownership or runtime evidence.
- The one-off documentation validator initially stopped on a section-parsing
  error; its heading boundary was corrected and the complete file-only check
  then passed. This was not an application test failure.

No application tests, builds, browser checks, database or infrastructure
operations were run. All specialist approvals remain PENDING, all existing
gates are unchanged, and S1 remains BLOCKED. Stop for Product Owner review
and separate implementation authorization.

## 16. S1 review-package preparation (2026-12-01)

The Product Owner subsequently authorized S1 implementation conditionally,
subject to the required specialist reviews and their conditions. The
[approval register](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#8-s1-specialist-review-requests-and-conditional-authorization-2026-12-01)
records that authorization without treating it as an Architecture, Security
or Privacy approval. Those three approvals are now tracked as
`PENDING_REVIEW`; reviewer fields remain blank.

The [S1 review package execution report](AIOS-P1-C04-S1-REVIEW-PACKAGE-EXECUTION-REPORT.md)
records the source audit, package paths, discrepancies and stop conditions.
Offline API test/typecheck authorization remains separate and NOT GRANTED.
S1 remains BLOCKED until all specialist decisions/conditions and OI-C04-03
are resolved. No source, tests, builds, database or infrastructure were
executed or changed.
