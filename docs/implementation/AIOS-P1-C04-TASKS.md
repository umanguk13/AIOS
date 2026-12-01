# AIOS P1-C04 / OJ-A1 / OJ-A4 — Task Breakdown

**Task set:** AIOS-P1-C04-TASKS-001  
**Status:** Specification preparation tasks completed; all implementation tasks proposed and gated  
**Prepared:** 2026-12-01

## 1. Scope rule

P1-C04 has no repository-established functional scope. The `C4` row in the
Phase 1 continuation task list is a separate continuation item and is not
milestone P1-C04. See [scope record](AIOS-P1-C04-SPEC.md). Therefore this set
does not invent P1-C04 implementation tasks. The OJ-A1 and OJ-A4 tasks below
are proposals only and require separate authorization.

## 2. Task status terms

- **DONE — DOCUMENTATION ONLY:** this specification-preparation artifact was
  completed; it does not imply implementation.
- **PROPOSED — NOT AUTHORIZED:** implementation work may be considered after
  review; no work may start under this task set.
- **BLOCKED:** named decision, approval or prerequisite is missing.
- **DEFERRED:** outside the authorized package.

## 3. Specification preparation work

| Task ID | Parent | Objective / expected files | Dependencies | Completion criteria | Verification | Implementation-gated | Required approvals | Status |
|---|---|---|---|---|---|---|---|---|
| PREP-01 | P1C04-SCOPE-001 | Compare canonical Phase 1 task list, P1-C03 result, roadmap, inventory and existing code/contracts; record scope findings in `AIOS-P1-C04-SPEC.md`. | None | Distinguish C4 continuation from P1-C04; record missing scope as unresolved. | Source/document cross-check. | No; documentation only | None beyond PO authorization for spec preparation | DONE — DOCUMENTATION ONLY |
| PREP-02 | OJA1-REQ-01, OJA1-REQ-02, OJA1-REQ-03, OJA1-REQ-04, OJA1-REQ-05, OJA1-REQ-06, OJA1-REQ-07, OJA1-REQ-08, OJA1-REQ-09, OJA1-REQ-10, OJA1-REQ-11, OJA1-REQ-12, OJA1-REQ-13, OJA1-REQ-14 | Prepare `docs/sdd/features/oj-a1-inference-provider/spec.md` against current Node/Python contracts and OJ-001. | PREP-01 | Every OJ-A1 requirement has rationale, priority, source, dependencies, acceptance, security/privacy, verification and approval. | Content and link validation. | No; documentation only | No specialist approval is implied | DONE — DOCUMENTATION ONLY |
| PREP-03 | OJA4-REQ-01, OJA4-REQ-02, OJA4-REQ-03, OJA4-REQ-04, OJA4-REQ-05, OJA4-REQ-06, OJA4-REQ-07, OJA4-REQ-08, OJA4-REQ-09, OJA4-REQ-10, OJA4-REQ-11, OJA4-REQ-12, OJA4-REQ-13, OJA4-REQ-14 | Prepare `docs/sdd/features/oj-a4-trace-privacy/spec.md`; preserve retention decisions as open. | PREP-01 | Event, field, access, storage, delivery and retention requirements are explicit; no retention duration selected. | Content and link validation. | No; documentation only | No specialist approval is implied | DONE — DOCUMENTATION ONLY |
| PREP-04 | P1C04-SCOPE-001 | Create design, traceability/acceptance, task and decision/approval records and dated result. | PREP-02, PREP-03 | Package links resolve; no historical report or status is rewritten. | Documentation-only review. | No; documentation only | None beyond PO authorization for spec preparation | DONE — DOCUMENTATION ONLY |

## 4. Proposed implementation task register

All rows below are **PROPOSED — NOT AUTHORIZED**. Paths name likely targets
based on existing source; they are not permission to change them. New paths
and any model/schema/API work require the listed design approval.

