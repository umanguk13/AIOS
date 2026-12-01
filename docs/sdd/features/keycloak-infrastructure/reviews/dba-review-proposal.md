# SEC-003 DBA Review Proposal

**Document ID:** AIOS-SEC-003-SR-DBA  
**Status:** Prepared for DBA review — proposal only; not approved  
**Review date:** 2026-11-25  
**Related feature:** [SEC-003 specification](../spec.md), [plan](../plan.md), [decisions](../decisions.md)  
**Explicit limitation:** The existing AIOS `aios` role remains unverified.

## Purpose and constraints

This is a proposal for DBA review, not DBA approval and not a request to create databases, roles, grants, credentials, or migrations. No DB changes are authorized by this document.

Keycloak must use a dedicated database and a dedicated login role, separate from AIOS application, Sequelize migration, test and PostgreSQL administrator identities. The Product Owner's preference for a shared PostgreSQL server applies only within one independent local installation and remains deferred pending DBA and Operations validation. No database server, identity state, credential, backup, or key is shared between local installations and cloud.

The current repository root Compose file has one PostgreSQL service using `postgres:16-alpine` for the AIOS application baseline. It does not create or verify a Keycloak database or restricted Keycloak role. Existing configuration and historical integration evidence do not establish that `aios` is least-privileged.

## Local shared-server feasibility

| Placement option | Benefits | Risks and limitations | DBA/Operations evidence needed |
|---|---|---|---|
| One PostgreSQL server per local installation; separate Keycloak and AIOS databases/roles | Consistent with the current local service and PO preference; fewer local DB services to install, patch and monitor. | Common server/host failure and resource contention. A cluster superuser or host administrator can cross database boundaries. Database separation alone does not provide process isolation. No resource/performance benefit is measured. | Verify available local resource envelope; per-database connection and storage policy; per-role CONNECT and schema/object privileges; network exposure; backup ownership; outage/restore behavior. |
| Separate PostgreSQL service for Keycloak within each installation | Better service-level lifecycle and resource isolation; independent restart/backup controls. | More containers, storage, ports, patch work and recovery complexity; still shares the local OS/host failure domain. | Measure target-device impact and verify independent database, networking, volume, backup and maintenance ownership. |

**Conditional recommendation:** retain the one-server-per-local-installation candidate only if DBA and Operations confirm the resource and lifecycle trade-off is acceptable and the privilege tests below pass. Separate PostgreSQL services remain the fallback if server-level isolation or independent lifecycle is required. Neither option is selected by this proposal.

## Database and role model

The following is a review target, not a prescribed set of SQL grants. Exact ownership and privilege design must be verified against the chosen Keycloak release's schema lifecycle.

| Principal | Proposed responsibility | Must not receive |
|---|---|---|
| DBA provisioning administrator | Creates the dedicated Keycloak database, schema/owner and service identity; configures network, TLS and backup controls under approved change management. | Routine Keycloak runtime use; shared application credentials. |
| Keycloak object/schema owner (candidate, possibly NOLOGIN) | Owns Keycloak objects if the selected Keycloak upgrade model supports a distinct owner. | Application login, AIOS data access, superuser/CREATEDB/CREATEROLE. |
| Keycloak runtime login | Keycloak service connection to only its own database and required schema/object operations. | Superuser, CREATEDB, CREATEROLE, replication, access to AIOS or another installation's database, membership in unrelated roles. |
| Keycloak backup/restore identity | Read or restore access strictly scoped to the approved backup method and Keycloak database. | Application runtime, broad cluster administration, access to unrelated backup sets or decryption keys by default. |
| AIOS runtime / Sequelize migrator / test administrator | Existing, separately reviewed application, migration and isolated-test responsibilities. | Keycloak database access unless a separately approved and evidenced operational need exists. |

### Startup and schema-upgrade privilege boundary

Keycloak manages its own schema lifecycle; Sequelize migrations must not create or alter Keycloak objects. Do not assume the runtime login can be restricted to DML only, that a separate migrator is supported, or that a non-login owner can perform startup upgrades. The exact selected Keycloak release and upgrade mode must be exercised in an isolated database and documented.

**Proposed DBA evidence:**

1. Capture the selected Keycloak version, supported PostgreSQL version, schema, owner, role attributes, role memberships and object privileges.
2. Test fresh initialization and each supported upgrade under the intended credential path.
3. Demonstrate required operations succeed while `SUPERUSER`, `CREATEDB`, `CREATEROLE`, replication privilege, membership escalation and access to other databases are denied.
4. Record any unavoidable object-ownership/DDL privilege at the narrowest database/schema boundary and describe the operational control around startup/upgrade.
5. Test `CONNECT` permission and host/network rules for Keycloak, AIOS API, migrator, test and backup identities independently. Confirm no unintended role can access the Keycloak database; review defaults such as grants to `PUBLIC` for the actual server configuration.
6. Preserve independent evidence for the existing AIOS `aios` role; the Keycloak role test does not verify AIOS privileges.

PostgreSQL documents role attributes and object/database privileges as distinct controls. Database separation and `pg_hba.conf`/network restrictions complement, but do not replace, least-privilege role grants.

## PostgreSQL version and compatibility

No Keycloak or PostgreSQL release has been approved. The current repository declares `postgres:16-alpine`. The official Keycloak database/support pages accessed 2026-11-25 list PostgreSQL 14.x–18.x for the current documentation stream, including 16.x. That rolling-page statement is not approval for any future image or version pairing.

