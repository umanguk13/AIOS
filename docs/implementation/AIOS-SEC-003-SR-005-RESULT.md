# AIOS SEC-003 SR-005 — Technical Evidence Preparation Result

**Review ID:** AIOS-SEC-003-SR-005  
**Review date:** 2026-11-26  
**Overall status:** `SR005_PARTIAL`  
**Approval status:** `APPROVED: NONE`  
**Implementation authorization:** NOT GRANTED  
**Scope:** Repository architecture inspection, current vendor compatibility evidence, and non-production test preparation only.

## 1. Executive summary

The current repository and relevant SEC-002/SEC-003/SR-001 through SR-004 materials were inspected. Live evidence confirms that AIOS currently has an Angular frontend, Node.js API, Python AI engine, PostgreSQL and Redis Compose services, but no Keycloak service, production OIDC/BFF authentication, or desktop shell. The host exposes Node.js `v26.13.1`, npm `11.5.2`, and Docker CLI `29.8.1`; the Docker Linux engine is unreachable.

Current official vendor material supports Keycloak `26.8.2` with PostgreSQL 16.x (candidate PostgreSQL `16.16`), and registry metadata supplies immutable candidate image digests. This is compatibility evidence only, not a selected or approved production baseline. Database privilege validation and the isolated Keycloak experiment are blocked because Docker Engine is unavailable and existing resource isolation cannot be confirmed. No new container, database, role, volume, secret, or account was created.

Required SR-005 deliverables are in the linked review package, and the SDD index/roadmap have been updated. All nine formal specialist gates remain `PENDING`.

## 2. Work completed

- Current manifests, Compose, AIOS DB config, authentication middleware/service, frontend inventory, desktop decision, secret guidance, and architecture material inspected.
- Current official Keycloak/PostgreSQL support and image digest evidence gathered, with retrieval date and limitations.
- Database privilege, isolated Keycloak, OIDC contract, secrets, backup/recovery, network, and operations evidence requirements prepared.
- Gate-by-gate SR-005 matrix created and the existing evidence closure matrix updated with a preserved SR-005 addendum.
- Test results are recorded in [SR-005-TEST-RESULTS.md](SR-005-TEST-RESULTS.md).

## 3. Technical experiment outcomes

| Workstream | Result | Explanation |
|---|---|---|
| Current architecture verification | `PASS` (source inspection only) | Current configuration and capability boundaries are described with repository evidence; no runtime DB inspection was possible. |
| Keycloak/PostgreSQL compatibility | `PASS` (vendor evidence only) | Candidate Keycloak `26.8.2` + PostgreSQL `16.16` is within current published support. Candidate image digests exist, but no image was pulled/scanned or approved. |
| PostgreSQL privilege validation | `BLOCKED` | Docker Engine named pipe unavailable; no isolated database/role and no `psql`/`pg_isready`. No privilege operation was attempted. |
| Isolated Keycloak experiment | `BLOCKED` | Docker Engine unreachable and existing resources/resource headroom could not be inventoried. No deployment, image pull, realm, account, or secret was created. |
| BFF/OIDC contract validation | `NOT_RUN` | Neutral contract and threat-aware tests prepared; production OIDC is not implemented and integration is outside this scope. |
| Secrets/key management | `BLOCKED` | Repository documents generic environment-variable use only; no approved production secret facility, Keycloak secret, or key-custody process exists. |
| Backup/recovery | `NOT_RUN` | No backup target or test DB exists; no restore was performed. A restore requires explicit confirmation and a verified disposable destination. |
| Network/admin security | `NOT_RUN` | No Keycloak network, proxy, hostname, TLS or admin path exists. Existing AIOS Compose was not changed. |
| Operations readiness | `NOT_RUN` | No named operators, monitoring, alerts, patch policy, support channel, recovery target, or runbook exercise. |

Detailed evidence:

- [Architecture verification](../sdd/features/keycloak-infrastructure/reviews/technical-architecture-verification-sr005.md)
- [Compatibility](../sdd/features/keycloak-infrastructure/reviews/keycloak-postgresql-compatibility-sr005.md)
- [DB privilege validation](../sdd/features/keycloak-infrastructure/reviews/database-privilege-validation-sr005.md)
- [Keycloak experiment](../sdd/features/keycloak-infrastructure/reviews/keycloak-isolated-experiment-sr005.md)
- [BFF/OIDC contract](../sdd/features/keycloak-infrastructure/reviews/bff-oidc-contract-validation-sr005.md)
- [Secrets/key management](../sdd/features/keycloak-infrastructure/reviews/secrets-and-key-management-evidence-sr005.md)
- [Backup/recovery](../sdd/features/keycloak-infrastructure/reviews/backup-recovery-evidence-sr005.md)
- [Network security](../sdd/features/keycloak-infrastructure/reviews/network-security-evidence-sr005.md)
- [Operations readiness](../sdd/features/keycloak-infrastructure/reviews/operations-readiness-evidence-sr005.md)
- [Evidence closure matrix](../sdd/features/keycloak-infrastructure/reviews/evidence-closure-matrix-sr005.md)

