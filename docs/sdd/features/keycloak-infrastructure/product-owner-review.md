# Product Owner Decision Review — Keycloak Infrastructure and Deployment Foundation

**Review package:** AIOS-SEC-003-PO-REVIEW  
**Status:** Product Owner responses recorded; DEC-SEC003-01 is partially accepted and DEC-SEC003-02 through DEC-SEC003-07 are deferred  
**Source of truth:** [SEC-003 decision register](decisions.md), [approval register](approval-register.md), [specification](spec.md), [technical plan](plan.md), [task breakdown](tasks.md), and [SEC-003 result report](../../../implementation/AIOS-SEC-003-RESULT.md)

## Purpose and decision boundaries

This package records the authoritative Product Owner responses for DEC-SEC003-01 through DEC-SEC003-07. Decision IDs, recorded options, existing recommendations, and rationales are retained from `decisions.md`. Where the source does not record an option, recommendation, or comparative advantage/disadvantage, this package says so rather than supplying a new one.

The local/cloud identity architecture is already constrained by accepted SEC-002 decisions and is not being reopened:

- Self-hosted Keycloak remains the primary identity provider.
- Use an independent Keycloak instance per local AIOS installation and a separate cloud instance.
- No automatic local/cloud account linking or identity synchronization is allowed.
- Browser authentication remains through the Node.js BFF; desktop authentication remains through its associated local Node.js BFF.
- Keycloak tokens remain server-side, and no agent or service may bypass authorization controls.
- Use a separate Keycloak database and credentials, distinct from AIOS application roles.
- The established Angular + TypeScript, Node.js + TypeScript + Express, Python + FastAPI, PostgreSQL, Sequelize, and Docker stack is unchanged.

Product Owner responses do not replace Security, Engineering, DBA, or Operations approvals. The exact responses and Product Owner statuses are recorded in the [approval register](approval-register.md); specialist approvals remain pending.

## Product Owner decision summary

Responses below were provided for documentation on 2026-11-25; no approver name was supplied.

| Decision ID | Response | Product Owner status | Accepted or deferred scope |
|---|---|---|---|
| DEC-SEC003-01 | `accept_defer` | ACCEPTED_BY_PRODUCT_OWNER | Accept one AIOS realm per independent Keycloak instance and reserve `master` for administration; defer cloud tenant-per-realm versus deployment-wide realm. |
| DEC-SEC003-02 | `shared_defer_validation` | DEFERRED_BY_PRODUCT_OWNER | Preference for one PostgreSQL server per independent local installation; final selection awaits DBA/Operations validation. Separate Keycloak database/role remain mandatory. |
| DEC-SEC003-03 | `defer` | DEFERRED_BY_PRODUCT_OWNER | Defer self-managed versus approved managed cloud PostgreSQL pending DBA, Operations, and Security evidence. |
| DEC-SEC003-04 | `defer` | DEFERRED_BY_PRODUCT_OWNER | Defer cloud platform and edge choices; request a bounded Engineering, Security, and Operations proposal. |
| DEC-SEC003-05 | `single_node_defer_targets` | DEFERRED_BY_PRODUCT_OWNER | Preference for a single-node first-release support scope; defer targets. HA is not assumed and no availability/HA claim is approved. |
| DEC-SEC003-06 | `request_proposal` | DEFERRED_BY_PRODUCT_OWNER | Request Security Owner proposal for authentication and administrator policy values. |
| DEC-SEC003-07 | `request_proposal` | DEFERRED_BY_PRODUCT_OWNER | Request Product Owner options proposal for local bootstrap, ownership, recovery, backup, retention, and uninstall. |

DEC-SEC003-01 acceptance applies only to the realm-per-instance baseline and `master` administration. It does not accept a cloud tenant model. DEC-SEC003-02 and DEC-SEC003-05 record preferences, not approved technical or operational decisions.

### Reading the implications

The source registers provide detailed deployment/security invariants, but do not provide a complete option analysis for every decision. The advantage/disadvantage notes below are limited to comparisons stated or directly implied by the linked SDD source. Where that evidence is absent, comparative impact remains an open input; no cost, performance, availability, or product benefit is asserted.

