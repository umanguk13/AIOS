# SEC-003 Product Owner Follow-up Proposal

**Document ID:** AIOS-SEC-003-SR-PO  
**Status:** Options for Product Owner review — proposal only; no new decision recorded  
**Review date:** 2026-11-25  
**Related records:** [DEC-SEC003 decision register](../decisions.md), [approval register](../approval-register.md), [prior Product Owner review](../product-owner-review.md)

## Purpose and status boundary

This package was prepared on 2026-11-25 and presents follow-up options for DEC-SEC003-01 through DEC-SEC003-07 using SDD facts and the proposals then available. The Security, Engineering, DBA and Operations proposals are **not actual specialist approvals**; each awaited review by its responsible owner. They must not be described as specialist findings or settled technical decisions. Later owner-led responses are recorded in [Owner Product Owner Review](owner-product-owner-review.md) and do not change specialist approval status.

At the time this package was prepared, existing Product Owner responses and statuses were:

- DEC-SEC003-01: `ACCEPTED_BY_PRODUCT_OWNER` only for one AIOS realm per independent Keycloak instance and reserving `master` for administration; cloud tenancy remained deferred.
- DEC-SEC003-02 through DEC-SEC003-07: `DEFERRED_BY_PRODUCT_OWNER`.
- Shared local PostgreSQL and single-node first release are preferences only, not approved selections or targets.
- All nine specialist approval IDs remain `PENDING`.

The fixed constraints remain self-hosted Keycloak; isolated local instances and a separate cloud instance; no automatic identity synchronization; browser/desktop through associated Node.js BFFs; server-side provider tokens; separate Keycloak database/credentials; and the established stack.

## DEC-SEC003-01 — Cloud tenant model

### Existing Product Owner response

`accept_defer`; accepted only one AIOS realm per independent Keycloak instance and `master` administration. Status: `ACCEPTED_BY_PRODUCT_OWNER` for that scope. Cloud tenant-per-realm versus deployment-wide realm remains deferred.

### New evidence available

The SEC-003 spec and Engineering/Security proposals support the one-realm-per-instance baseline, strict issuer validation and no use of `master` for end users. They do not establish commercial tenant isolation, tenant lifecycle, realm-admin delegation or tenant-specific recovery. The proposals are not specialist approvals.

### Options for later selection

1. **Tenant-per-realm:** Use a distinct realm for each cloud tenant within the separate cloud Keycloak instance. Tenant administrators, lifecycle, client configuration, realm-level quotas and deletion/export behavior must be defined. A realm must not be represented as a separate server/database boundary.
2. **Deployment-wide realm:** Use the cloud AIOS realm for all cloud tenants and enforce tenant separation through AIOS application authorization/data scoping. Requires strong tenant ownership checks and highly constrained realm/client administration.

These are the two options already recorded in the source decision register; no third model is introduced.

### Recommendation and remaining risks

**No cloud option is recommended yet.** The source does not establish tenant semantics, isolation guarantees, commercial support model or growth assumptions. First decide whether a tenant is a separate identity administrator/user namespace or only an application data scope; then require Security and Engineering review of cross-tenant authorization and lifecycle.

### Exact Product Owner response required

After specialist review, select `tenant-per-realm` or `deployment-wide realm`, or defer with the missing tenant/isolation evidence identified. Do not treat the existing partial acceptance as a cloud tenant decision.

## DEC-SEC003-02 — Local PostgreSQL physical placement

### Existing Product Owner response

`shared_defer_validation`; preference for one shared PostgreSQL server within each independent local installation, final selection deferred pending DBA and Operations validation. Status: `DEFERRED_BY_PRODUCT_OWNER`. Separate Keycloak database and login role remain mandatory.

### New evidence available

Current Compose defines a PostgreSQL service for AIOS; it does not provision Keycloak persistence or verify any role. The DBA proposal identifies a shared server as fewer local services, but notes common server/host failure and resource contention. A separate service improves service-level separation but adds local resource, patch, backup and recovery work. No resource measurements exist. `aios` remains unverified.

### Options for later selection

1. **Shared PostgreSQL server per local installation:** distinct Keycloak and AIOS databases, credentials, roles and network rules on one local server.
2. **Separate PostgreSQL services:** one service for Keycloak and one for AIOS within the same local installation, still with separate credentials and data.

