# AIOS Personal Master Roadmap

**Document ID:** AIOS-ROADMAP-001  
**Status:** Proposed dependency-aware ordering; no dates or completion estimates assigned

## Sequencing principles

The roadmap is a dependency order, not a commitment or estimate. Product Owner approval is required for scope and acceptance; architecture/security approval is required at trust boundaries. Complete, verified prerequisites before enabling dependent runtime behavior.

## Tracks and dependencies

| Track | Work | Prerequisites / gate | Classification |
|---|---|---|---|
| 0. Baseline governance | Review/ratify this SDD baseline; decide success metrics, identity, data locality, retention, and initial-release completeness. | Product Owner decisions; security owner review | Requires product decision |
| 1. Runtime trust and operations | Verify restricted DB role; define production identity and trusted resource/policy/grant/audit composition; validate migrations under least privilege; set backup/restore and retention controls. | Authorized identity/DB operations; no admin-role substitute | Remaining core / blocked |
| 2. Personal assistant experience | Specify and verify complete conversation/clarification/error experience, user settings, privacy UX, and supported modality scope. | Track 0; Track 1 identity | Remaining core |
| 3. User-controlled memory | Approve review/correction/export/deletion lifecycle and retention; connect authorized retrieval to assistant only with transparent UX and tests. | Tracks 0–1 | Remaining core |
| 4. Knowledge retrieval | Provision compatible pgvector and restricted role; specify embedding identity/versioning and retrieval evaluation; implement native vector persistence, authorized search, citations, and quality tests. | Track 1 plus pgvector installation | Infrastructure blocked |
| 5. Production agent execution | Decide adapter scope; wire production trust providers only after independent authorization, approval, operational and security review. | Tracks 0–1; agent foundations; reviewed adapters | Remaining core / security gate |
| 6. Computer/browser and workflow | Specify capability-specific computer/browser adapters and workflow runtime, approval UX, queue/worker, safe retry/recovery, notification, and audit. | Tracks 1, 5; desktop/product decisions | Deferred |
| 7. Desktop and hybrid operation | Select desktop framework and define local/cloud data/control-plane boundaries, sync/conflict, encryption, offline behavior, and backup/restore. | Product decision; Tracks 1–3 | Deferred |
| 8. Platform and integrations | Define connector registry, secret lifecycle, least-privilege scopes, health/diagnostics, usage/cost and update policy. | Tracks 0–1; connector threat models | Future enhancement |

No phase dates, velocity estimates, or release target are asserted. The first actionable dependency is Product Owner review of the updated identity decision package; broader application-data locality/synchronization remains open. Then resolve the restricted database role and production trust boundary. The pgvector work remains separately blocked and must not be bypassed with JSONB similarity.

### Phase 1 local application slice

The [Phase 1 package](../../implementation/AIOS-PHASE-1-SPEC.md) records an application-only increment: owner-scoped project routes/UI, explicit user-memory review/correction/archive UI, truthful health status, and a disabled-by-default development identity bridge. Its API unit, web test, typecheck, and web build results are recorded in the [execution report](../../implementation/AIOS-PHASE-1-RESULT.md). This makes project and user-memory workflows testable at the application boundary; it does not close production identity, memory export/deletion/retention, semantic retrieval, restricted-role, or operations requirements. Those gates remain unchanged.

### Full Phase 1 continuation