## DEC-SEC003-01 — Realm and future tenant strategy

### Why the decision is required

The realm boundary affects identity configuration within each independent Keycloak instance and the future cloud tenant model. The Product Owner accepted the one-realm-per-instance baseline; cloud tenant partitioning remains open.

### Exact options recorded

From the decision register:

> Recommend one dedicated AIOS realm per independent Keycloak instance and reserve `master` for administration. Cloud tenant-per-realm versus deployment-wide realm remains open.

The recorded cloud alternatives are **tenant-per-realm** and **deployment-wide realm**. The register does not define additional realm alternatives.

### Existing recommendation and rationale

**Recorded recommendation:** One dedicated AIOS realm per independent Keycloak instance; reserve `master` for administration.

**Recorded rationale:** “Keeps the instance issuer boundary explicit without deciding commercial tenancy or cross-tenant policy.”

### Advantages and disadvantages of the recorded options

| Option | Source-grounded advantages | Source-grounded disadvantages / unresolved trade-offs |
|---|---|---|
| One dedicated AIOS realm per independent instance; reserve `master` for administration | The register states that this keeps the instance issuer boundary explicit. The spec separately requires application users not to be placed in `master`. | The register does not compare the operational cost or future tenant effect of this option. Cloud tenant partitioning remains unresolved. |
| Cloud tenant-per-realm | This is recorded as an open cloud alternative; the source does not state a specific advantage. | The source does not state a specific disadvantage or define tenant-level isolation, administration, or lifecycle behavior. Those effects require specialist/product analysis before approval. |
| Cloud deployment-wide realm | This is recorded as an open cloud alternative; the source does not state a specific advantage. | The source does not state a specific disadvantage or define how commercial tenancy would be represented. Those effects require specialist/product analysis before approval. |

### Local deployment impact

The accepted baseline applies one AIOS realm within each independent local Keycloak instance. It does not change the required per-install issuer, database, credentials, signing state, or backup separation. The exact local realm name remains undecided.

### Cloud deployment impact

The Product Owner must resolve whether the cloud deployment uses tenant-per-realm or a deployment-wide realm before commercial tenant assumptions or production realm/client setup. The source does not define those tenancy semantics.

### Security implications

Preserve the independent local/cloud instance and issuer boundaries, do not use `master` for application users, and ensure the BFF validates the configured issuer. The threat model and realm/client security details still require Security Owner approval.

### Engineering implications

Realm/client provisioning, naming, discovery configuration, issuer allowlists, and BFF configuration depend on the selected realm model. The technical plan records the accepted one-realm-per-instance baseline and requires exact issuer validation; specialist review remains pending.

### DBA and Operations implications

The decision does not change the separate Keycloak database/role requirement. The source does not specify additional DBA or operations effects by realm option; provisioning and ongoing realm administration need Engineering/Security/Operations review.

### Dependencies on other decisions

The decision register does not define formal decision-to-decision dependencies. It is constrained by accepted SEC-002 local/cloud topology decisions. The task plan sequences SEC003-01 before realm/client approval in SEC003-02 and deployment-profile work.

### Recommended option

**Use the existing recommendation only:** one dedicated AIOS realm per independent Keycloak instance and reserve `master` for administration. The Product Owner accepted that scope; specialist validation remains pending. No recommendation or acceptance is recorded for the cloud tenant-per-realm versus deployment-wide choice.

### What remains unresolved after choosing

Cloud tenant semantics, realm naming, realm ownership/admin boundaries, and specialist validation remain unresolved. Choosing a realm model does not authorize Keycloak provisioning or settle other open decisions.

### Product Owner response recorded

**Response:** `accept_defer`  
**Status:** `ACCEPTED_BY_PRODUCT_OWNER` for the accepted scope only.  
**Accepted:** One dedicated AIOS realm per independent Keycloak instance; reserve `master` for Keycloak administration.  
**Deferred:** Cloud tenant-per-realm versus deployment-wide realm. Cloud tenant semantics, realm naming, ownership/admin boundaries, and specialist validation remain unresolved.

