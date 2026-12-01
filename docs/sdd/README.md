# AIOS Spec-Driven Development Baseline

**Document ID:** AIOS-SDD-INDEX  
**Status:** Draft  
**Purpose:** Entry point for the product, architecture, module, security, roadmap, and SDD baseline. The more detailed implementation records under `docs/` remain authoritative evidence where linked.

## Product and principles

- [Product requirements](00-project/PRODUCT-REQUIREMENTS.md)
- [Product scope](00-project/PRODUCT-SCOPE.md)
- [Personas](00-project/USER-PERSONAS.md)
- [Glossary](00-project/GLOSSARY.md)
- [AIOS constitution](01-constitution/AIOS-CONSTITUTION.md)
- [Engineering principles](01-constitution/ENGINEERING-PRINCIPLES.md)
- [Security principles](01-constitution/SECURITY-PRINCIPLES.md)

## Architecture and implementation

- [System architecture baseline](02-architecture/SYSTEM-ARCHITECTURE.md)
- [Implementation inventory](02-architecture/IMPLEMENTATION-INVENTORY.md)
- [OpenJarvis architecture & reuse assessment](02-architecture/OPENJARVIS-REUSE-ASSESSMENT.md) — advisory, documentation only (2026-12-01); no status changes, no OpenJarvis code or dependency adopted
- [Module specifications](03-modules/)
- [Data model](04-data-api/DATA-MODEL.md)
- [API specification](04-data-api/API-SPECIFICATION.md)
- [AI architecture index](05-ai-intelligence/AI-ARCHITECTURE.md)
- [Security and privacy](06-security/SECURITY-AND-PRIVACY.md)
- [Feature specifications](features/)
- [Production Identity and Trusted Authorization Integration](features/production-identity-authorization/spec.md) — Product Owner decisions recorded; [approval register](features/production-identity-authorization/approval-register.md); specialist approvals pending
- [Keycloak Infrastructure and Deployment Foundation](features/keycloak-infrastructure/spec.md) — Draft; DEC-SEC003-01..03 have Product Owner selections subject to specialist validation; DEC-SEC003-04..07 remain candidate/deferred directions; [SR-003 privacy review](features/keycloak-infrastructure/reviews/privacy-review.md), [evidence matrix](features/keycloak-infrastructure/reviews/evidence-closure-matrix.md), and [test plan](features/keycloak-infrastructure/reviews/acceptance-test-plan.md) are open documentation; all specialist approvals remain pending
- [SEC-003 SR-003 evidence package](features/keycloak-infrastructure/reviews/technical-evidence-plan.md) — [Product Owner follow-up](features/keycloak-infrastructure/reviews/product-owner-follow-up-sr003.md); [result report](../implementation/AIOS-SEC-003-SR-003-RESULT.md); all 25 supplemental scenarios are `NOT_RUN`; no implementation is authorized
- [SEC-003 SR-004 Product Owner privacy decisions](features/keycloak-infrastructure/reviews/product-owner-privacy-decisions-sr004.md) — [follow-up register](features/keycloak-infrastructure/reviews/product-owner-follow-up-sr004.md), [data inventory](features/keycloak-infrastructure/reviews/privacy-data-inventory.md), [risk register](features/keycloak-infrastructure/reviews/privacy-risk-register.md), [evidence matrix](features/keycloak-infrastructure/reviews/evidence-closure-matrix.md), [prioritized evidence plan](features/keycloak-infrastructure/reviews/technical-evidence-plan.md), [specialist handoff](features/keycloak-infrastructure/reviews/specialist-review-handoff.md), and [result report](../implementation/AIOS-SEC-003-SR-004-RESULT.md); evidence and all specialist approvals remain pending
- [SEC-003 SR-005 technical evidence preparation](features/keycloak-infrastructure/reviews/technical-architecture-verification-sr005.md) — candidate Keycloak/PostgreSQL compatibility, blocked disposable DB/Keycloak experiments, and BFF/OIDC, secrets, backup, network, and operations evidence plans; [SR-005 gate matrix](features/keycloak-infrastructure/reviews/evidence-closure-matrix-sr005.md), [test results](../implementation/SR-005-TEST-RESULTS.md), and [result report](../implementation/AIOS-SEC-003-SR-005-RESULT.md); all nine formal gates remain pending and implementation is not authorized
- [SEC-003 SR-005-R1 partial result](features/keycloak-infrastructure/reviews/AIOS-SEC-003-SR-005-R1-RESULT.md) — Docker recovered; the recognized preexisting project remains untouched and low host memory stopped the experiment; no experiment was authorized or run by this session; all specialist gates remain pending
- [SEC-003 SR-005-R1.1 resource readiness](features/keycloak-infrastructure/reviews/AIOS-SEC-003-SR-005-R1-1-RESULT.md) — last recorded Windows available memory was 0.801 GiB against a 4.75 GiB planning precondition; exact disposable plan is conditionally approved for a future run only after all preflight gates pass; execution remains unauthorized
- [SEC-003 SR-006 consolidated review package](features/keycloak-infrastructure/reviews/AIOS-SEC-003-SR-006-RESULT.md) — [decision register](features/keycloak-infrastructure/reviews/SR-006-CONSOLIDATED-DECISION-REGISTER.md), [technical readiness](features/keycloak-infrastructure/reviews/SR-006-TECHNICAL-READINESS-ASSESSMENT.md), [specialist packages](features/keycloak-infrastructure/reviews/SR-006-SPECIALIST-APPROVAL-PACKAGES.md), [privacy and operations](features/keycloak-infrastructure/reviews/SR-006-PRIVACY-AND-OPERATIONS-READINESS.md), [dependency roadmap](features/keycloak-infrastructure/reviews/SR-006-DEVELOPMENT-DEPENDENCY-ROADMAP.md), and [open risks/evidence gaps](features/keycloak-infrastructure/reviews/SR-006-OPEN-RISKS-AND-EVIDENCE-GAPS.md); documentation only, all nine specialist gates remain pending
- [AIOS Phase 1 application package](../implementation/AIOS-PHASE-1-SPEC.md) — [implementation plan](../implementation/AIOS-PHASE-1-IMPLEMENTATION-PLAN.md), [task list](../implementation/AIOS-PHASE-1-TASKS.md), [acceptance tests](../implementation/AIOS-PHASE-1-ACCEPTANCE-TESTS.md), and [execution result](../implementation/AIOS-PHASE-1-RESULT.md); owner-scoped project and explicit user-memory workflows, development identity disabled by default, no production identity or infrastructure authorization
- [P1-C04 / OJ-A1 / OJ-A4 specification preparation](../implementation/AIOS-P1-C04-SPEC-PREPARATION-RESULT.md) — P1-C04 functional scope unresolved; OJ-A1 and OJ-A4 are proposed specifications only; implementation is not authorized
- [OJ-A1 inference provider contract](features/oj-a1-inference-provider/spec.md) — proposed Node LLM contract extension; no implementation authorization
- [OJ-A4 trace and telemetry privacy](features/oj-a4-trace-privacy/spec.md) — proposed content-minimizing policy; retention/deletion decisions remain open