Both preserve local/cloud and installation-to-installation independence.

### Recommendation and remaining risks

**Conditional recommendation:** retain the shared-server preference as the first local candidate because it aligns with the current local Compose topology and avoids another DB service. Select it only if DBA and Operations demonstrate that local resource, backup, lifecycle and cross-database-denial requirements are met. This is not a technical approval. A server superuser or host compromise can affect both databases; the `aios` role still needs an independent review.

### Exact Product Owner response required

After DBA/Operations approval, choose shared server or separate services; if deferred, state which resource, isolation or recovery evidence is required. Confirm that either choice retains separate Keycloak database and login role and does not verify or waive the AIOS `aios` review.

## DEC-SEC003-03 — Cloud PostgreSQL hosting

### Existing Product Owner response

`defer`; self-managed versus approved managed cloud PostgreSQL remains deferred pending DBA, Operations and Security evidence. Status: `DEFERRED_BY_PRODUCT_OWNER`.

### New evidence available

The DBA proposal defines evaluation criteria, but no provider, region, managed-service capability, price, contract, version, data-residency decision or operating capability has been examined. Keycloak’s current official support matrix must be checked against the exact release and exact PostgreSQL service. No managed identity provider is proposed.

### Options for later selection

1. **Self-managed PostgreSQL:** AIOS operations/DBA owns patching, monitoring, backup/PITR, restore, encryption, key custody and service recovery.
2. **Approved managed PostgreSQL:** select a concrete service only after checking supported Keycloak compatibility, region/residency, TLS, role and ownership model, backup/PITR, key custody, audit, restore controls, support and contractual terms.

Both require a separate Keycloak database, role, network and backup boundary from AIOS application data and every local installation.

### Recommendation and remaining risks

**No hosting option is recommended without a named provider/service candidate and evidence.** A managed service can be evaluated first only if it meets all approved compatibility, residency, security and recovery requirements; that decision rule is not a provider selection. Self-managed is viable only with named DBA/Operations ownership and demonstrated patch/recovery capability. No cost or capability comparison is available.

### Exact Product Owner response required

Select self-managed or an explicitly identified approved managed service only after DBA, Security and Operations provide the requested evidence; otherwise defer and request a provider-neutral comparison with named operating responsibilities.

## DEC-SEC003-04 — Cloud deployment and edge

### Existing Product Owner response

`defer`; platform, region, orchestration, edge, TLS termination, hostname, admin path and private BFF backchannel remain deferred. Status: `DEFERRED_BY_PRODUCT_OWNER`.

### New evidence available

The source register lists decision dimensions but no discrete platform or edge alternatives. Engineering has prepared bounded provider-neutral topology options. Official Keycloak guidance supports fixed hostnames, reverse proxies and health/management boundaries; it warns about forwarded headers and direct backend access. It does not identify an AIOS provider or settle a private BFF route. Current Keycloak support documentation indicates that support differs by orchestration distribution; confirm the selected one.

### Bounded options for later selection

1. **Single Linux VM/container host:** private Keycloak and DB services; TLS reverse proxy; restricted admin route. Smaller first-release operational surface, but a single failure domain and no HA.
2. **Managed container orchestration/control plane:** private Keycloak workload, private database and public TLS edge. May support a later multi-node design but adds platform and operating complexity; compatibility/support must be verified for the concrete distribution.

For either option, proposed edge controls are a fixed public HTTPS issuer, strict OIDC path allowlist, trusted proxy header overwrite, backend ingress restricted to proxy, private management/database, and a private admin path. Prefer proxy-to-Keycloak TLS re-encryption if the selected platform supports it and Security accepts the configuration. Evaluate private BFF routing to the same stable issuer; do not assume dynamic backchannel resolution or a second proxy.

### Recommendation and remaining risks

**No cloud provider or orchestrator is recommended.** The single-host option is a first-release candidate only if it meets approved recovery/support targets; managed orchestration is not automatically more available and may have distribution-specific support conditions. The cloud region, provider, network model, edge product, database service and named operators remain unknown.

### Exact Product Owner response required