## DEC-SEC003-02 — Local PostgreSQL physical placement

### Why the decision is required

Local AIOS must keep Keycloak and application databases and roles separate, while the physical placement of those databases affects local resource footprint, process/host isolation, and lifecycle complexity.

### Exact options recorded

From the decision register:

> Separate DB and DB role are required. Decide whether local Keycloak and AIOS databases share a PostgreSQL server within one installation or use separate PostgreSQL services.

The recorded alternatives are **share one PostgreSQL server within a local installation** or **use separate PostgreSQL services**. Separate Keycloak database and role are required under either option.

### Existing recommendation and rationale

**Recorded recommendation:** None between the two placement options.  
**Recorded rationale:** “Balances local resource footprint with process/host isolation and lifecycle complexity.”

**Product Owner response:** `shared_defer_validation` — preference for one shared PostgreSQL server within each independent local installation; final selection deferred pending DBA and Operations validation. This is a preference, not an approved technical architecture.

### Advantages and disadvantages of the recorded options

| Option | Source-grounded advantages | Source-grounded disadvantages / unresolved trade-offs |
|---|---|---|
| Share a PostgreSQL server within one local installation | The rationale identifies local resource footprint as a factor; a shared server is the option relevant to that factor. The source gives no measured footprint benefit. | The rationale identifies process/host isolation and lifecycle complexity as factors, but does not quantify the effect of this option. Isolation consequences require DBA/Security review. |
| Use separate PostgreSQL services | The rationale identifies process/host isolation as a factor; separate services are the option relevant to that factor. The source gives no isolation assessment. | The rationale identifies local resource footprint and lifecycle complexity as factors, but does not quantify the effect of this option. |

No measured resource, isolation, performance, or lifecycle comparison is recorded.

### Local deployment impact

This decision applies only to physical placement inside an individual local installation. The Product Owner preference is one shared PostgreSQL server per local installation, but selection is deferred pending DBA and Operations validation. It does not relax the separate Keycloak database and login role requirements, permit sharing identity databases/credentials across local installations or local/cloud, or verify the existing AIOS `aios` role.

### Cloud deployment impact

None is selected by this decision. Cloud PostgreSQL hosting is a separate decision under DEC-SEC003-03.

### Security implications

Under either option, Keycloak credentials must remain distinct from AIOS runtime, migration, test, and administrator credentials; database access must be restricted to the appropriate service. The actual isolation properties need DBA/Security validation.

### Engineering implications

The deployment profile, service networking, persistence lifecycle, resource requirements, and local upgrade/recovery behavior depend on the selected placement. The source does not provide a quantified comparison.

### DBA and Operations implications

DBA and Operations must validate provisioning, network policy, role/grant boundaries, storage, backup, restore, and service ownership for the chosen arrangement. SEC003-06 requires DBA to document the supported Keycloak startup/upgrade privilege set.

### Dependencies on other decisions

No formal decision dependency is listed in `decisions.md`. The task plan sequences the local profile after SEC003-01 and SEC003-03; DBA role design follows the local/cloud profile tasks.

### Recommended option

**No option is recommended in the source register.** The Product Owner’s shared-server preference is recorded but not approved as the technical selection. Obtain DBA/Operations validation before any final architecture decision.

### What remains unresolved after choosing

Exact server/service topology, local resource envelope, failure-domain assumptions, DB service/role grants, and backup/restore ownership remain for Engineering, DBA, Security, and Operations. Selection does not verify the AIOS `aios` role.

### Product Owner response recorded

**Response:** `shared_defer_validation`  
**Status:** `DEFERRED_BY_PRODUCT_OWNER`  
**Preference only:** One shared PostgreSQL server within each independent local AIOS installation.  
**Deferred:** Final selection pending DBA and Operations validation. Keep the Keycloak database and login role separate; do not share identity databases or credentials across installations or local/cloud. The AIOS `aios` role remains independently unverified.

## DEC-SEC003-03 — Cloud PostgreSQL hosting

### Why the decision is required