**Proposed selection rule:** DBA and Engineering select an exact PostgreSQL release only after a Keycloak version is selected and its release-specific compatibility matrix is checked. Pin the database image/release and digest for deployable environments; verify the vendor support lifecycle, extension requirements, TLS behavior, backup/restore path and upgrade policy. Do not take a rolling `current` matrix as a substitute for version-specific compatibility evidence.

## Cloud PostgreSQL hosting comparison

DEC-SEC003-03 remains deferred. No provider, region, service plan or pricing/capability evidence is available.

| Option | Potential benefits to evaluate | Responsibilities / risks to verify | Recommendation |
|---|---|---|---|
| Self-managed PostgreSQL | Direct control over supported release, extensions, network and operational configuration. | The operator owns patching, monitoring, HA/failover if selected, backups/PITR, restore, encryption, key custody, capacity and incident response. No team capability or cost is evidenced. | Consider only with named DBA/Operations ownership and demonstrated recovery/patch capability. |
| Approved managed PostgreSQL | May provide provider-managed service operations or recovery features, depending on the exact service. | Capabilities, supported Keycloak compatibility, role/ownership limits, TLS, regions, backups, RPO/RTO, key custody, audit and contractual data location vary by provider/service. No provider is selected or evidenced. | Evaluate first if an approved candidate satisfies all compatibility, residency, security and restore criteria; this is a decision rule, not a service selection. |

Both options require a separate Keycloak database and login role, private network access, verified TLS, encrypted backup, tested restore and no AIOS application-role reuse. A managed database is not a managed identity provider.

## TLS, network, backup and recovery

- Require verified TLS for cloud Keycloak-to-PostgreSQL and for any connection crossing a host or trust boundary. Decide local same-host encryption after Security/Operations review; never disable certificate verification to make connectivity work.
- Permit database connections only from Keycloak and explicitly authorized DBA/backup control paths. Do not publish PostgreSQL publicly. Keep separate database network paths and credentials for each instance.
- Use a supported consistent PostgreSQL backup/restore method. For cloud, evaluate managed PITR or PostgreSQL base-backup/WAL archive against approved RPO/RTO; for local, compare owner-controlled encrypted backup with no-remote-backup and explicitly opt-in remote destination. No destination or retention is selected.
- A realm JSON export is supplementary configuration/portability evidence, not a complete backup: Keycloak documents that export consistency is not guaranteed while nodes are running and that exports omit persisted sessions, events, workflow state and revoked tokens.
- Encrypt backups before off-host storage, separate backup access from routine service credentials, maintain integrity evidence, and control encryption-key recovery separately. Restore the matching DB/image/config and verify intended issuer, signing/JWKS, client and admin behavior in isolation before restoring traffic.
- Test backup failure, corrupt/mismatched instance restore, key-loss and credential-rotation scenarios. Never synchronize one local install's backup into cloud or another local instance.

## Decisions, dependencies and approval

- **DEC-SEC003-02:** shared local server preference remains deferred pending this review and Operations validation.
- **DEC-SEC003-03:** self-managed/managed cloud database remains deferred pending provider-specific evidence.
- **DEC-SEC003-08:** ownership and Keycloak startup/upgrade privilege model remains open.
- **DEC-SEC003-10:** backup scope, retention and recovery targets remain open.
- **DEC-SEC003-11:** release/version compatibility and maintenance policy remains open.
- **DEC-SEC002-09 / SEC-002 requirement:** AIOS runtime, migration, test and owner roles need independent least-privilege evidence; `aios` remains unverified.

## Evidence and references

Repository sources: [SEC-003 spec](../spec.md), [plan](../plan.md), [approval register](../approval-register.md), [SEC-002 decisions](../../production-identity-authorization/decisions.md), [database architecture](../../../../database/DATABASE-ARCHITECTURE.md), [configuration guide](../../../../development/CONFIGURATION.md), and current [Docker Compose](../../../../../docker-compose.yml).

Official documentation accessed 2026-11-25; current Keycloak pages are rolling and must be rechecked for the selected release:

- [Keycloak database configuration and supported versions](https://www.keycloak.org/server/db)
- [Keycloak supported configurations](https://www.keycloak.org/server/supported-configurations)
- [Keycloak database startup/configuration](https://www.keycloak.org/server/configuration)
- [Keycloak realm import/export limitations](https://www.keycloak.org/server/importExport)
- [PostgreSQL 18 role attributes](https://www.postgresql.org/docs/18/role-attributes.html)
- [PostgreSQL 18 privileges](https://www.postgresql.org/docs/18/ddl-priv.html)
- [PostgreSQL 18 client authentication / `pg_hba.conf`](https://www.postgresql.org/docs/18/auth-pg-hba-conf.html)
- [PostgreSQL 18 backup and restore](https://www.postgresql.org/docs/18/backup.html)
- [PostgreSQL 18 continuous archiving and PITR](https://www.postgresql.org/docs/18/continuous-archiving.html)

## Required DBA response

Confirm or reject the conditional local shared-server recommendation; document the exact selected-release schema-upgrade privilege model, role and ownership boundaries, denied operations, compatibility evidence, TLS/network policy, and backup/restore evidence. Record any approval only in the [existing approval register](../approval-register.md), after explicit DBA review. This proposal changes no database state or approval status.
