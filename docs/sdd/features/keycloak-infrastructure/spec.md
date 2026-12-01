# Keycloak Infrastructure and Deployment Foundation

**Specification ID:** AIOS-SPEC-SEC-003  
**Status:** Draft — approval required before implementation  
**Priority:** Critical foundation  
**Owner:** Product Owner; specialist owners to be designated  
**Last verified:** 2026-11-24 (repository deployment/database documents and official Keycloak documentation reviewed)

## User value and actors

AIOS needs a supportable self-hosted identity foundation for independent local installations and a separate cloud deployment. The foundation must give the Node.js BFF a secure, stable OIDC provider while isolating each installation's identity state, PostgreSQL credentials, secrets, backups, administration, and recovery.

Actors: local AIOS owner/operator; cloud operator; end user; Product Owner; Security Owner; Engineering Owner; DBA; Operations; Node.js BFF; Keycloak administrator; PostgreSQL administrator.

## Scope and out of scope

**In scope:** deployment topology and environment boundaries; Keycloak container and network requirements; realm/client and OIDC configuration policy; dedicated PostgreSQL persistence and least privilege; bootstrap, configuration, secret handling, TLS, backups, monitoring, recovery, upgrade, uninstall, acceptance, and operational gates.

**Out of scope:** installing or configuring Keycloak; changing Docker Compose, infrastructure, application source, PostgreSQL roles/credentials or schema; implementing BFF/OIDC callbacks; choosing a cloud provider/orchestrator or desktop shell; enabling protected routes, desktop sign-in, agent execution, or external actions.

## Existing decisions and constraints

This feature implements none of the identity decisions itself. It must comply with [SEC-002 decisions](../production-identity-authorization/decisions.md) and its [approval register](../production-identity-authorization/approval-register.md):

- DEC-SEC002-01 / DEC-SEC002-13: Keycloak is the self-hosted primary identity provider.
- DEC-SEC002-02: each local AIOS installation has an independent Keycloak instance.
- DEC-SEC002-03: cloud AIOS has a separate Keycloak instance.
- DEC-SEC002-14: browser authentication uses the Node.js BFF.
- DEC-SEC002-16: desktop authentication uses the associated local Node.js BFF; desktop technology and specialist validations remain open.
- Automatic account linking or identity synchronization is prohibited. Do not share Keycloak state, signing keys, databases, credentials, or sessions between local and cloud.

Existing repository evidence: the root [Docker Compose file](../../../../docker-compose.yml) defines PostgreSQL and Redis only; no Keycloak service exists. The application database uses PostgreSQL/Sequelize; current DB configuration and historical integration evidence do not establish that the `aios` role is least-privileged. Cloud deployment, desktop runtime, Keycloak provisioning, production secret delivery, and Keycloak recovery are not implemented or verified. Redis is not selected as Keycloak persistence or required infrastructure.

## Deployment architecture

### Topology

```mermaid
flowchart LR
  subgraph L1["Local AIOS installation A — independent"]
    ClientA[Browser or desktop client] --> BFFA[Node.js BFF]
    BFFA -->|OIDC backchannel; server-side tokens| KCA[Keycloak A]
    ClientA -->|Approved login frontchannel| KCA
    KCA -->|Dedicated DB role and database| PGA[(Local PostgreSQL A)]
    APIA[AIOS API A] -->|Separate AIOS DB role/database| PGA
  end
  subgraph L2["Local AIOS installation B — independent"]
    ClientB[Browser or desktop client] --> BFFB[Node.js BFF]
    BFFB -->|OIDC backchannel; server-side tokens| KCB[Keycloak B]
    ClientB -->|Approved login frontchannel| KCB
    KCB -->|Dedicated DB role and database| PGB[(Local PostgreSQL B)]
    APIB[AIOS API B] -->|Separate AIOS DB role/database| PGB
  end
  subgraph C["Separate cloud AIOS deployment"]
    Edge[Public TLS proxy / load balancer] -->|Approved public OIDC endpoints only| KCC[Cloud Keycloak]
    BrowserC[Browser] --> Edge
    BFFC[Node.js BFF] -->|Private OIDC backchannel| KCC
    KCC -->|Dedicated DB role and database| PGC[(Cloud PostgreSQL)]
    APIC[AIOS API] -->|Separate AIOS DB role/database| PGC
  end
```