The [continuation](../../implementation/AIOS-PHASE-1-EXECUTION-RESULT.md)
verified the 14-destination browser workspace, tab-local sequential text
workflows, live dependency health and deterministic Node→Python inference.
Protected manual tasks, knowledge browsing, provider metadata and assistant
management are wired; [authorized browser success cases](../../implementation/AIOS-PHASE-1-ACCEPTANCE-TESTS.md#observed-browser-outcomes)
remain blocked without a verified isolated synthetic owner. Next: repeat those
positive-path cases in an approved environment and verify the restricted DB
role separately. Do not count capability guides or local text operations as
Track 5–7 production execution. Release remains `PHASE1_PARTIAL`.

### Production identity and authorization specification

`AIOS-SPEC-SEC-002` (Draft) documents production identity, ownership, policy/grant, approval, audit, database-role and service-to-service boundaries. Product Owner decisions dated 2026-11-24 select self-hosted Keycloak, independent Keycloak instances for each local installation and cloud, no automatic account linking/identity synchronization, Node.js BFF browser auth (secure HTTP-only cookies, server-managed sessions, server-side provider tokens and CSRF protection), and desktop authentication through each desktop client's associated local Node.js BFF. These decisions do not constitute Security/Engineering/DBA/Operations approval or enable routes/execution. Desktop shell, IPC/transport, endpoint binding and session-recovery details remain pending validation. See the [approval register](../features/production-identity-authorization/approval-register.md). The current configured 365-day audit-expiry default is not an approved retention policy; reconcile it before production use. Restricted `aios` role and migration privileges remain unverified.

Implementation remains blocked on the remaining technology decisions and acceptance gates in [the feature decision register](../features/production-identity-authorization/decisions.md) and [acceptance tests](../features/production-identity-authorization/acceptance-tests.md). No PROMPT-043 or production agent/action enablement is authorized by this roadmap entry.

### Keycloak infrastructure and deployment foundation

`AIOS-SPEC-SEC-003` specifies the infrastructure foundation for the already selected self-hosted Keycloak provider: independent local instances, a separate cloud instance, Node.js BFF integration, distinct Keycloak PostgreSQL databases/roles, secrets, TLS/proxy boundaries, bootstrap, monitoring, backups and recovery. The root Compose baseline currently has PostgreSQL and Redis only; no Keycloak service or deployment is implemented. Product Owner responses are recorded in the [SEC-003 decision register](../features/keycloak-infrastructure/decisions.md), [approval register](../features/keycloak-infrastructure/approval-register.md), and [SR-002 owner decision closure](../features/keycloak-infrastructure/reviews/owner-product-owner-review.md): DEC-SEC003-01 selects tenant-per-realm for cloud in addition to one AIOS realm per independent instance and `master` administration; DEC-SEC003-02 selects a shared local PostgreSQL server per installation with separate databases/roles, subject to DBA/Operations validation; DEC-SEC003-03 selects self-managed cloud PostgreSQL subject to named-owner and evidence requirements. DEC-SEC003-04/05 remain candidate directions only; DEC-SEC003-06/07 preserve Product Owner directions with details deferred. The [SR-003 privacy review](../features/keycloak-infrastructure/reviews/privacy-review.md), [evidence matrix](../features/keycloak-infrastructure/reviews/evidence-closure-matrix.md), [technical evidence plan](../features/keycloak-infrastructure/reviews/technical-evidence-plan.md), [Product Owner follow-up](../features/keycloak-infrastructure/reviews/product-owner-follow-up-sr003.md), and [25-scenario test plan](../features/keycloak-infrastructure/reviews/acceptance-test-plan.md) are documentation only; privacy decisions and all nine specialist approvals remain open. High availability is not assumed, and no availability/HA claim is approved. Do not install Keycloak or modify Compose, PostgreSQL, credentials or application code until an approved implementation task exists.

SR-005 added current architecture and candidate compatibility evidence. SR-005-R1.1 later recorded an intermittently available Docker Engine and a successful read-only inventory snapshot, but Windows available memory was 0.801 GiB against a 4.75 GiB planning precondition. The isolated database/Keycloak experiment remains unexecuted and blocked by host capacity; the exact proposed plan has only conditional future approval after every preflight passes. BFF/OIDC, backup restore, network, and operational tests remain not run. See the [SR-005 evidence package](../features/keycloak-infrastructure/reviews/technical-architecture-verification-sr005.md), [R1.1 readiness result](../features/keycloak-infrastructure/reviews/AIOS-SEC-003-SR-005-R1-1-RESULT.md), and [SR-006 consolidated review](../features/keycloak-infrastructure/reviews/AIOS-SEC-003-SR-006-RESULT.md). All nine specialist approvals and independent privacy review remain open; no implementation is authorized.

### OpenJarvis architecture & reuse assessment (documentation only)

The [OpenJarvis architecture & reuse assessment](../02-architecture/OPENJARVIS-REUSE-ASSESSMENT.md) (2026-12-01, `AIOS-ARCH-OJ-001`) is an advisory design reference. It is based on static review of OpenJarvis at commit `3b143af`.

- **What stays the same:** AIOS remains the product and source of truth. No track classification, ordering or release status in this roadmap changed.
- **What the assessment recommends:** adapting selected interface and design patterns into existing AIOS contracts:
  - Egress-aware provider fallback.
  - Typed, versioned registries.
  - Tool risk metadata with mandatory authorization and confirmation.
  - Retrieval rank fusion over PostgreSQL full-text search and native pgvector.
  - A privacy-first trace policy.
- **What it rejects:** OpenJarvis as a runtime or a second backend, and its non-PostgreSQL durable stores.
- **Proposed milestones are not authorized:**
  - OJ-A1..A7 still need Product Owner and specialist approval.
  - OJ-A5 (retrieval fusion) is blocked on native pgvector (Track 4). In-memory or non-pgvector stores must not be used to bypass that blocker.
  - OJ-A7 (optional local inference spike) needs explicit local-inference authorization, adequate host capacity and Security/Operations review.
- **Phase 1 status is unchanged:** P1-C03 remains PARTIAL and P1-C04 has not started.

### P1-C04 / OJ-A1 / OJ-A4 specification preparation (documentation only)

The Product Owner authorized specification preparation, recorded in the
[preparation result](../../implementation/AIOS-P1-C04-SPEC-PREPARATION-RESULT.md).
The repository does not establish P1-C04's functional scope; the Phase 1
continuation task named C4 is not inferred to be milestone P1-C04. The
[scope record](../../implementation/AIOS-P1-C04-SPEC.md) leaves that question
open. OJ-A1 and OJ-A4 are proposed specification artifacts, not implementation
authorization. No track ordering, module status, milestone history or blocker
changed. P1-C03 remains PARTIAL; P1-C04, OJ-A1 and OJ-A4 implementation are
NOT AUTHORIZED. OJ-A5 remains blocked on Track 4 prerequisites and OJ-D1
through OJ-D5 remain deferred.

### P1-C04 approved scope and implementation sequencing (2026-12-01, documentation only)

The scope question recorded as open in the subsection above was resolved
afterwards. On 2026-12-01 the Product Owner selected **P1-C04: Manual Task
Inspection and Correction — Candidate v1**
([DEC-P1C04-01](../../implementation/AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01)).
The [implementation sequence](../../implementation/AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md)
splits P1-C04 into five slices:

1. S1: backend task detail.
2. S2: backend pending-only metadata correction.
3. S3: Angular detail and edit.
4. S4: offline regression and documentation.
5. S5: persisted and authenticated acceptance.

All five slices are BLOCKED pending Architecture, Security and Privacy review
and separate Product Owner implementation authorization. S5 also needs DBA and
Operations review, P1-DBROLE, and the R1 environment prerequisites.

No track ordering, module status, milestone history or blocker changed.
P1-C03 remains PARTIAL. OJ-A1 and OJ-A4 remain separate and NOT AUTHORIZED.

### P1-C04 S1 specialist review package (2026-12-01, documentation only)

The Product Owner conditionally authorized S1 implementation, subject to
the Architecture, Security and Privacy reviews. Their request documents are
prepared and tracked as `PENDING_REVIEW`; S1 remains BLOCKED. Separate
offline test/typecheck authorization remains NOT GRANTED. No roadmap
milestone, gate or implementation status changed. See the
[S1 review-package report](../../implementation/AIOS-P1-C04-S1-REVIEW-PACKAGE-EXECUTION-REPORT.md).

## Release gates

- Each accepted requirement maps to a spec, design, implementation task, test, and result.
- Required migration and integration tests pass in a least-privilege isolated environment.
- No production readiness claim while auth/policy/approval/audit or recovery behavior is incomplete.
- High-impact action adapters require threat modeling, approval UX, explicit user control, verification, and rollback/uncertainty semantics.