| Task ID | Parent requirement | Objective | Expected files/modules (evidence-based targets only) | Dependencies | Completion criteria | Tests required | Implementation-gated | Specialist approvals | Status |
|---|---|---|---|---|---|---|---|---|---|
| P1C04-IMPL-00 | P1C04-SCOPE-001 | Define the actual P1-C04 product scope and acceptance boundary. | `AIOS-P1-C04-SPEC.md`, relevant module spec and traceability docs; no source files until scope is accepted. | Explicit PO scope decision. | User value, in/out scope, success measures, dependencies and measurable acceptance are accepted; requirements map to existing module/status evidence. | Documentation validation. | Yes; requires subsequent explicit implementation authorization. | PO; Architecture; other specialists based on chosen scope. | BLOCKED |
| OJA1-IMPL-01 | OJA1-REQ-01, OJA1-REQ-02, OJA1-REQ-06, OJA1-REQ-07, OJA1-REQ-08, OJA1-REQ-12, OJA1-REQ-14 | Extend typed provider/model metadata and config validation while retaining provider isolation. | `services/api/src/services/llm/llm.provider.ts`, `llm.types.ts`, `llm.errors.ts`, `llm.registry.ts`, `router/`, provider tests. | OJ-A1 spec accepted; OJ-A4 field policy; locality and health decisions. | Existing adapters remain compatible; invalid capabilities/locality fail closed; no secret exposure or new runtime. | Contract/config/registry tests; root typecheck; API tests. | Yes | Architecture; Security; Privacy; Operations; PO for open policy. | PROPOSED — NOT AUTHORIZED |
| OJA1-IMPL-02 | OJA1-REQ-03, OJA1-REQ-04, OJA1-REQ-11 | Add optional streaming adapter/service contract and safe terminal semantics. | `services/api/src/services/llm/` and provider adapter/tests; Express route/controller only after transport is selected; Angular only if UI scope is approved. | OJA1-IMPL-01; transport/UX decision; BFF/session streaming review; OJ-A4 approved event schema. | Ordered terminal event contract, real cancellation, bounded timeout, no fallback after partial output; non-streaming providers continue to work. | Mock provider stream unit tests; API contract/cancel/disconnect tests; web tests if UI added. | Yes; P1-LIVEAI for external calls. | Architecture; Security; Privacy; PO; Engineering; SEC-002 BFF gate for protected browser transport. | PROPOSED — NOT AUTHORIZED |
| OJA1-IMPL-03 | OJA1-REQ-05, OJA1-REQ-08, OJA1-REQ-09, OJA1-REQ-10 | Add explicit locality-aware model routing and bounded fallback policy with typed context errors. | LLM router/types/errors, provider adapters and tests. | OJA1-IMPL-01; approved locality and egress decisions; P1-LIVEAI before live providers. | Default denies class crossing; only authorized configured crossing is recorded; explicit provider/model remains fixed; context overflow not transient fallback. | Unit tests for same-class, cross-class, denied/authorized cases, typed errors, and max attempt count. | Yes | PO; Architecture; Security; Privacy; P1-LIVEAI for live tests. | PROPOSED — NOT AUTHORIZED |
| OJA1-IMPL-04 | OJA1-REQ-13 | Add privacy-safe provider and stream metrics consistent with OJ-A4. | Existing logger, LLM service, future approved telemetry port. | OJ-A4-IMPL-01..02 and approved sink/retention; OJA1-IMPL-01..03. | Only allowlisted bounded metadata is emitted; no raw prompt/delta/response/secret; failure behavior follows OJ-A4. | Sentinel-leak tests, schema tests, telemetry-failure injection. | Yes | Privacy; Security; Operations; DBA if durable store. | PROPOSED — NOT AUTHORIZED |
| OJA4-IMPL-01 | OJA4-REQ-05, OJA4-REQ-06, OJA4-REQ-07, OJA4-REQ-08 | Select and implement a governed telemetry boundary only after decisions on purpose, identity, storage, access and retention. | `services/api/src/services/rag/contracts/pipeline.contracts.ts`; authorization services/model only if approved; migration only under separate task. | PO retention/storage/identity decisions; Privacy/Security/Operations review; DBA/restricted-role gate if DB storage. | Sink, access-control, deletion, backup and failure semantics are approved and demonstrated. | Schema/authorization/deletion/retention integration tests under an authorized isolated environment. | Yes; schema/DB implementation separately authorized. | PO; Privacy; Security; Operations; DBA; P1-DBROLE if DB access. | BLOCKED |
| OJA4-IMPL-02 | OJA4-REQ-01, OJA4-REQ-02, OJA4-REQ-03, OJA4-REQ-04, OJA4-REQ-09, OJA4-REQ-13 | Implement an allowlisted, content-free event serializer and safe diagnostic mapping. | `services/api/src/services/rag/contracts/`, LLM services/logging and focused tests. | OJA4-IMPL-01 boundary approval; OJ-A1 contract. | Prohibited fields cannot serialize; unknown nested metadata is rejected; no arbitrary error text. | Sentinel, malformed payload, bounds, and regression tests. | Yes | Privacy; Security; Architecture. | PROPOSED — NOT AUTHORIZED |
| OJA4-IMPL-03 | OJA4-REQ-10, OJA4-REQ-11, OJA4-REQ-12 | Instrument approved timing/token/cost fields with honest unknowns and non-blocking telemetry delivery. | LLM service/router/provider adapters; telemetry boundary and tests. | OJA4-IMPL-01..02; OJ-A1 streaming if TTFT/stream timing is included; cost-rate decision. | Definitions are reproducible; null unknown costs/usages; bounded async delivery; telemetry failure never fabricates success. | Deterministic clock, rate-source fixtures, missing usage, queue overflow and sink failure tests. | Yes | Privacy; Security; Operations; PO cost decision; DBA if storage. | PROPOSED — NOT AUTHORIZED |
| OJA4-IMPL-04 | OJA4-REQ-06, OJA4-REQ-08 | Implement owner/tenant-scoped reads and retention/deletion only after approvals. | Authorization service, persistence models/repositories and possible migrations. | OJA4-IMPL-01; P1-PRODAUTH; P1-DBROLE; final approved deletion/retention policy. | Cross-owner/tenant denial, access audit, timely purge, backup lifecycle and least-privilege evidence all pass. | Isolated DB/security/retention tests; no admin-role substitute. | Yes | PO; Privacy; Security; DBA; Operations. | BLOCKED |