The diagram distinguishes logical databases and credential scopes. Whether Keycloak and AIOS databases share a PostgreSQL server **within one local installation** is a DBA/Operations decision; they must remain separate databases and roles. No PostgreSQL server, database, Keycloak realm, issuer, signing key, secret, session store, or backup is shared between local installations or cloud. A cloud PostgreSQL service may be self-managed or managed only after the deployment and data-residency review; it is not a managed identity provider.

### Environments and containers

- Each local install has its own Keycloak instance, persistent data, dedicated Keycloak database/role, secrets, issuer, bootstrap lifecycle and backup domain. Multiple installs must run without shared state even when owned by one person.
- Development, integration test, staging and production use separate instances, databases, client credentials, signing state and exact callback allowlists. Tests use disposable/non-production identities; production accounts or secrets are never copied into lower environments.
- Local AIOS uses Docker-based deployment consistent with the existing stack. Keycloak and PostgreSQL are separate services with persistent storage and a private service network. Only explicitly required local frontchannel endpoints bind to loopback; database and management ports are not host-published. Internal BFF-to-Keycloak and Keycloak-to-PostgreSQL traffic stays on restricted service networks.
- Cloud uses an approved container platform and private application/database networks. Only the reviewed TLS edge exposes required Keycloak user-facing OIDC paths. Keycloak management/admin interfaces and PostgreSQL remain on private networks.
- Use an approved, maintained Keycloak container image pinned to an exact release and immutable digest; never use `latest` in deployment. Build-time options and extensions are reviewed, reproducible, and included in the pinned image. Run as the image's non-root user; no secrets are baked into images.
- Do not add Redis for Keycloak persistence. Use Redis only for a separately justified AIOS need; it is not a replacement for Keycloak's PostgreSQL database.

### Development, test, staging and production

Environment identity and access are independent. Development may use local-only test accounts and disposable data. Integration tests provision isolated Keycloak/PostgreSQL test fixtures through an approved harness. Staging mirrors production security boundaries with separate credentials and non-production identities. Production uses approved hostnames, TLS, secret injection, monitoring, backup and recovery. No environment may trust another environment's issuer or client secret by default.

## Keycloak configuration requirements

### Realm and clients

- Product Owner accepted one dedicated AIOS realm per independent Keycloak instance, reserving the `master` realm for administration, and tenant-per-realm for cloud (DEC-SEC003-01). Tenant lifecycle, administration and isolation semantics still require Security/Engineering validation; all applicable specialist approvals remain pending.
- Each local installation and cloud has its own issuer and realm/client configuration. Realm/client IDs may be repeated only if issuer validation keeps namespaces distinct; per-environment naming is preferred for operational clarity.
- The Node.js BFF is a confidential OIDC client. Its client secret/private credential exists only server-side in the approved secret store. Angular browser code and desktop application code are not confidential clients and receive no provider tokens or client secret. The accepted architecture uses the BFF; no public SPA/native client is introduced by this specification.
- Use Authorization Code flow at the BFF, with state/nonce validation and PKCE where supported by the approved BFF library. Implicit and Resource Owner Password Credentials/direct-grant flows are disabled. Service-account/client-credentials use requires a distinct reviewed client and is not a substitute for user identity.
- Register exact redirect and post-logout redirect URIs per environment. No wildcard redirect URIs or broad origins in staging/production. Local loopback address/port rules must be explicit, constrained, and tested for multiple simultaneous installations. Logout return destinations are allowlisted. Exact paths, schemes, ports and allowed origins require Security/Engineering approval.
- Keycloak client scopes, claims and roles are minimized. Do not map mutable email/display name to a principal key or use client roles as a substitute for AIOS authorization.

### Issuer, audience, keys and authentication

- The BFF pins the expected issuer for the associated Keycloak instance and validates issuer, signature/algorithm allowlist, `kid`, time claims, nonce/state, and expected client/audience/authorized party according to the final token type. Do not derive trusted issuer from request `Host`, forwarded headers, or client-supplied configuration. Reject unknown issuers; no local/cloud fallback.
- Use Keycloak-managed realm signing keys with unique key material per independent instance. Protect database and backup confidentiality because they may contain identity and signing state. Rotate under a documented procedure: publish/observe new verification keys, overlap old/new keys for the approved token-validity and clock-skew window, verify BFF/JWKS cache behavior, then retire old keys. Rotation cadence and algorithms are Security approvals, not selected values here.
- Authentication flows, required assurance, MFA/passkey policy, password policy, brute-force thresholds/lockout and recovery controls are explicit Security/Product Owner approvals. Before approval, do not claim a production-ready authentication policy. Avoid weakening controls to simplify local bootstrap.
- Admin access is separated from end-user access. Keep the master realm administrative accounts distinct, named and individually attributable; no shared default admin credential. Protect admin console/API on a private management path/network, restrict source access, require strong MFA and alert on administrative/configuration changes. Exact admin network and MFA requirements require review.
- Account creation, verification, disablement, password reset, recovery, local bootstrap ownership and cloud support policy must be defined without automatic account synchronization. Account recovery and local ownership UX remain open Product Owner decisions tracked in SEC-002; no behavior is inferred here.

