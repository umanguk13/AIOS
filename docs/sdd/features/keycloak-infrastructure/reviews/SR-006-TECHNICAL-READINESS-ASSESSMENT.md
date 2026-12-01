# SR-006 Technical Readiness Assessment

**Assessment basis:** Repository source and SEC-003 evidence through SR-005-R1.1. No fresh Docker, host-resource, database, or infrastructure checks were run for SR-006.  
**Status vocabulary:** `VERIFIED`, `PARTIALLY_VERIFIED`, `DOCUMENTED_ONLY`, `BLOCKED`, `NOT_STARTED`.

| Area | Status | Evidence and assessment | Gap / dependency |
|---|---|---|---|
| Keycloak deployment architecture | DOCUMENTED_ONLY | Independent local instances, separate cloud instance, realm and service boundaries are in [spec.md](../spec.md), decisions, and review plans. Root [Compose](../../../../../docker-compose.yml) has no Keycloak service. | No deployment profile, live topology, identity-state persistence, or runtime test. |
| PostgreSQL database and role separation for Keycloak | DOCUMENTED_ONLY | Dedicated Keycloak database/login role is required by the specification; proposed test plan defines separate setup admin and service login. | No Keycloak database or role exists; startup/schema/upgrade privileges and denied operations have not been tested. |
| Existing AIOS PostgreSQL configuration | PARTIALLY_VERIFIED | [Compose](../../../../../docker-compose.yml) declares `postgres:16-alpine`, DB name/user defaults, password variable, host port 5432, and `postgres_data`. [API DB config](../../../../../services/api/src/database/config/database.config.ts) reads `DB_NAME`, `DB_USER`, `DB_PASSWORD`; production rejects `DB_USER=postgres`. | These are source/config facts, not live server state or proof of least privilege. Existing `aios` role grants remain unverified. |
| Restricted AIOS `aios` role verification | BLOCKED | No authorized DBA session or live grants evidence is present in SR-005 records; the role is explicitly unverified in [technical architecture verification](technical-architecture-verification-sr005.md). | Separate read-only authorized DBA verification; do not infer from config or the disposable Keycloak role. |
| Docker and host resource readiness | BLOCKED | SR-005-R1.1 recorded 859,586,560 bytes available Windows physical RAM (0.801 GiB), versus a 4.75 GiB planning precondition. Docker reported 3,868,856,320 bytes and 8 CPUs; this is not independent Windows headroom. | Capacity gate fails. No current SR-006 measurement; no experiment. Wait for headroom or use another host, then repeat read-only preflight. |
| Candidate Keycloak/PostgreSQL compatibility | PARTIALLY_VERIFIED | SR-005 records vendor support evidence for candidate Keycloak `26.8.2` with PostgreSQL 16.x and candidate `16.16`; bundled Java 21 noted. | Candidates are not approved production pins. Revalidate exact platform, provenance, image digest, extensions, advisories, upgrade/restore path with accountable reviewers. |
| Secrets and encryption key custody | DOCUMENTED_ONLY | [SR-005 secret evidence](secrets-and-key-management-evidence-sr005.md) inventories required secret/key classes and controls. No values were created. | No production secret facility, named owner, access audit, rotation/recovery procedure, or tested key custody. |
| Browser BFF/OIDC integration | DOCUMENTED_ONLY | [BFF/OIDC contract](bff-oidc-contract-validation-sr005.md) defines server-side tokens, issuer/audience checks, state/nonce/PKCE, sessions, CSRF and fail-closed tests. [Authentication service](../../../../../services/api/src/services/authentication/authentication.service.ts) currently rejects by default; development header is not production auth. | No OIDC client, callback/session implementation, protected login flow, or executed contract test. |
| Desktop authentication | DOCUMENTED_ONLY | SEC-002/003 directs desktop through its associated local Node.js BFF. | No desktop shell, IPC/transport, endpoint binding, session resumption, or logout design; browser cookie assumptions cannot be imported. |
| Network, proxy and TLS design | DOCUMENTED_ONLY | [Network evidence plan](network-security-evidence-sr005.md) and SEC-003 spec define private DB/admin/management paths, trusted proxy, fixed issuer and TLS boundaries. | No cloud provider, edge, hostname, certificates, private route, reachability tests, or TLS evidence. |
| Backup, restore and recovery | DOCUMENTED_ONLY | [SR-005 backup plan](backup-recovery-evidence-sr005.md) distinguishes database backups from realm export and defines isolated restore cases. | No backup target, encryption/key custody, retention, RPO/RTO, or restore drill. |
| Logging, monitoring and operations | DOCUMENTED_ONLY | Operations proposals and [SR-005 evidence](operations-readiness-evidence-sr005.md) identify health, redaction, alerting, patch and incident requirements. Current source logs API request metadata; privacy review flags possible sensitive query values in `originalUrl`. | No Keycloak runtime, named operators, monitoring/sinks, thresholds, support channel, runbook, retention, patch SLA, or exercise. |
| Realm and database isolation experiment | BLOCKED | SR-005-R1.1 plan provides exact disposable topology, but no resources were created and no tests executed. | Memory preflight currently fails; conditional PO approval cannot waive it. Existing Docker resources remain excluded. |

## Readiness conclusion

The project is **not ready for infrastructure implementation or production authentication**. Source code verifies only some configuration boundaries; design documents and plans do not establish runtime controls. No Keycloak test passed, no PostgreSQL privilege result exists, and no formal approval or implementation authorization is present.

## Evidence classification rules

- `VERIFIED` means the specific behavior has direct reproducible evidence; no production infrastructure item in this assessment qualifies.
- `PARTIALLY_VERIFIED` means only a bounded source/configuration or compatibility fact is verified, and the remaining runtime/approval gap is stated.
- `DOCUMENTED_ONLY` means design or test procedures exist without execution evidence.
- `BLOCKED` means an identified prerequisite prevents safe validation.
- `NOT_STARTED` is used for work with no applicable evidence or approved plan beyond the broad roadmap.

The detailed [open-risk register](SR-006-OPEN-RISKS-AND-EVIDENCE-GAPS.md) and [specialist packages](SR-006-SPECIALIST-APPROVAL-PACKAGES.md) retain the owners and next evidence required.
