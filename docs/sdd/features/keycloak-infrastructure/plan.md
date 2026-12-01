# Technical Plan — Keycloak Infrastructure and Deployment Foundation

**Plan ID:** AIOS-PLAN-SEC-003  
**Status:** Draft; pending Product Owner and specialist approvals  
**Related specification:** [AIOS-SPEC-SEC-003](spec.md)

## Design and boundaries

### Current repository architecture

The root [Docker Compose file](../../../../docker-compose.yml) currently defines PostgreSQL and Redis only. The API's PostgreSQL connection uses Sequelize and AIOS `DB_*` settings. There is no Keycloak service, Keycloak DB, Keycloak role, cloud deployment, image pin, Keycloak secret-delivery path, or Keycloak health/backup runbook. Do not treat the Compose PostgreSQL role or historical `postgres` integration runs as proof that an AIOS or Keycloak runtime role is least-privileged.

### Target local installation

```mermaid
flowchart LR
  subgraph Device["One local AIOS installation — private host boundary"]
    User[Browser or desktop client] -->|Loopback frontchannel only| LocalEdge[Local BFF / approved local auth endpoint]
    User -->|Required login/discovery frontchannel only| LocalKC[Keycloak container]
    LocalEdge -->|Private service network; OIDC code exchange| LocalKC
    LocalEdge -->|AIOS data; separate role/database| LocalPG[(PostgreSQL)]
    LocalKC -->|Keycloak-only role/database| LocalPG
    LocalPG --> LocalVol[(Encrypted/persistent host storage)]
    LocalKC --> KCSecret[Protected per-install secret references]
    LocalPG --> Backup[Per-install encrypted backup destination]
  end
  Other[Other local installation or cloud] -. no shared state, keys or sessions .-> LocalKC
```

The local frontchannel must use a stable, explicitly configured loopback origin/issuer reachable by the user's browser; port allocation and behavior with multiple installations remain an Engineering decision. Expose only required auth endpoints on loopback. BFF-to-Keycloak and Keycloak-to-PostgreSQL are private service-to-service flows. Do not publish PostgreSQL, Keycloak management, or database administration ports to the host/network in production-like local profiles. If local Keycloak's browser-facing listener is mapped to loopback, bind it to loopback explicitly and verify IPv4/IPv6 behavior.

### Target cloud deployment and environment isolation

```mermaid
flowchart LR
  Browser[Browser] --> Edge[Public TLS reverse proxy / load balancer]
  Edge -->|Allowlisted user OIDC endpoints only| KC[Separate cloud Keycloak instance]
  BFF[Node.js BFF] -->|Private verified-TLS backchannel| KC
  KC -->|Dedicated Keycloak DB role| KCDB[(Cloud Keycloak database)]
  API[AIOS API] -->|Different AIOS DB role| AIDB[(Cloud AIOS application database)]
  KCDB --> Backup[Encrypted cloud backup / PITR]
  AIDB --> Backup
  Admin[Authorized administrator] -->|Private management path| AdminEdge[Restricted admin proxy or network]
  AdminEdge -->|Admin API/console; not public ingress| KC
  Probe[Authorized health probe] -->|Private management interface| KC
```

Cloud Keycloak and its database are separate from all local installations. Public traffic reaches Keycloak only through the approved TLS edge; BFF backchannel traffic uses a private route. Admin and management interfaces are private. `KC_HOSTNAME`/public issuer is fixed for the deployment; trusted proxies overwrite forwarded headers, and direct Keycloak backend access is restricted.

Each environment is a separate trust boundary:

```mermaid
flowchart TB
  Dev[Development Keycloak + DB + secrets] -. no shared identity state .-> Test[Test Keycloak + isolated test DB + test secrets]
  Test -. no shared identity state .-> Stage[Staging Keycloak + DB + staging secrets]
  Stage -. no shared identity state .-> Prod[Production Keycloak + DB + production secrets]
  LocalA[Local install A + own issuer/DB/secrets] -. isolated .-> LocalB[Local install B + own issuer/DB/secrets]
  LocalB -. isolated .-> Cloud[Cloud Keycloak + own issuer/DB/secrets]
```

