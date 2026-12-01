# Approval Register — Keycloak Infrastructure and Deployment Foundation

**Register ID:** AIOS-APPROVAL-SEC-003  
**Related specification:** [AIOS-SPEC-SEC-003](spec.md)  
**Status:** Draft; no specialist approvals recorded

## Existing Product Owner constraints

These are accepted upstream decisions, not approvals for infrastructure deployment:

| Existing decision | Accepted constraint | Boundary |
|---|---|---|
| DEC-SEC002-01 / DEC-SEC002-13 | Self-hosted Keycloak is primary. | No alternative provider; configuration/operations still require review. |
| DEC-SEC002-02 | Independent Keycloak instance per local AIOS installation. | No shared local identity state. |
| DEC-SEC002-03 | Separate cloud Keycloak instance. | No shared local/cloud identity state. |
| DEC-SEC002-14 | Browser authentication through Node.js BFF. | BFF OIDC client/session implementation remains outside this feature. |
| DEC-SEC002-16 | Desktop authentication through associated local Node.js BFF. | Desktop shell/channel/session details still need Security/Engineering validation. |
| SEC-002 identity boundary | No automatic account linking or synchronization. | Any future federation requires a separate approved feature and explicit decision. |

Accepted decisions do not certify Keycloak configuration, authorize infrastructure, or approve production enablement.

## Open Product Owner decisions

| Approval ID | Decision needed | Blocking effect |
|---|---|---|
| PO-SEC003-02 | Resolve remaining local lifecycle details and retention (DEC-SEC003-07; SEC-002 PO-SEC002-02). | Product Owner directions exist for bootstrap, transfer, recovery, backup and uninstall disposition; retention, support and specialist validation remain open. |
| PO-SEC003-03 | Select cloud platform/region and first-release availability scope, including whether HA is explicitly excluded or required (DEC-SEC003-04/05). | A single Linux VM/container host is only a candidate direction; no cloud topology or availability claim is approved. |
| PO-SEC003-04 | Decide local telemetry/support diagnostics and local backup retention expectations (DEC-SEC003-10/12). | No remote telemetry or local backup/retention behavior. |
| PO-SEC003-05 | Confirm cloud account recovery and support ownership model. | No production account recovery or support process. |

DEC-SEC003-01's Product Owner has selected tenant-per-realm for cloud. Security and Engineering validation remain pending; no cloud realm/client implementation or production setup is authorized.
DEC-SEC003-02's Product Owner has selected one shared PostgreSQL server per local installation, retaining separate databases and roles. DBA/Operations validation and privilege/resource evidence remain pending; no database or role creation is authorized.
DEC-SEC003-03's Product Owner has selected self-managed cloud PostgreSQL. Named DBA/Operations ownership and compatibility/backup/recovery evidence remain pending; no cloud database infrastructure is authorized.
DEC-SEC003-04 has a Product Owner candidate direction for a single Linux VM/container host only. The concrete provider/platform/edge and specialist validation remain unresolved.
DEC-SEC003-05 has a Product Owner candidate direction for single-node first release only. Availability/support/recovery targets remain deferred; no HA or availability claim is approved.
DEC-SEC003-06 records Product Owner direction for administrator/user MFA and credential experience; exact technical values and recovery remain deferred, with Security/Operations validation and approval pending.
DEC-SEC003-07 records Product Owner directions for protected owner bootstrap, explicit ownership transfer, local owner-mediated recovery, local encrypted backup and retaining/exporting identity state on uninstall. Retention and specialist validation remain open.

## Product Owner review status by decision

The initial Product Owner responses were provided for documentation on 2026-11-25. No name was supplied with those historical responses. During SR-002, the Product Owner identified as `Umang@1308` recorded follow-up decisions for DEC-SEC003-01 through DEC-SEC003-04; specialist validation remains pending where stated. DEC-SEC003-04 through DEC-SEC003-07 remain deferred or candidate-only as recorded below.

| Decision ID | Topic | Product Owner response | Product Owner review status |
|---|---|---|---|
| DEC-SEC003-01 | Realm and future tenant strategy | Accept one dedicated AIOS realm per independent Keycloak instance and reserve `master` for administration; select tenant-per-realm for cloud, pending Security/Engineering validation. | ACCEPTED_BY_PRODUCT_OWNER |
| DEC-SEC003-02 | Local PostgreSQL physical placement | Select one shared PostgreSQL server per local installation with separate Keycloak/AIOS databases and roles, contingent on DBA/Operations validation. | ACCEPTED_BY_PRODUCT_OWNER |
| DEC-SEC003-03 | Cloud PostgreSQL hosting | Select self-managed PostgreSQL, contingent on named DBA/Operations ownership and compatibility, patch, backup and restore evidence. | ACCEPTED_BY_PRODUCT_OWNER |
| DEC-SEC003-04 | Cloud deployment platform and edge | Candidate direction is a single Linux VM/container host; concrete provider/platform/edge/TLS/admin/BFF route remain deferred pending specialist validation. | DEFERRED_BY_PRODUCT_OWNER |
| DEC-SEC003-05 | First-release cloud availability/HA | Single-node is a candidate direction only; exact availability, support and recovery targets remain deferred. No HA or availability claim approved. | DEFERRED_BY_PRODUCT_OWNER |
| DEC-SEC003-06 | Authentication and admin security values | Admin MFA for all human administrators with passkey/WebAuthn preferred and reviewed fallback; mandatory end-user MFA; passkey-first/password fallback. Exact technical values and recovery deferred to Security/Operations validation. | DEFERRED_BY_PRODUCT_OWNER |
| DEC-SEC003-07 | Local bootstrap, ownership, recovery and uninstall | Select protected owner bootstrap, explicit reauthenticated transfer, local owner-mediated recovery, owner-controlled encrypted local backup and retain/export on uninstall; defer retention. | DEFERRED_BY_PRODUCT_OWNER |