## 4. Versions and environment

- Host runtime: Node.js `v26.13.1`; npm `11.5.2`.
- Docker CLI `29.8.1`, context `desktop-linux`; Docker Engine API not available at `npipe:////./pipe/dockerDesktopLinuxEngine`.
- Existing Compose reference: `postgres:16-alpine` (floating tag), `redis:7-alpine`, named volumes `postgres_data` and `redis_data`; PostgreSQL host port 5432 published.
- Candidate only: Keycloak `26.8.2` and PostgreSQL `16.16`; official vendor support matrix includes PG 16.x. Digest observations are time-specific registry metadata, not approved production pins.
- Actual PostgreSQL server version, running containers/volumes, Docker architecture/resource headroom, DB role grants, and any Keycloak runtime version are unknown.

## 5. Discrepancies identified

1. Historical SR-001 states cloud tenancy was deferred; later current decisions/specification select tenant-per-realm subject to Security/Engineering review. Preserve SR-001 as history; use the current decision register.
2. The current decisions register records the Product Owner's local shared PostgreSQL server selection, conditional on DBA/Operations validation; some specification wording still calls this a pending physical-placement choice. Reconcile living wording without upgrading the conditional direction into approval.
3. Existing architecture materials describe intended BFF/OIDC behavior, while current source has no production OIDC and production authentication rejects requests.
4. Existing Compose's `postgres:16-alpine` is mutable and digest-unpinned. No Keycloak release or service exists.

## 6. Security and privacy implications

No identity state, credentials, secrets, or production data were accessed or exposed. The existing AIOS database role remains independently unverified. The current `DB_USER`/`DB_PASSWORD` configuration and published PostgreSQL port cannot be treated as evidence of a safe Keycloak boundary. Keycloak, BFF tokens, signing keys, secrets and backups must remain separate per independent local/cloud instance. Email is only the selected login identifier by Product Owner direction; no recovery, legal basis, retention or location is inferred here.

No agent may bypass user authorization; authorization must fail closed; high-impact autonomous actions require approval. No such behavior was exercised as part of this technical evidence task.

## 7. Nine formal approval gates

| Gate | Role | Status |
|---|---|---|
| SEC-SEC003-01 | Security Owner | `PENDING` |
| SEC-SEC003-02 | Security Owner | `PENDING` |
| ENG-SEC003-01 | Engineering Owner | `PENDING` |
| ENG-SEC003-02 | Engineering Owner | `PENDING` |
| DBA-SEC003-01 | DBA | `PENDING` |
| DBA-SEC003-02 | DBA | `PENDING` |
| OPS-SEC003-01 | Operations | `PENDING` |
| OPS-SEC003-02 | Operations | `PENDING` |
| OPS-SEC003-03 | Operations + Security Owner | `PENDING` |

No reviewer or approval was supplied. The approval register remains authoritative and unchanged.

## 8. Remaining gaps and readiness

Remaining gaps include the unavailable Docker Engine; isolated PostgreSQL privilege tests; release-specific Keycloak migration privilege observation; actual AIOS `aios` role verification; BFF implementation/tests; local and cloud network/TLS/admin validation; secret facility and key custody; backup/restore and approved expiry/targets; named operational ownership; cloud provider/region; and independent Legal/Privacy plus Security, Engineering, DBA and Operations review.

**SEC-003 is not ready for SR-006.** This SR-005 result is partial: architecture and compatibility evidence are more concrete, but essential experiments and specialist evidence are blocked or not run. Do not treat successful document preparation or registry metadata as technical deployment verification.

## 9. Recommended next step and stop gate

Restore Docker Desktop/Linux Engine availability. Before any test setup, inventory containers, networks, volumes, and resources read-only; confirm a uniquely isolated project and disposable storage; use synthetic credentials only. Then obtain the required explicit environment authorization, run the narrowly scoped database/Keycloak tests, and record logs/cleanup. Do not restore backups until explicit confirmation is obtained. Continue independent review and update gates only when authorized reviewers explicitly approve.

Stop after this evidence preparation. No production implementation or deployment is authorized.