These are logical boundaries, not a selection of a cloud, database vendor, orchestrator or admin gateway. A later cloud platform design must preserve them.

### Component responsibilities

| Component | Responsibility and allowed connection |
|---|---|
| Keycloak service/container | OIDC identity, realm/client configuration, admin/user lifecycle, Keycloak schema migration supported by the selected release. Connect only to its own PostgreSQL DB and approved proxy/management routes. |
| Keycloak PostgreSQL database | Persistent realm, user, client, credential and key-related state. Separate database and role from AIOS application data; persistent encrypted storage and tested backup/restore. |
| Node.js BFF | SEC-002 browser/desktop session boundary and OIDC confidential client. Holds provider client credentials and provider tokens server-side. No frontend or desktop secret. |
| TLS proxy/load balancer (cloud) | TLS ingress, strict host/path allowlist, forwarded-header overwrite, rate/request limits, and backend isolation. It is not an identity authority. |
| Local loopback edge | Optional local path router for BFF and Keycloak frontchannel. It must not listen on non-loopback by default or make admin/management/database interfaces public. Exact implementation is open. |
| Secret facility | Environment/instance-scoped secret delivery, access audit, rotation and recovery; never source/image/frontend. |
| Monitoring/backup system | Private readiness/metrics, redacted event collection, encrypted per-instance backup and restore evidence. No automatic local-to-cloud identity backup/sync. |

### Realm, client and flow proposal

- **Realm baseline:** the Product Owner accepted one dedicated AIOS realm per independent Keycloak instance, reserving `master` for administration, and tenant-per-realm for cloud (DEC-SEC003-01). Tenant lifecycle, administration and isolation semantics remain subject to Security/Engineering validation; no implementation is authorized.
- **BFF client:** one confidential client per instance/environment, with a unique secret and exact callback/logout URI list. Client credentials are server-side. The Angular app and desktop client do not get provider tokens or a secret. Do not create a public client unless a separately approved architecture supersedes the BFF decisions.
- **OIDC flow:** BFF Authorization Code flow with `state`, `nonce`, PKCE where supported, server-side code exchange and strict callback validation. Disable implicit and direct password grant flows. Device/native and direct-to-Keycloak flows are not added by this spec.
- **Issuer/audience:** configure a fixed issuer per instance, loaded from trusted config. Validate discovery metadata against that exact issuer and TLS; validate signature, `kid`, algorithm, time, nonce/state, expected client/audience and authorized party as appropriate to the exact token. Reject an unknown issuer; no host-derived issuer or cross-instance fallback.
- **Redirects:** exact environment-specific callback and post-logout URIs, minimal origins, no wildcards outside narrowly bounded development. Local loopback ports must be allocated deterministically or securely reserved and tested for concurrent installs; exact choice needs Engineering/Security approval.
- **Authentication assurance:** enforce only an explicitly approved user assurance profile. MFA, password/passkey, brute-force and recovery values remain open; no default is represented as production policy.

### Network and TLS boundaries

- Local containers join a per-install private network. The Keycloak DB accepts connections only from that instance's Keycloak service and approved DBA/backup control plane. AIOS API runtime credentials cannot access the Keycloak database.
- Cloud Keycloak accepts user-facing traffic only from the public reverse proxy and private BFF backchannel. PostgreSQL accepts traffic only from Keycloak and reviewed backup/admin paths.
- Use TLS on public Keycloak endpoints. For reverse-proxy re-encryption, use verified TLS between proxy and Keycloak; if edge TLS termination is proposed, its private-network threat and compensating controls require Security approval. Proxy headers must be overwritten, and Keycloak trusts only the designated proxy path/addresses. Do not expose a bypass route.
- Set a stable hostname and issuer; do not make production URLs dynamic from arbitrary `Host`/`X-Forwarded-*`. Admin API/console and management port (commonly `9000` when health/metrics are enabled) are private.
- Cloud PostgreSQL TLS must verify the server certificate. Local PostgreSQL TLS is required when the DB connection crosses host/trust boundaries; same-host local policy is pending Security/Operations approval. Never disable certificate validation to make deployment work.