## Database architecture

- Every Keycloak instance has a dedicated PostgreSQL database and dedicated login role, separate from the AIOS application database and runtime/migration credentials. Do not reuse `DB_USER=aios`, `DATABASE_URL`, AIOS application credentials, or a PostgreSQL administrator account.
- At minimum, the service role can connect only to its own database and access only its Keycloak schema/objects. It is not superuser, role creator, or able to connect to another AIOS installation's database. Keycloak's own schema migration needs must be documented for the selected release; DBA must provision ownership/grants and verify the actual startup/upgrade privilege set. Do not claim a separate migration role unless the selected Keycloak release supports that operating model.
- DBA owns database/server provisioning, network policy, encrypted storage, service-role provisioning/rotation, supported-version compatibility, schema ownership strategy and restore controls. Keycloak performs its documented schema lifecycle under the specifically approved service identity; AIOS Sequelize migrations do not manage Keycloak tables.
- The SEC-002 restricted AIOS `aios` role remains unverified. A Keycloak role test never substitutes for AIOS role verification, and vice versa.
- Encrypt database connections with TLS and server certificate verification when traffic crosses a host, trust, or cloud network boundary; cloud production DB connections require verified TLS. Local same-host/private-network encryption and disk encryption policy require Security/Operations approval. Never expose PostgreSQL to public ingress.
- Select PostgreSQL release only from the intersection of the chosen Keycloak release's supported database matrix and AIOS operational support. Pin and test exact versions before deployment; no version is selected by this SDD.

## Secrets and configuration

- Configuration is environment- and instance-specific. Non-secret configuration may be versioned and reviewed; issuer, hostname, database, TLS, client, proxy, health and network settings are validated before startup.
- Inject DB credentials, BFF client secret, bootstrap administrator material, TLS private keys and backup-encryption keys from an approved secret manager or protected runtime secret facility. Local development secrets stay in protected, untracked user-owned storage. Secret values must not appear in source, Compose files, images, frontend bundles, command lines, logs, test reports or exported diagnostics.
- Use separate secrets per Keycloak instance and environment. Rotate DB credentials, BFF client credentials, administrator recovery material, TLS certificates and backup keys through documented, tested procedures with overlap where supported. Rotation must not copy keys or credentials across local/cloud boundaries.
- Require TLS for public/frontchannel and cloud communication; use verified TLS for private backchannel/database links across trust boundaries. At-rest encryption uses host full-disk encryption for local deployments and an approved encrypted volume/database/key-management service for cloud. Availability and recovery of encryption keys are part of backup/restore planning.
- Startup validation fails closed on missing/invalid secrets, insecure hostname/proxy settings, unsupported DB version, broad redirect URI, production HTTP, public management/database listeners, or wrong issuer/client configuration. Readiness is not reported until database initialization is complete.

## Local installation lifecycle

1. A local installer/operator provisions an isolated Keycloak container, private network, persistent volume, dedicated database and role, per-install hostname/loopback endpoints, and secret references from a reviewed versioned configuration profile.
2. The first-administrator/bootstrap flow uses a one-time, short-lived, protected bootstrap credential or equivalent approved offline process. It is not a default password, image value, or long-lived environment secret. After initial admin creation, disable/remove bootstrap material and verify no default admin remains.
3. Ownership, initial administrator selection, user recovery, transfer of local instance ownership, backup destination, uninstall retention/deletion and recovery UX require explicit Product Owner decisions. SEC-002 approval `PO-SEC002-02` remains relevant.
4. Startup/restart uses a durable local Keycloak database and does not recreate empty identity state when a dependency is unavailable. Readiness includes completed initialization/database connectivity; liveness detects process health. A database outage denies new login and operations requiring identity; it never falls back to cloud or anonymous access.
5. Local health/logging is privacy-minimized and local-first. Remote telemetry or support export requires an explicit privacy/product decision; credentials, tokens, user secrets and authentication payloads are never logged.
6. Upgrade uses a pinned image, staged database backup, version compatibility review, test installation, migration/rollback rehearsal and outage plan. Never assume a Keycloak database can be downgraded by swapping the image; recovery may require restoring the matching pre-upgrade database and image.
7. Uninstall securely stops/removes the instance and its service secrets. Retain/export or erase the dedicated database, signing state, backups and local user identity data only according to approved owner consent/retention policy. Never delete AIOS application data implicitly or move identity data to cloud as a cleanup shortcut.