## 5. Dependency and sequencing rules

1. Resolve P1-C04 scope before creating any P1-C04 implementation task.
2. OJ-A1 and OJ-A4 specification review may proceed as documentation, but
   implementation remains separately gated.
3. OJ-A1 precedes OJ-A2: provider/model contract design precedes OJ-A2
   registry/catalogue conventions if OJ-A2 is later authorized.
4. OJ-A4 is a prerequisite for OJ-A3 and OJ-A6. OJ-A3 must wait for both
   OJ-A2 and OJ-A4. OJ-A2/A3/A6 are not authorized by this package.
5. OJ-A5 implementation remains blocked by Track 4, native pgvector,
   embedding identity/versioning and P1-DBROLE.
6. OJ-A7 requires separate local-inference authorization and infrastructure,
   Security and Operations readiness. It is not scheduled here.
7. OJ-D1 through OJ-D5 remain deferred.

## 6. Existing blocked items (unchanged)

P1-DBROLE, P1-RAG, P1-PRODAUTH, P1-INFRA, P1-LIVEAI and P1-AGENT-PUBLIC
retain their existing status and gates. See [DECISIONS-AND-APPROVALS](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md).

## 7. Phase 0 execution request (2026-12-01)

The new request authorizes scope reconciliation first, not an inferred
functional scope. OJ-A1/OJ-A4 remain separate proposed milestones and none of
their implementation rows above is eligible through this request. All
earlier preparation statuses remain historical.

New execution-tracker entries use `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`,
`IMPLEMENTED`, `VERIFIED`, `ACCEPTED`. `VERIFIED` always names its evidence
boundary; only an actual acceptance decision can produce `ACCEPTED`.