## Delivery and traceability

- [SDD process](07-sdd-workflow/SDD-PROCESS.md)
- [Templates](07-sdd-workflow/)
- [Master roadmap](08-roadmap/MASTER-ROADMAP.md)
- [Implementation status](08-roadmap/IMPLEMENTATION-STATUS.md)
- [Deferred and blocked items](08-roadmap/DEFERRED-ITEMS.md)
- [Requirement traceability](09-traceability/REQUIREMENT-TRACEABILITY.md)
- [ADR index](adr/README.md)
- [Baseline result report](../implementation/AIOS-SDD-BASELINE-RESULT.md)

## Evidence and status convention

Status applies to the implementation evidenced in the current repository, not to the aspirational requirement:

- `IMPLEMENTED_AND_VERIFIED`: current source and a relevant current test or reproducible check support the claim.
- `IMPLEMENTED_WITH_LIMITATIONS`: source exists; material runtime, integration, or verification limitations remain.
- `PARTIALLY_IMPLEMENTED`: some behavior exists but does not satisfy the complete requirement.
- `DOCUMENTED_ONLY`: documentation exists without corresponding application implementation.
- `NOT_IMPLEMENTED`: no implementation evidence found.
- `BLOCKED`: a documented prerequisite prevents safe progress.
- `DEFERRED`: intentionally outside the current milestone.
- `REQUIRES_REVIEW`: evidence, product decision, or security review is insufficient.

Milestone reports are historical evidence. They are not represented as a fresh rerun unless this result report says so. Product requirements and proposals in this directory do not imply application behavior.

## Ownership and update policy

The Product Owner approves product scope, requirement changes, priorities, and unresolved behavior decisions. The engineering owner maintains architecture, data/API contracts, technical decisions, test links, and implementation status. Security-sensitive boundaries require review by the designated security owner before implementation.

Every implementation milestone must update the affected requirement, module spec, traceability row, and status evidence in the same change. Preserve prior reports as historical records; correct inaccurate current documentation with a dated clarification rather than silently rewriting history. Changes to a module's behavior require a specification update before implementation, except for an explicitly approved defect fix.

## Scope decisions and unresolved decisions

The initial product baseline is Personal-first, desktop plus web, local plus cloud hybrid, and commercial-ready through a shared AIOS Core. Existing source and later approved repository evidence must be checked before changing these decisions. The repository currently implements a web app, not a desktop client or hybrid deployment product. Product Owner decisions remain necessary for success metrics, public release scope, local/cloud application-data partitioning/synchronization, retention defaults, desktop shell/session UX, and production approval policy. Self-hosted Keycloak, independent local/cloud identity instances, no automatic identity linking/synchronization, browser Node BFF, and desktop authentication through the associated local Node BFF are recorded as Product Owner decisions; specialist approvals and desktop technology validation remain pending in the feature approval register.