## Cloud deployment and operations

- Cloud Keycloak is a separate self-hosted instance with a stable externally configured HTTPS hostname/issuer. A reverse proxy/load balancer terminates or re-encrypts TLS according to approved topology; overwrite forwarded headers, restrict Keycloak backend access to trusted proxy addresses, and do not trust direct client-supplied proxy headers.
- Expose only required public OIDC/login endpoints. Keep admin API/console and management endpoints private or deny them at the edge. Restrict PostgreSQL to Keycloak/backend networks. Node BFF uses a private backchannel where supported; browser redirects use the configured public issuer.
- Pin hostname/scheme/path; do not accept dynamically derived production issuer URLs from Host/X-Forwarded-Host. Restrict proxy headers and direct backend access. Cert lifecycle and expiry alerts are mandatory.
- First-release high availability is **not assumed**. A single cloud Keycloak node may be evaluated only against approved availability targets and recovery risks; multi-node/single-cluster or multi-cluster design is future scale work requiring Operations/Security review. Database, load balancer, networking and operator procedures are part of any HA claim; replicas alone do not establish HA.
- Future scaling must test CPU/memory, login throughput, DB connection pool/write load, cache/network behavior, proxy limits and recovery under the chosen deployment. Keycloak load shedding and resource limits are configured from measured capacity. No SLO, size, or replica count is invented here.
- Monitoring covers readiness/liveness, DB pool/latency/errors, auth errors and brute-force events, admin/config changes, certificate and key rotation, disk/volume capacity, image/version drift, backup age/failure, restore-drill status and suspicious issuer/client configuration. Management health/metrics endpoints remain private; logs exclude secrets and tokens.
- Operations maintains incident response, patch cadence, rollback/restore runbooks, service ownership, alert routing, backup encryption/key custody, RPO/RTO and support lifecycle. Cloud RPO/RTO/availability targets require Operations/Product Owner approval. Local installations have independent recovery responsibilities and no assumed central recovery service.

## Functional requirements