| Task ID | Objective | Current outcome / evidence | Status |
|---|---|---|---|
| P1C04-P0-01 | Inspect authoritative records and reusable source; prepare a concrete scope proposal and PO decision request without application changes. | [Candidate v1](AIOS-P1-C04-SPEC.md#9-candidate-scope-v1-manual-task-inspection-and-correction), [decision request](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#5-phase-0-product-owner-decision-request-2026-12-01), and [Phase 0 report](AIOS-P1-C04-EXECUTION-RESULT.md); documentation checks passed, 395 protected files unchanged. Documentation only, not product acceptance. | VERIFIED |
| P1C04-IMPL-00 (existing scope gate) | Lock the actual business scope and acceptance boundary, distinct from continuation C4 and OJ work. | Candidate v1 is proposed, not selected. DEC-P1C04-01 remains open; no application implementation is eligible. | BLOCKED |

No Phase 1 implementation sequence is approved or created yet. After an
explicit scope decision, plan small vertical slices with existing/new files,
API/service/UI and persistence impact, dependencies, security, acceptance,
tests, required approvals and rollback. Identify the first eligible slice
only after checking its approvals; stop for Product Owner review after that
slice rather than proceeding automatically. No release, migration or
environment authorization is implied by completing P1C04-P0-01.

## 8. Implementation task register (2026-12-01)

This section is append-only. Section 7 rows and statuses are preserved as
history; this register supersedes them as the current tracker. Scope source:
[DEC-P1C04-01](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01)
(`ACCEPTED_BY_PRODUCT_OWNER`, 2026-12-01). Slice details are in the
[implementation sequence](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md#7-slice-details).
Statuses use the section 7 vocabulary.

| Task ID | Slice | Objective | Expected files (proposed; none changed) | Depends on | Required approvals and gates | Verification boundary once authorized | Status |
|---|---|---|---|---|---|---|---|
| P1C04-IMPL-00 | — | Lock P1-C04's business scope and acceptance boundary. | P1-C04 SDD documents only | Product Owner decision | Product Owner (recorded); AP-P1C04-ARCH-01 still pending for the design | Documentation | VERIFIED: Product Owner scope decision recorded in the decision register. Not ACCEPTED; Architecture review pending. |
| P1C04-P1-01 | — | Plan implementation: sequence, slices, traceability, approval-readiness matrix and first-slice assessment. | [Sequence](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md), [planning result](AIOS-P1-C04-PLANNING-RESULT.md) and appended sections | P1C04-IMPL-00 | None beyond this documentation-only instruction | File-only documentation validation | VERIFIED: documentation only; see the [planning result](AIOS-P1-C04-PLANNING-RESULT.md) |
| P1C04-IMPL-01 | S1 | Owner- and type-scoped manual-task detail (backend read) | `services/api/src/services/tasks/manual-task.service.ts`, `services/api/src/routes/task.routes.ts`, `services/api/src/routes/task.routes.test.ts` | P1C04-IMPL-00, P1C04-P1-01 | AP-P1C04-ARCH-01, AP-P1C04-SEC-01, AP-P1C04-PRIV-01 (all PENDING); OI-C04-03; Product Owner implementation and test authorization (NOT GRANTED) | Offline fake-model API tests and root typecheck | BLOCKED |
| P1C04-IMPL-02 | S2 | Pending-only title/description correction (backend write) | Same three files | P1C04-IMPL-01 | Same reviews; OI-C04-02 and OI-C04-05; Product Owner implementation and test authorization | Offline fake-model API tests and root typecheck | BLOCKED |
| P1C04-IMPL-03 | S3 | Angular detail, edit, save, discard and read-only experience | `apps/web/src/app/core/services/task-api.service.ts`, `apps/web/src/app/features/tasks/tasks.page.ts`; new `tasks.page.spec.ts`, `task-api.service.spec.ts` | P1C04-IMPL-01, P1C04-IMPL-02 | Same reviews; OI-C04-01 and OI-C04-04; Product Owner implementation and test authorization | Offline Vitest and Angular build | BLOCKED |
| P1C04-IMPL-04 | S4 | Integrated offline regression, accessibility and responsive checks; reconcile API specification | Tests only if gaps are found; `docs/sdd/04-data-api/API-SPECIFICATION.md`; P1-C04 trackers | P1C04-IMPL-01, P1C04-IMPL-02, P1C04-IMPL-03 | Product Owner test and build authorization; separate local UI/browser authorization for required T-S4-08 | Offline suites plus required keyboard/narrow-viewport evidence; missing or skipped T-S4-08 prevents VERIFIED. Maximum VERIFIED (offline), never ACCEPTED | BLOCKED |
| P1C04-IMPL-05 | S5 | Persisted, authenticated and cross-owner acceptance | Possibly a new gated `manual-task.postgres.integration.test.ts`; no schema change | P1C04-IMPL-04 | AP-P1C04-DBA-01 and AP-P1C04-OPS-01 (PENDING); P1-DBROLE; all R1 readiness items; database/runtime authorization; P1-INFRA if needed | Authorized isolated non-production database and API under the restricted `aios` role only | BLOCKED |

Dependency rules:

1. No slice starts without its recorded specialist reviews and a separate
   Product Owner authorization that names the slice.
2. Stop for Product Owner review after each slice. Never continue to the next
   slice automatically.
3. Milestone P1-C04 can become ACCEPTED only after S1-S4 are VERIFIED, S5
   passes under authorized prerequisites, and the Product Owner records an
   acceptance decision. Otherwise the furthest honest disposition is PARTIAL.
4. OJ-A1 and OJ-A4 rows in section 4 are unaffected and remain unauthorized.

## 9. S1 conditional authorization and review-package status (2026-12-01)

This is a dated, append-only status update; the prior task rows remain
historical. The Product Owner has conditionally authorized implementation
of S1 / P1C04-IMPL-01, subject to all required specialist review decisions
and conditions. It does not authorize implementation to begin before those
conditions are met.

| Task ID | Current status | Authorization / blocking evidence |
|---|---|---|
| P1C04-IMPL-01 / S1 | BLOCKED | Conditional Product Owner implementation authorization recorded in [decision register §8](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#8-s1-specialist-review-requests-and-conditional-authorization-2026-12-01). AP-P1C04-ARCH-01, AP-P1C04-SEC-01 and AP-P1C04-PRIV-01 remain PENDING_REVIEW. Resolve OI-C04-03 and any reviewer conditions. |

S1's three review request packages and [response summary](AIOS-P1-C04-S1-REVIEW-DECISIONS-SUMMARY.md)
are prepared. Authorization to run offline API tests or root typecheck is
**NOT GRANTED** and remains a separate Product Owner decision. Until that
authorization is recorded, do not run those checks. This status update does
not alter S2-S5, any existing gate, or the stop-after-slice rule.