The separate cloud Keycloak instance needs durable PostgreSQL persistence, but the cloud database hosting model is not defined by the current repository deployment baseline.

### Exact options recorded

From the decision register:

> Choose self-managed PostgreSQL or an approved managed PostgreSQL service; either option must have a separate Keycloak database, role, network and backup boundary.

The recorded alternatives are **self-managed PostgreSQL** and **an approved managed PostgreSQL service**.

### Existing recommendation and rationale

**Recorded recommendation:** None between self-managed and managed PostgreSQL.  
**Recorded rationale:** “Identity remains self-hosted Keycloak; database hosting is a separate infrastructure decision.”

**Product Owner response:** `defer` — defer the hosting choice pending DBA, Operations, and Security evidence.

### Advantages and disadvantages of the recorded options

| Option | Source-grounded advantages | Source-grounded disadvantages / unresolved trade-offs |
|---|---|---|
| Self-managed PostgreSQL | The source records this as an allowed option. It does not state a specific advantage. | The source does not state comparative operational, cost, availability, or recovery disadvantages. |
| Approved managed PostgreSQL service | The source records this as an allowed option, subject to approval and the required separate DB/role/network/backup boundary. It does not state a specific advantage. | The source does not state comparative operational, cost, availability, or recovery disadvantages. |

The source leaves the comparison to Product Owner, DBA, Operations, and Security review; no provider or service capability is assumed here.

### Local deployment impact

None. This decision applies to cloud PostgreSQL hosting. Local instances remain independent and do not share their identity state or backups with cloud.

### Cloud deployment impact

The selected option determines who provisions and operates PostgreSQL and how the dedicated Keycloak database, credentials, network boundary, backup, restore, and recovery are delivered. The actual service/provider and location are not specified.

### Security implications

Either option must preserve an isolated Keycloak database, role, network, and backup boundary; verified TLS across cloud DB connections; encryption and key custody; least privilege; and protection from public database ingress. Security review remains required.

### Engineering implications

The chosen database service must be compatible with the selected Keycloak release and cloud deployment platform. Connection configuration, TLS verification, startup/upgrade behavior, and failure handling require Engineering/DBA validation.

### DBA and Operations implications

DBA must validate PostgreSQL compatibility, role/ownership/grants, backup/PITR, and restore access. Operations must validate service ownership, monitoring, recovery, and support. Exact service capabilities and responsibility assignments are not specified.

### Dependencies on other decisions

No formal decision dependency is listed in `decisions.md`. Cloud topology selection under DEC-SEC003-04 and Keycloak release/database compatibility under DEC-SEC003-11 are related implementation dependencies; the task plan sequences supported release selection before database privilege design.

### Recommended option

**No option is recommended in the source register.** Product Owner should select only after DBA, Operations, and Security provide the required service and recovery review. This package does not treat either option as preferred.

### What remains unresolved after choosing

Service/provider, region, supported PostgreSQL release, role/ownership design, backup/PITR configuration, retention, RPO/RTO, key custody, and operational responsibilities remain to be approved. A hosting selection does not authorize deployment.

### Product Owner response recorded

**Response:** `defer`  
**Status:** `DEFERRED_BY_PRODUCT_OWNER`  
**Deferred:** Self-managed versus approved managed PostgreSQL, pending DBA, Operations, and Security evidence. Preserve separate Keycloak database, role, network, and backup boundaries.
**Still unresolved:** Provider, region, PostgreSQL version, backup/PITR, retention, RPO/RTO, key custody, and operational responsibilities.

## DEC-SEC003-04 — Cloud deployment platform and edge

### Why the decision is required

The repository does not define cloud topology. The platform and edge determine how public OIDC traffic, the stable issuer/hostname, trusted proxy headers, private BFF backchannel, and private administrator access are established.

### Exact options recorded

The decision register records the following decision dimensions, but **does not record discrete alternatives**:

> Select container/orchestration platform, proxy/load balancer, TLS termination mode, fixed hostname, admin-network path and private BFF backchannel.

No platform, proxy product, TLS mode, hostname, or admin-network option is named in the decision register.