Select a provider/region/platform and one bounded topology only after Engineering, Security and Operations validate it; explicitly identify edge/TLS/admin/BFF route scope. Otherwise defer and request the missing provider-specific support, cost, residency and recovery evidence.

## DEC-SEC003-05 — First-release availability and HA

### Existing Product Owner response

`single_node_defer_targets`; preference for single-node first-release support; exact availability, recovery and operating targets deferred. Status: `DEFERRED_BY_PRODUCT_OWNER`. HA is not assumed and no availability/HA claim is approved.

### New evidence available

The SEC-003 plan and Operations proposal show that a Keycloak replica count alone does not provide end-to-end availability: database, proxy, network, secrets, health routing, backup, failover and operations also matter. No load, failure, resource, cost, RPO/RTO or support-hours evidence is present.

### Options for later selection

1. **Single-node support scope with defined targets:** explicitly accept that node/host/maintenance failures can interrupt login; define approved availability/support scope, recovery ownership, RPO/RTO and restore evidence. No numeric target can be recommended from current evidence.
2. **Explicitly scoped HA topology:** identify multiple Keycloak nodes plus supported cache/network topology, database availability/failover, load balancer, health routing, secret/certificate delivery, capacity, recovery and operational coverage. Requires failure testing and cost/operating evidence.

### Recommendation and remaining risks

**Recommend the single-node scope as the first-release candidate only**, because it matches the Product Owner's existing preference and avoids claiming unverified HA. Product Owner must explicitly accept the interruption risk and Operations must provide targets and recovery proof before this becomes an approved support scope. No numeric availability, RPO or RTO is asserted.

### Exact Product Owner response required

Choose single-node support or request a bounded HA proposal. For single-node, approve or request Operations-proposed availability/support, RPO/RTO, local/cloud recovery, and failure communication targets. For HA, require full topology, failure tests and cost/owner evidence before approval.

## DEC-SEC003-06 — Authentication and administrator security policy

### Existing Product Owner response

`request_proposal`; request Security Owner proposal for MFA/passkeys, password policy, brute-force/lockout, session, administrator access and account recovery. Status: `DEFERRED_BY_PRODUCT_OWNER`. Product policy and Security technical approval are separate.

### New evidence available

The Security proposal recommends MFA for every human administrator, passkey/WebAuthn as preferred where recovery supports it, a reviewed fallback, and a Product Owner choice for user-wide versus step-up MFA. Exact password rules, factors, lockout values, session durations, account recovery proofing and MFA testing have not been approved. The proposal is awaiting Security Owner review and is not their approval.

### Options for later selection

1. **Admin assurance:** require MFA for all administrators; choose passkey/WebAuthn-first with reviewed fallback, or another Security-approved authenticator combination.
2. **End-user assurance:** (a) require MFA for all users; (b) require MFA/step-up only for sensitive account/security changes; or (c) optional enrollment, subject to residual-risk acceptance.
3. **Credential policy:** choose passkey-first/password fallback, password plus approved MFA, or a supported passwordless profile only after recovery is proven.
4. **Lockout/session/recovery:** Security Owner presents tested values and behavior for temporary lockout/rate limiting, session idle/max/revocation, password recovery and temporary admin recovery. No values are selected here.

### Recommendation and remaining risks

**Recommend mandatory MFA for all human administrators and a passkey/WebAuthn-preferred factor with a Security-approved recovery path.** For regular users, retain step-up MFA for sensitive account/security actions as the candidate policy; a universal user MFA requirement needs product/user-impact review. This remains a proposal and should be confirmed or revised by Security Owner before Product Owner selection. Device loss, factor recovery, account lockout, provider failure and session revocation remain residual risks.

### Exact Product Owner response required

After the Security Owner submits and approves a technical proposal, choose the user-facing MFA scope and credential experience, or defer with a named evidence request. Do not treat this proposal's admin MFA recommendation as an approved configuration.

## DEC-SEC003-07 — Local bootstrap, ownership, recovery, backups and uninstall

### Existing Product Owner response

`request_proposal`; request options for local administrator selection, ownership/transfer, account recovery, backup destination, retention and uninstall/data deletion. Status: `DEFERRED_BY_PRODUCT_OWNER`. Existing requirements prohibit default/shared admin credentials, local/cloud identity sync as recovery, and implicit deletion of AIOS app data.