## Database, ownership and migration

Each Keycloak instance receives a dedicated database and service login. A DB server may be shared only among services within the same local installation when DBA/Security approve; database names, roles and grants stay separate. No DB server is shared across local installations and cloud.

```mermaid
flowchart TB
  DBA[DBA provisioning identity] -->|create database, owner and least-privilege service role| KCDB[(Dedicated Keycloak database)]
  KC[Keycloak service] -->|approved schema/runtime/upgrade privileges only| KCDB
  AIOS[AIOS API] -->|separate application role only| AIDB[(AIOS application database)]
  AIOSTest[Isolated AIOS test admin] -->|test DB only| TestDB[(aios_test)]
  Owner[Non-login DB/object owner where supported] -->|ownership per approved design| KCDB
  Backup[Backup identity] -->|read/restore scope only; separate credentials| KCDB
```

Keycloak performs its own schema lifecycle, which may require DDL during supported startup/version upgrades. Do not assume a generic app runtime role is sufficient or claim least privilege without testing the selected Keycloak release. DBA provisions the DB/schema/owner and grants the minimum rights required by that release; the approval must state which actor executes schema migration and which privileges exist during and after upgrade. Avoid superuser/`CREATEROLE`/`CREATEDB`; test allowed operations and denied cross-database access. The AIOS Sequelize CLI does not own Keycloak migrations.

The existing AIOS `aios` account and historical `postgres`-role test evidence are not Keycloak credentials or proof of restricted AIOS privileges. Keep the two review tracks separate.

## Configuration and secret flow

```mermaid
sequenceDiagram
  participant Op as Authorized operator / secret facility
  participant Host as Installation host or cloud runtime
  participant KC as Pinned Keycloak container
  participant DB as Dedicated PostgreSQL database
  Op->>Host: Deliver reviewed non-secret profile and protected secret references
  Host->>KC: Start with pinned image; inject secrets at runtime only
  KC->>DB: TLS-authenticated connection with per-instance DB credential
  DB-->>KC: Database ready or explicit failure
  KC-->>Host: Readiness UP only after initialization and DB checks
  Note over Op,DB: Never put secret values in source, image, frontend, command line or logs
```

Non-secret configuration is versioned by environment/instance: image digest, realm/client identifiers, hostname/issuer, TLS/proxy mode, network bindings, DB endpoint/name, readiness/management policy and allowed redirect URIs. Secret values are injected by an approved facility at runtime; configuration validation checks that references are present without printing values. Local `.env` use is development-only, untracked, protected by OS permissions and not accepted as production secret management.

Rotation inventory: Keycloak DB credential; BFF confidential-client secret; bootstrap/admin recovery material; TLS cert/private key; Keycloak realm signing key; backup encryption key; secret-facility access credential. Every credential has an owner, scope, rotation procedure, overlap/revocation method, audit record and recovery path. Rotations are environment/instance-specific.

## Backup, restore and recovery

- PostgreSQL backup/PITR is the authoritative recovery source for Keycloak state. Take transactionally consistent backups with tested restore. Capture image digest, supported version, non-secret config/realm/client profile, hostname/issuer, TLS references, secret/key references, and recovery instructions as a coordinated set.
- Realm JSON export is supplementary configuration/portability evidence only. Keycloak documentation warns that realm exports are not consistent as a full backup and do not include persisted sessions, events, workflow state or revoked tokens. Do not use exports as a substitute for DB backup/restore.
- Encrypt backups before off-host storage, restrict backup and restore identities, separate key material, verify integrity, monitor backup age/failure and run restore drills. Keep each local installation's backups under that installation's owner/control; do not silently upload local identity state to cloud.
- Cloud backup/PITR retention, cross-zone/region copies, immutability and recovery target require Operations/Security/Product Owner approval. Local recovery target and removable-media policy also require approval.
- Restore the matching Keycloak version/config/database and preserve the intended hostname/issuer/signing trust. Confirm DB readiness, issuer discovery, signing JWKS, BFF client, admin access, login/logout and recovery before returning traffic. A restored instance must not be joined to another instance.
- On backup compromise, revoke storage access, rotate affected encryption/DB/admin/client secrets, assess whether signing keys must be rotated and invalidate sessions according to the response plan. Never restore an untrusted backup into a production trust boundary.