### Existing recommendation and rationale

**Recorded recommendation:** None.  
**Recorded rationale:** “Current repository Compose does not define cloud topology; proxy trust affects issuer and redirect security.”

**Product Owner response:** `defer` — defer the listed cloud deployment and edge choices; request a bounded Engineering, Security, and Operations proposal.

### Advantages and disadvantages of the recorded options

The source does not list options or option-specific advantages/disadvantages. These must be supplied by an Engineering/Security/Operations design proposal before the Product Owner selects a deployment scope. The required cloud boundary is documented: stable HTTPS issuer, trusted proxy, restricted backend, private management, and private BFF backchannel.

### Local deployment impact

No local platform is selected by this decision. The per-install local Docker-based topology and independent local identity boundary remain unchanged.

### Cloud deployment impact

This decision selects the cloud platform/region and the edge/topology dimensions needed for cloud login and operations. No specific provider or architecture is assumed.

### Security implications

Security review must validate TLS, fixed hostname/issuer, forwarded-header handling, direct-backend bypass prevention, allowed public OIDC paths, private administrator/management paths, and network segmentation.

### Engineering implications

Engineering must define the container/orchestration and proxy/load-balancer design, environment configuration, private BFF backchannel, readiness, ingress, and reproducible deployment profile. The source registers these as choices, not as approved architecture.

### DBA and Operations implications

DBA must confirm the chosen topology preserves restricted database connectivity and supports database operations. Operations must establish platform ownership, monitoring, patching, incident response, and service support. No operator model or service-level target is specified.

### Dependencies on other decisions

No formal decision dependency is listed in `decisions.md`. The task plan sequences cloud topology after SEC003-01/02/03 and before database/secret/operations implementation work. It also depends on the cloud availability scope in DEC-SEC003-05.

### Recommended option

**No platform or edge option is recommended in the source register.** Request a bounded Engineering/Security/Operations proposal for Product Owner review; do not treat the repository’s local Compose file as the cloud deployment choice.

### What remains unresolved after choosing

Provider/region, orchestration, edge product, TLS termination/re-encryption, hostname, trusted proxy configuration, admin access path, BFF backchannel, and detailed operating responsibility remain unresolved until specialist reviews are complete.

### Product Owner response recorded

**Response:** `defer`  
**Status:** `DEFERRED_BY_PRODUCT_OWNER`  
**Deferred:** Cloud platform, region, orchestration, proxy/load balancer, TLS termination, hostname, administrator access path, and private BFF backchannel.  
**Requested:** A bounded Engineering, Security, and Operations proposal. Do not infer a provider or treat local Docker Compose as an approved cloud topology.

## DEC-SEC003-05 — First-release cloud availability/HA

### Why the decision is required

The first-release availability scope affects topology and recovery planning. The source explicitly says high availability is not assumed and that replicas alone do not establish end-to-end HA.

### Exact options recorded

From the decision register:

> HA is not assumed. Decide single-node support targets or explicitly scope a supported HA topology.

The recorded alternatives are **single-node support targets** or **an explicitly scoped supported HA topology**. The source does not provide numeric targets or a detailed topology.

### Existing recommendation and rationale

**Recorded baseline:** HA is not assumed; the source lists single-node support targets or an explicitly scoped HA topology as decision directions.  
**Recorded rationale:** “Keycloak replicas alone do not provide end-to-end availability; DB, network, proxy and operational recovery matter.”

**Product Owner response:** `single_node_defer_targets` — preference for single-node first-release support; exact targets deferred.

### Advantages and disadvantages of the recorded options

| Option | Source-grounded advantages | Source-grounded disadvantages / unresolved trade-offs |
|---|---|---|
| Single-node support targets | The source permits evaluating a single cloud Keycloak node against approved availability targets and recovery risks. No specific benefit is stated. | HA is not included by default; the source requires approved targets and recovery-risk evaluation before support claims. |
| Explicitly scoped supported HA topology | The source allows HA to be considered when explicitly scoped and reviewed. No availability improvement is promised by the source. | It requires evidence covering database, network, proxy, health, failure modes, and recovery. Replicas alone do not establish HA. No topology or target is recorded. |