### New evidence available

Keycloak's official bootstrap guidance describes temporary admin accounts created for initial bootstrap/recovery and says they should be removed after permanent access is established. The Operations proposal suggests local-owner control and local-first diagnostics/backups, but no user research, retention need, recovery target or supported target-device evidence is available. These are proposals, not accepted UX.

### Options for later selection

1. **Bootstrap/administrator:** owner creates the initial admin using a protected temporary bootstrap; or an authorized installer performs the same documented process and transfers ownership. In either case, create individually attributable permanent admin access and remove temporary bootstrap material.
2. **Ownership transfer:** explicit reauthentication and confirmation, provision new owner/admin, revoke old owner access, and record transfer; or disallow transfer and require export/re-provisioning. Do not link accounts automatically.
3. **Account recovery:** local owner-mediated recovery; user self-service under an approved proofing method; or time-bounded support-assisted recovery. Keep administrator recovery separate from end-user password reset and require audit.
4. **Backup destination/retention:** owner-controlled local encrypted backup; explicit opt-in encrypted remote destination; or no backup. Choose retention by policy after available storage, privacy, deletion and recovery needs are reviewed; no duration is proposed.
5. **Uninstall/data deletion:** retain/export identity state; erase identity state and backups after explicit confirmation; or defer data disposition to an owner-controlled recovery/export step. Keep AIOS application data and Keycloak identity data as separate choices.

### Recommendation and remaining risks

**Recommend owner-controlled local bootstrap, local-first encrypted backup as an explicit choice, and a confirmation-led uninstall flow that separately handles Keycloak identity and AIOS application data.** Use Keycloak's temporary bootstrap mechanism only after version-specific implementation review, remove the temporary administrator, and provide no silent local-to-cloud identity recovery. This is a proposed direction, not a selected UX. Loss of local host, owner credential or backup key may still make identity unrecoverable; backup destination, retention and support costs are unknown.

### Exact Product Owner response required

Choose one option for bootstrap/ownership, recovery, backup destination/retention policy, and uninstall/data deletion. State who owns local recovery and whether remote backup/support is opt-in. If deferring, identify the requested usability, privacy, retention or recovery evidence. Keep separate the deletion of Keycloak state from AIOS application data.

## Required follow-up and approval sequence

1. The responsible Security, Engineering, DBA and Operations owners review their respective proposals and record evidence, changes and residual risks in the [specialist review matrix](specialist-review-matrix.md).
2. Do not treat a proposal as specialist evidence until that owner confirms it. Keep all existing specialist statuses pending until explicit approval is supplied.
3. Return these options to the Product Owner; record any new response in [decisions](../decisions.md) and [approval register](../approval-register.md) only after it is actually given.
4. Keep infrastructure and application work blocked until applicable product decisions, specialist approvals, tests and a separate implementation authorization exist.

## Evidence references

- Project baseline: [SEC-003 spec](../spec.md), [plan](../plan.md), [decision register](../decisions.md), [approval register](../approval-register.md), [Product Owner review](../product-owner-review.md), [SEC-002 decisions](../../production-identity-authorization/decisions.md).
- Specialist proposals: [Security](security-review-proposal.md), [Engineering](engineering-architecture-proposal.md), [DBA](dba-review-proposal.md), [Operations](operations-review-proposal.md).
- Official Keycloak references accessed 2026-11-25: [supported configurations](https://www.keycloak.org/server/supported-configurations), [database support](https://www.keycloak.org/server/db), [production configuration](https://www.keycloak.org/server/configuration-production), [reverse proxy](https://www.keycloak.org/server/reverseproxy), [hostname](https://www.keycloak.org/server/hostname), [bootstrap/admin recovery](https://www.keycloak.org/server/bootstrap-admin-recovery), [realm import/export limitations](https://www.keycloak.org/server/importExport).
- Official PostgreSQL references accessed 2026-11-25: [role attributes](https://www.postgresql.org/docs/18/role-attributes.html), [privileges](https://www.postgresql.org/docs/18/ddl-priv.html), [backup/restore](https://www.postgresql.org/docs/18/backup.html).

No cloud vendor was evaluated, so no provider-specific claims are made. Keycloak documentation is rolling/current; verify any claim against the exact release selected later.