The response/status distinction is intentional: DEC-SEC003-01 records the Product Owner's cloud tenant-per-realm selection, DEC-SEC003-02 the shared local PostgreSQL selection, and DEC-SEC003-03 self-managed cloud PostgreSQL; all remain subject to stated specialist validation and do not constitute specialist implementation approval. DEC-SEC003-04/05 remain candidate directions without concrete platform/availability targets. DEC-SEC003-06 contains user/admin policy directions, while exact technical values and Security approval remain deferred. Use only `PENDING_PRODUCT_OWNER_REVIEW`, `ACCEPTED_BY_PRODUCT_OWNER`, `DEFERRED_BY_PRODUCT_OWNER`, or `REQUIRES_CLARIFICATION` for these Product Owner statuses. These statuses do not change any Security, Engineering, DBA, or Operations approval below.

## Specialist approval gates

| Approval ID | Approver role | Required evidence | Status |
|---|---|---|---|
| SEC-SEC003-01 | Security Owner | Threat-model review; realm/client and redirect policy; issuer/audience/JWKS validation; signing-key lifecycle; MFA/password/brute-force/session/account recovery; admin hardening; fail-closed behavior; [SR-003 privacy review](reviews/privacy-review.md) and closure of its open questions. | PENDING |
| SEC-SEC003-02 | Security Owner | Container/image provenance and patch policy; TLS/proxy/hostname; network segmentation; secret delivery/key custody; backup encryption, access and compromise response. | PENDING |
| ENG-SEC003-01 | Engineering Owner | Local container/network/volume profile; environment-specific configuration validation; BFF OIDC client/callback contract; readiness/restart behavior; image/version compatibility and reproducibility. | PENDING |
| ENG-SEC003-02 | Engineering Owner | Cloud container platform, proxy/load balancer, private backchannel, stable hostname, admin path and scaling design; no direct backend bypass. | PENDING |
| DBA-SEC003-01 | DBA | Dedicated Keycloak database, schema/object ownership, separate login role, exact startup/upgrade privileges, denied cross-DB/admin operations and supported PostgreSQL version. | PENDING |
| DBA-SEC003-02 | DBA | Keycloak backup/PITR/restore rights, encryption/key custody, role separation from AIOS `aios` and migration/test roles, restore evidence. | PENDING |
| OPS-SEC003-01 | Operations | Local and cloud provisioning ownership, readiness/health, monitoring/alerts, patch cadence, incident runbooks and support model. | PENDING |
| OPS-SEC003-02 | Operations | Encrypted per-instance backups, restore drills, retention, local recovery duties, cloud RPO/RTO/availability targets and disaster recovery. | PENDING |
| OPS-SEC003-03 | Operations + Security Owner | First-release topology decision, rollback/upgrade process, capacity/HA claims and production rollout gates. | PENDING |

No specialist approver names or specialist approval dates are recorded because none were provided. The initial Product Owner response record above carries the 2026-11-25 recording date but no approver name; SR-002 follow-up decisions are separately identified and no follow-up date was supplied.

## Unresolved dependencies and risks

The [SR-003 evidence closure matrix](reviews/evidence-closure-matrix.md), [technical evidence plan](reviews/technical-evidence-plan.md), [Product Owner follow-up](reviews/product-owner-follow-up-sr003.md), and [25-scenario test plan](reviews/acceptance-test-plan.md) are documentation only. They do not change any approval status or authorize implementation.

- Keycloak version/image digest and supported PostgreSQL/platform matrix must be selected and verified together.
- The Product Owner selected tenant-per-realm for cloud while preserving one AIOS realm per independent instance and `master` administration; Security/Engineering validation remains pending.
- Keycloak startup/schema upgrade privileges must be validated for the chosen version; do not assume the `aios` role or a separate migrator is appropriate.
- The existing repository Compose file has no Keycloak service; changing it is explicitly outside this SDD task.
- Cloud platform, database hosting, proxy/TLS mode, admin network, HA scope and availability targets remain undecided.
- Local admin bootstrap, ownership transfer, user recovery, telemetry, backup destination/retention and uninstall policy remain product decisions.
- No local or cloud Keycloak test instance, separate database/role, secret facility, backup target, or restore evidence is available from this documentation-only task.
- Realm exports are not full backups; backup/restore must use a supported, consistent database recovery path and matching deployment state.

## SR-004 Product Owner privacy decision handoff

The Product Owner's SR-004 selections are documented in the [supplemental decision record](reviews/product-owner-privacy-decisions-sr004.md), [privacy data inventory](reviews/privacy-data-inventory.md), and [privacy risk register](reviews/privacy-risk-register.md). They are product directions only and do not change any specialist status.

The [SR-004 evidence closure matrix](reviews/evidence-closure-matrix.md), [prioritized technical evidence plan](reviews/technical-evidence-plan.md), and [specialist review handoff](reviews/specialist-review-handoff.md) identify evidence and review requests. Independent Legal/Privacy assessment remains outstanding. All nine formal specialist approval gates in this register remain `PENDING`; no implementation or deployment is authorized.

## Approval rules

- Record role, scope, date, evidence link and residual risk only after the actual reviewer approves; do not invent names or dates.
- Product Owner decisions do not replace Security, Engineering, DBA or Operations approval.
- A `PENDING`, blocked, skipped or untested gate is not a pass.
- Do not install/configure Keycloak, create databases/roles, modify credentials/Compose, or claim production readiness based solely on these documents.