The source does not quantify availability, cost, complexity, or capacity for either option.

### Local deployment impact

This is a cloud first-release decision. The Product Owner preference is a single-node support scope, but exact support/availability/recovery targets are deferred. Local installations remain independent and have their own recovery responsibilities; no central recovery service is assumed.

### Cloud deployment impact

The decision determines whether the initial cloud design documents single-node support targets or includes a specifically supported HA topology. Cloud availability, RPO/RTO, and recovery targets remain unset until approved.

### Security implications

Any topology must preserve the separate cloud Keycloak identity boundary, private admin/database access, TLS and issuer controls, backup protection, and tested recovery. Security/Operations review remains required for claims and failure behavior.

### Engineering implications

Engineering must design and test the selected topology across Keycloak, database, network, proxy, health checks, and recovery. The source does not specify replica count, SLO, or failover behavior.

### DBA and Operations implications

DBA must validate database availability and backup/restore implications. Operations must set support targets, recovery processes, alerting, and failure/restore evidence. These are explicit dependencies of any HA claim in the source.

### Dependencies on other decisions

No formal decision dependency is listed in `decisions.md`. Cloud platform/edge in DEC-SEC003-04 and database hosting in DEC-SEC003-03 are related topology decisions. The task plan includes cloud topology and operations review before rollout.

### Recommended option

**No operational support target is approved.** The Product Owner preference is single-node first-release support, with exact targets deferred. HA is not assumed, and no HA or availability claim is approved.

### What remains unresolved after choosing

Numeric availability and recovery objectives, support responsibilities, service topology, database/edge failover, backup/restore evidence, and scale tests remain unresolved. Choosing “HA” alone is not evidence that the full system is highly available.

### Product Owner response recorded

**Response:** `single_node_defer_targets`  
**Status:** `DEFERRED_BY_PRODUCT_OWNER`  
**Preference only:** Single-node support scope for the first cloud release.  
**Deferred:** Exact availability, recovery, and support targets pending a documented proposal. HA is not assumed; do not make HA or availability claims; a Keycloak replica count alone does not establish end-to-end HA.

## DEC-SEC003-06 — Authentication and admin security values

### Why the decision is required

Production authentication assurance and administrator protections affect account access, operational risk, and user experience. The source explicitly prohibits inferring values before they are approved.

### Exact options recorded

The decision register records policy areas, but **does not enumerate alternative values**:

> Approve MFA/passkey, password, brute-force/lockout, session, admin access and recovery policy. Do not infer production values.

No specific MFA/passkey requirement, password rule, threshold, lockout duration, session duration, admin-network setting, or recovery policy is an option recorded in the source.

### Existing recommendation and rationale

**Recorded recommendation:** None for specific values; do not infer production values.  
**Recorded rationale:** “Security posture and user friction require explicit product/security choices.”

**Product Owner response:** `request_proposal` — request a Security Owner proposal before selecting product-level values.

### Advantages and disadvantages of the recorded options

The source contains no value-level options or comparative advantages/disadvantages. These must be developed and reviewed with the Security Owner; this document does not introduce policy values.

### Local deployment impact

The approved policy must apply to local Keycloak authentication and local administrators, while respecting the separate instance and local ownership boundaries. The source does not decide local-specific exemptions or values.

### Cloud deployment impact

The approved policy must apply to cloud authentication and administrator access. The source does not specify values or whether local and cloud user experience differs.

### Security implications

Security Owner must review MFA/passkey, password, brute-force/lockout, session, admin access, recovery, issuer/client controls, and the threat model. The source requires no production readiness claim while these policy values remain unset.

### Engineering implications

Engineering must implement only the approved Keycloak realm/authentication configuration and compatible BFF/session behavior after the policy and technical controls are approved. No specific library, flow, threshold, or session duration is selected by this decision.

### DBA and Operations implications