| ID | Requirement |
|---|---|
| AIOS-SEC-003-FR-001 | Each local AIOS installation MUST have an independently provisioned Keycloak instance, persistent identity state, issuer, dedicated database/role, secrets, administrator lifecycle and backup domain. |
| AIOS-SEC-003-FR-002 | Cloud AIOS MUST use a separate self-hosted Keycloak instance and isolated database, credentials, secrets, signing state and recovery domain from every local installation. |
| AIOS-SEC-003-FR-003 | Development, test, staging and production MUST use distinct Keycloak instances or explicitly isolated non-production fixtures, databases, client credentials and issuer allowlists; production identities/secrets MUST NOT be copied into lower environments. |
| AIOS-SEC-003-FR-004 | Local and cloud infrastructure MUST NOT share Keycloak database state, credentials, signing keys, sessions, backup sets, or automatic account/identity synchronization. |
| AIOS-SEC-003-FR-005 | Keycloak and PostgreSQL MUST run as distinct container/service boundaries on private networks; only required frontchannel traffic may be exposed. Database and management ports MUST NOT be publicly exposed. |
| AIOS-SEC-003-FR-006 | Container images MUST be pinned to approved releases and immutable digests, run with least privilege, and contain no runtime secrets. `latest` MUST NOT be used in deployed environments. |
| AIOS-SEC-003-FR-007 | Keycloak readiness MUST reflect successful initialization and database availability; liveness and readiness/management endpoints MUST be private and usable by authorized probes without exposing admin or identity data. |
| AIOS-SEC-003-FR-008 | Restart, process failure or DB outage MUST NOT reset identity state or enable fallback authentication. Recovery MUST use the same instance's durable state or fail closed. |
| AIOS-SEC-003-FR-009 | Each independent Keycloak instance MUST use an approved dedicated AIOS realm strategy; application users MUST NOT be placed in the `master` admin realm. Cloud tenant-per-realm is the recorded Product Owner selection; tenant lifecycle, administration and isolation semantics require Security/Engineering validation before implementation. |
| AIOS-SEC-003-FR-010 | The Node.js BFF MUST be configured as a confidential OIDC client with credentials held server-side. No Angular or desktop bundle may contain a Keycloak client secret or receive provider access/refresh tokens. |
| AIOS-SEC-003-FR-011 | Redirect and post-logout redirect URIs MUST be exact, environment-specific allowlists. Wildcards are prohibited in staging/production; local loopback rules must be constrained and tested across multiple installations. |
| AIOS-SEC-003-FR-012 | The BFF MUST validate exact configured issuer, signature, allowed algorithms, time, state/nonce and expected client/audience for each flow; it MUST reject issuer/audience confusion and never infer issuer from request headers. |
| AIOS-SEC-003-FR-013 | Signing keys MUST be unique per instance, securely persisted/backed up, rotated through an approved overlap procedure, and verified through BFF/JWKS cache tests before retiring old keys. |
| AIOS-SEC-003-FR-014 | Authentication flows MUST disable unapproved insecure grants; MFA, password, brute-force/lockout, session and recovery policies MUST be approved and tested before production. |
| AIOS-SEC-003-FR-015 | Keycloak administrator access MUST be separate from end-user access, attributable, strongly protected, restricted to an approved management network, and audited. No default/shared administrator credential may remain after bootstrap. |
| AIOS-SEC-003-FR-016 | User provisioning, disablement, recovery, local administrator/bootstrap and ownership-transfer behavior MUST follow explicit approved policies and MUST NOT auto-link or synchronize identities across instances. |
| AIOS-SEC-003-FR-017 | Every Keycloak instance MUST use a dedicated PostgreSQL database separate from the AIOS application database; its credentials MUST be distinct from AIOS runtime, migration, test and administrator roles. |
| AIOS-SEC-003-FR-018 | The Keycloak DB login MUST be non-superuser, unable to create roles or access other deployment databases, and limited to the approved Keycloak database/schema and required operations. Actual upgrade/startup privileges MUST be captured by DBA verification. |
| AIOS-SEC-003-FR-019 | DBA owns Keycloak database provisioning, object ownership, service-role grants and backup/restore policy. Keycloak schema upgrades MUST be performed only through the supported, versioned Keycloak startup/upgrade process; Sequelize migrations MUST NOT manage Keycloak schema. |
| AIOS-SEC-003-FR-020 | Backups MUST capture a transactionally consistent Keycloak PostgreSQL state and all required deployment configuration/key/secret recovery references, be encrypted, access-controlled and kept separate per instance. Realm export alone MUST NOT be treated as a full backup. |
| AIOS-SEC-003-FR-021 | Restore MUST recover a matching Keycloak image/configuration/database state, preserve the intended issuer and signing trust, and pass login/client/administrator checks before traffic is restored. RPO/RTO remain approved Operations values, not assumed defaults. |
| AIOS-SEC-003-FR-022 | Each environment/instance MUST have separately validated non-secret configuration and secret references; production issuer, hostname, proxy, database, redirect and TLS values MUST be explicit and fail closed when invalid. |
| AIOS-SEC-003-FR-023 | Database, client, bootstrap, TLS and backup secrets MUST be injected from an approved protected secret facility and MUST NOT be committed, baked into images, exposed in frontend bundles, logged or placed in command-line arguments. |
| AIOS-SEC-003-FR-024 | Secrets and credentials MUST be unique by environment/instance and rotatable through documented procedures; rotation MUST be tested without copying secret material between local/cloud instances. |
| AIOS-SEC-003-FR-025 | Public Keycloak traffic and cloud backend/database traffic across trust boundaries MUST use verified TLS; stored databases, volumes and backup media MUST use approved encryption-at-rest and key-custody controls. |
| AIOS-SEC-003-FR-026 | Startup/configuration validation MUST reject insecure production HTTP, broad redirect URIs, dynamic/untrusted hostnames, wrong issuer/client, unsupported database versions, exposed management/DB listeners and missing secrets; logs/diagnostics MUST redact credentials and tokens. |
| AIOS-SEC-003-FR-027 | Local provisioning MUST use a one-time protected bootstrap process, remove/disable bootstrap credentials after first administration, and preserve durable identity data across restart. Account ownership and recovery UX require Product Owner decision. |
| AIOS-SEC-003-FR-028 | Keycloak upgrade/patch MUST use a pinned supported release, compatibility review, pre-upgrade backup, staging rehearsal, health/identity checks and a tested restore/rollback plan; image rollback alone MUST NOT be assumed safe. |
| AIOS-SEC-003-FR-029 | Uninstall/cleanup MUST separate Keycloak identity data from AIOS application data and apply explicit owner-approved retention, export, backup deletion and secret/key destruction behavior. |
| AIOS-SEC-003-FR-030 | Cloud Keycloak MUST have a stable HTTPS issuer/hostname behind an approved proxy boundary; forwarded headers MUST be overwritten by trusted proxies and direct backend access restricted. Admin and management interfaces MUST NOT be internet-exposed. |
| AIOS-SEC-003-FR-031 | High availability MUST NOT be represented as first-release scope without explicit Product Owner and Operations approval. Any scaling/HA design MUST include database, network, proxy, health, failure-mode and recovery evidence. |
| AIOS-SEC-003-FR-032 | Monitoring MUST alert on readiness/DB failures, authentication/brute-force anomalies, admin/config changes, certificate/key expiry/rotation, storage pressure, backup failures, image drift and failed restore drills without logging credentials or tokens. |
| AIOS-SEC-003-FR-033 | Operations MUST define and test instance-specific backup, restore, disaster-recovery, incident, credential rotation and patch runbooks. Cloud RPO/RTO/availability and local support/recovery responsibilities require approval. |
| AIOS-SEC-003-FR-034 | Deployment configuration MUST be reproducible and reviewable, with versioned non-secret profiles, explicit image/database compatibility, per-instance identifiers and documented ownership; manual drift MUST be detectable. |
| AIOS-SEC-003-FR-035 | The design MUST support future cloud growth without changing the local/cloud identity isolation invariant. Commercial tenancy, realm partitioning, capacity limits, and additional cloud replicas require separate Product Owner/Security/Operations approval. |