## Upgrade, startup, scale and uninstall

- Pin image tag and digest and capture SBOM/provenance according to Security/Engineering policy. Track Keycloak security advisories and supported database matrix. No Keycloak version has been approved here.
- Before upgrade, verify release notes and supported direct upgrade path; take and validate a pre-upgrade DB backup; rehearse against isolated staging copy; check schema migration duration, readiness, BFF OIDC compatibility, key/session behavior and rollback. Image downgrade alone is not a rollback guarantee; restore matching DB/config/image when supported by the plan.
- Startup/liveness/readiness are distinct. Readiness is false while schema/database initialization is incomplete; management health/metrics ports are private and not routed from public ingress. Graceful shutdown drains requests within the approved orchestration window.
- Single-node local and cloud deployment is the initial sizing candidate only, subject to approval. HA is not included by default. Future horizontal scaling requires validated cache/network, DB capacity, load balancing, sticky-session behavior if required, backup/failover and RTO/RPO evidence.
- Uninstall stops the instance, securely revokes/erases secrets and handles DB/volume/backups under explicit owner retention/deletion policy. Do not remove the AIOS app database or user data as a side effect. Avoid preserving active secrets in ordinary backups after uninstall.

## Failure and operational behavior

| Failure | Required behavior |
|---|---|
| Keycloak DB unavailable or authentication fails | Readiness remains down; no login/session fallback; alert with redacted diagnostics. |
| Keycloak starts with invalid hostname/proxy/issuer/client | Fail startup/readiness; do not advertise a guessed issuer or permit login. |
| Secret missing, expired or cannot be read | Fail startup/rotation action explicitly; do not use empty/default credentials. |
| Invalid/unknown signing key or issuer | BFF rejects authentication; no cross-instance or development fallback. |
| Backup stale, corrupt or restore fails | Keep deployment in recovery state; do not claim RPO/restore readiness; escalate to owner/operator. |
| Proxy or host-header spoofing | Reject request or ensure trusted proxy overwrites headers; block direct backend bypass. |
| Upgrade migration fails | Keep traffic out of not-ready instance; follow rehearsed restore/rollback procedure; no blind downgrade. |
| Local installation removed | Apply explicit local owner retention/secure-delete policy; never sync identity to cloud for continuity. |
| Monitoring/management endpoint exposed publicly | Block at network/proxy and fail security acceptance. |
| MFA/brute-force/account policy unset | Keep environment non-production; do not infer a production default. |

## Alternatives and decisions

Keycloak is mandatory and is not compared as an identity-provider choice. Deployment options that remain open are: local DB co-location on a per-install PostgreSQL server versus a dedicated local PostgreSQL service; cloud managed PostgreSQL versus self-managed PostgreSQL; cloud container platform/proxy; one cloud realm versus future tenant partitioning; single-node first release versus approved HA; secret manager/backup product; and local install/admin/recovery lifecycle. DEC-SEC003 entries contain the recommendation, decision owner and blocking approval. No option is silently selected here.

## Verification plan

Use the [acceptance suite](acceptance-tests.md) and [threat model](threat-model.md). Validate rendered Mermaid when an existing approved renderer is available; no tool installation is part of this task. Infrastructure acceptance requires authorized disposable local/test environments and cloud staging. No tests are recorded passed in this document update.

Implementation remains blocked until Product Owner decisions and Security, Engineering, DBA and Operations approvals in [approval-register.md](approval-register.md) are recorded, then implementation tasks are separately authorized.