DBA has no independent authentication-value choice in this decision, but account and audit state rely on the approved database boundaries. Operations must support the approved admin access, monitoring, brute-force alerts, account recovery, and incident procedures; detailed operating values remain unspecified.

### Dependencies on other decisions

No formal decision dependency is listed in `decisions.md`. The task plan sequences authentication/admin policy after SEC003-02 realm/client approval. DEC-SEC003-07 local recovery/ownership UX is related and must remain consistent.

### Recommended option

**No specific values are recommended in the source register.** Product Owner must provide the product-level choice or request a Security Owner proposal; Security approval remains a separate gate.

### What remains unresolved after choosing

Exact policy values, realm/application differences, administrator roles and access path, session behavior, recovery workflow, and test evidence remain unresolved until Security and Engineering approve them.

### Product Owner response recorded

**Response:** `request_proposal`  
**Status:** `DEFERRED_BY_PRODUCT_OWNER`  
**Requested:** Security Owner proposal covering MFA/passkeys, password policy, brute-force/lockout, session behavior, administrator access, and account recovery. Product Owner decision and Security Owner technical approval remain separate. No unstated production defaults are authorized.

## DEC-SEC003-07 — Local bootstrap, ownership, recovery and uninstall

### Why the decision is required

Local installation needs an explicit initial administrator, account recovery and ownership lifecycle, backup expectations, and uninstall behavior. SEC-002 already tracks local bootstrap/ownership/recovery as unresolved.

### Exact options recorded

The decision register records decision subjects, but **does not enumerate alternative choices**:

> Decide initial local administrator, instance ownership/transfer, account recovery, backup destination, retention and secure deletion UX.

No specific administrator-selection flow, ownership-transfer method, recovery mechanism, backup destination, retention period, or deletion choice is an option recorded in the source.

### Existing recommendation and rationale

**Recorded recommendation:** None.  
**Recorded rationale:** “Existing SEC-002 PO-SEC002-02 already leaves local bootstrap/ownership/recovery unresolved.”

**Product Owner response:** `request_proposal` — request a Product Owner options proposal for the local lifecycle decisions.

### Advantages and disadvantages of the recorded options

The source contains no option-level comparison. It requires a one-time protected bootstrap flow, removal/disablement of bootstrap material after initial administration, explicit owner-approved retention/deletion, and no implicit deletion of AIOS application data. Product choices and trade-offs remain to be elicited.

### Local deployment impact

This decision directly determines the local instance’s initial administrator, owner/transfer process, account recovery, backup destination/retention, and secure cleanup UX. Until resolved, the local lifecycle is incomplete.

### Cloud deployment impact

This decision is local-specific and does not define cloud account recovery or cloud support ownership. Those are separately open under PO-SEC003-05. Local identity backups must not silently move to cloud.

### Security implications

The design must preserve protected one-time bootstrap, removal of bootstrap credentials, no default/shared administrator credential, protected recovery, privacy-minimized diagnostics, and secure handling of identity data and keys. Security Owner must approve controls and incident/recovery handling.

### Engineering implications

Engineering must design the bootstrap and owner lifecycle, recovery flows, restart/readiness, backup/restore handoff, and uninstall behavior to match the Product Owner decision. No UI, recovery mechanism, or local ownership transfer method is selected here.

### DBA and Operations implications

DBA must validate local DB ownership, backup/restore, and deletion handling. Operations must validate backup destination, support/recovery ownership, retention execution, and secure cleanup. The source does not decide who operates local recovery or how backup keys are held.

### Dependencies on other decisions

The source links this decision to SEC-002 PO-SEC002-02. The task plan sequences SEC003-09 after SEC003-01 and SEC003-08. Backup/retention expectations are related to DEC-SEC003-10; local telemetry and support diagnostics are related to DEC-SEC003-12. These are planning relationships, not a new dependency register.

### Recommended option

**No specific option is recommended in the source register.** Existing lifecycle requirements are constraints, not a selection of account ownership, recovery UX, backup destination, or retention policy.

### What remains unresolved after choosing

Initial administrator selection, ownership transfer, account recovery, backup destination and retention, local support/telemetry, uninstall data handling, and cloud recovery/support separation all need owner-specific decisions and specialist review.