## Non-functional requirements

- Fail closed on identity-provider, database, configuration, key-discovery, readiness or secret-store failure.
- No unauthenticated public access to database/admin/management endpoints. Public OIDC endpoints expose only the required login/discovery/key functionality.
- No numeric availability, latency, throughput, RPO/RTO, retention or MFA threshold is asserted until its owner approves it.
- Use supported Keycloak/PostgreSQL combinations and supported container/Java platform versions for the pinned release.
- Preserve per-instance identity availability and recovery; no cross-instance failover or state replication.
- Operational logs and metrics are privacy-minimized; no token, password, client secret, DB password, private key or user recovery secret is logged.
- Local resource use and backup capacity must be measured on supported target devices before product sizing is approved.

## Decisions, risks and dependencies

The detailed unresolved decision IDs and owners are in [decisions.md](decisions.md); role-based approvals and blocking effects are in [approval-register.md](approval-register.md). This specification depends on SEC-002 Product Owner decisions DEC-SEC002-01/02/03/14/16 and the open SEC-002 account recovery/local ownership, database role, secret management, enablement and Operations approvals. The current AIOS `aios` PostgreSQL role remains unverified.

## Acceptance criteria and tests

Requirements map to proposed scenarios in [acceptance-tests.md](acceptance-tests.md). No test is marked passed unless executed against an authorized isolated environment. Threats and mitigations are in [threat-model.md](threat-model.md). Implementation readiness is blocked until Product Owner and specialist gates are closed.

## Implementation status and evidence

Status: `DOCUMENTED_ONLY`. The repository's current Compose file defines PostgreSQL and Redis, not Keycloak; no Keycloak deployment, separate Keycloak database/role, cloud identity deployment, or Keycloak backup/restore evidence is present. No infrastructure or application change is authorized by this SDD.

## Official documentation references

Reviewed 2026-11-24. The exact Keycloak version for deployment remains unselected; re-check the version-specific docs and supported configuration matrix before implementation.

- [Production configuration](https://www.keycloak.org/server/configuration-production)
- [Container deployment](https://www.keycloak.org/server/containers)
- [Database configuration and supported DB versions](https://www.keycloak.org/server/db)
- [OIDC endpoints and discovery](https://www.keycloak.org/securing-apps/oidc-layers)
- [Hostname configuration](https://www.keycloak.org/server/hostname)
- [Reverse proxy](https://www.keycloak.org/server/reverseproxy)
- [TLS](https://www.keycloak.org/server/enabletls)
- [Health checks](https://www.keycloak.org/observability/health)
- [Management interface](https://www.keycloak.org/server/management-interface)
- [High availability overview](https://www.keycloak.org/high-availability/introduction)
- [Realm import/export limitations](https://www.keycloak.org/server/importExport)
- [Server administration guide](https://www.keycloak.org/docs/latest/server_admin/)