### Product Owner response recorded

**Response:** `request_proposal`  
**Status:** `DEFERRED_BY_PRODUCT_OWNER`  
**Requested:** Product Owner options proposal for initial local administrator selection, ownership/transfer, account recovery, backup destination, retention, and uninstall/data deletion behavior. Preserve protected one-time bootstrap; do not permit default/shared administrator credentials, sync local identity data to cloud as a recovery shortcut, or imply deletion of AIOS application data without explicit owner-approved behavior.

## Specialist decisions and approval boundaries

These are role-specific approvals from the existing [approval register](approval-register.md), not Product Owner decisions. All listed specialist statuses remain `PENDING`.

### Security Owner

- **SEC-SEC003-01:** Review threat model; realm/client and redirect policy; issuer/audience/JWKS validation; signing-key lifecycle; authentication/account recovery; admin hardening; fail-closed behavior; privacy.
- **SEC-SEC003-02:** Review image provenance/patch policy; TLS/proxy/hostname; network segmentation; secret delivery/key custody; backup encryption, access, and compromise response.
- Must separately review technical security implications of DEC-SEC003-01, 03, 04, 05, 06, and 07. Product Owner responses do not close these approvals.

### Engineering Owner

- **ENG-SEC003-01:** Approve local container/network/volume profile; environment-specific configuration; BFF OIDC client/callback contract; readiness/restart; version compatibility and reproducibility.
- **ENG-SEC003-02:** Approve cloud platform, proxy/load balancer, private backchannel, stable hostname, admin path, scaling design, and direct-backend bypass prevention.
- Must validate implementation feasibility for realm, local DB placement, cloud hosting, cloud edge, availability, authentication configuration, and local lifecycle choices.

### DBA

- **DBA-SEC003-01:** Approve dedicated Keycloak database, schema/object ownership, separate login role, exact startup/upgrade privileges, denied cross-database/admin operations, and supported PostgreSQL version.
- **DBA-SEC003-02:** Approve Keycloak backup/PITR/restore rights, encryption/key custody, role separation from AIOS `aios` and migration/test roles, and restore evidence.
- The AIOS `aios` role remains unverified. DBA approval of Keycloak DB design does not verify that separate AIOS role.

### Operations

- **OPS-SEC003-01:** Approve local/cloud provisioning ownership, readiness/health, monitoring/alerts, patch cadence, incident runbooks, and support model.
- **OPS-SEC003-02:** Approve encrypted per-instance backups, restore drills, retention, local recovery duties, cloud RPO/RTO/availability targets, and disaster recovery.
- **OPS-SEC003-03:** Approve first-release topology, rollback/upgrade process, capacity/HA claims, and production rollout gates.

## Product Owner response recording

The [approval register](approval-register.md) records DEC-SEC003-01 as `ACCEPTED_BY_PRODUCT_OWNER` for the one-realm-per-instance / `master`-administration scope only. DEC-SEC003-02 through DEC-SEC003-07 are `DEFERRED_BY_PRODUCT_OWNER`; their preferences and proposal requests are not final technical selections.

Use only the approved status values: `PENDING_PRODUCT_OWNER_REVIEW`, `ACCEPTED_BY_PRODUCT_OWNER`, `DEFERRED_BY_PRODUCT_OWNER`, and `REQUIRES_CLARIFICATION`. Update a status only when the Product Owner provides a new explicit response. Do not treat deferral, silence, preference, or a request for a proposal as acceptance. Specialist statuses remain independently pending.

The responses recorded here were supplied for documentation on 2026-11-25; no approver name was supplied. Preserve the existing specialist approval statuses and record approver/date/evidence only after the actual specialist review.

## Implementation gate

This review package does not authorize Keycloak installation or configuration, Docker Compose/infrastructure changes, PostgreSQL changes, application changes, authentication implementation, protected-route enablement, desktop authentication enablement, or production agent execution. Continue to treat all SEC-003 implementation tasks as blocked until Product Owner decisions and applicable specialist approvals are recorded.
