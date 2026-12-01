# SEC-003 SR-005 — Database Privilege Validation

**Evidence ID:** AIOS-SEC-003-SR-005-DB  
**Result:** `BLOCKED`  
**Scope:** Disposable PostgreSQL privilege test preparation; no PostgreSQL instance, role, database, or volume was created or modified.

## Environment and preconditions

- Host: Windows; Docker CLI `29.8.1`; context `desktop-linux`.
- `docker info` failed because the Docker Desktop Linux Engine named pipe is missing. `psql` and `pg_isready` were not found.
- Existing Compose declares service `postgres`, named volume `postgres_data`, host port 5432, and configurable AIOS `DB_NAME`/`DB_USER` (defaults `aios`/`aios`). The runtime container and volumes could not be inventoried.
- No production credentials were read or used. The existing `.env` was not inspected.
- Since Docker Engine is unavailable, separation from current AIOS resources and resource headroom cannot be confirmed. All environment-creation prerequisites therefore fail closed. No test cluster was started.
- Cleanup confirmation: not applicable; this task created no test containers, databases, roles, networks, or volumes.

## Privilege model to validate (not an approved grant set)

The selected Keycloak release must be observed for both fresh initialization and upgrade. Keycloak's own schema lifecycle may require DDL. The test must not assume a DML-only runtime grant is sufficient or that a separate migrator is supported.

In a disposable cluster, record and review:

- Dedicated `keycloak` login and dedicated `keycloak` database/schema; no reuse of `aios`, migration, test, or administrator credentials.
- `SUPERUSER`, `CREATEDB`, and `CREATEROLE` are false; no unintended role membership, inheritance, or `SET ROLE` path exists.
- Database owner/schema owner and object grants are explicit. The service login can perform the exact operations required by Keycloak startup/upgrades only in the Keycloak DB/schema.
- Cross-database `CONNECT` is denied in the controlled test cluster; no other DB or schema objects are readable/writable.
- Backup/restore identities are separate and only exercised in their specifically authorized scope.
- Capture before/after grants and explain any unavoidable migration privilege. Do not change or use the existing AIOS `aios` role as a substitute.

## Planned test records

| Test ID | Requirement / gate | Environment and procedure | Expected result | Actual result | Evidence | Status |
|---|---|---|---|---|---|---|
| SR005-DB-001 | FR-017/018; DBA-SEC003-01 | After Docker is available, first inspect context, `docker info`, `docker ps -a`, and `docker volume ls`; stop if a name/volume collision exists. Create a new standalone project using a unique explicit project name, isolated bridge network, unique named volume, no published DB port, and synthetic throwaway secrets. | Test DB is separate from all existing Compose projects/volumes; no production credentials; resource use acceptable. | Not attempted: Docker API unavailable; inventory could not be completed. | Host check output and this record. | `BLOCKED` |
| SR005-DB-002 | FR-017/018; DBA-SEC003-01 | Inspect test role attributes/memberships; connect as Keycloak login; perform documented fresh startup and supported upgrade using only the isolated test DB. | Required Keycloak schema operations succeed; role is not superuser/role creator/database creator; no unrelated role inheritance. | Not run; test DB and selected Keycloak release were not deployed. | No database logs. | `BLOCKED` |
| SR005-DB-003 | FR-017/018; DBA-SEC003-01 | Attempt prohibited role creation, database creation, superuser-only operation, cross-database connection, and access to an unrelated schema using synthetic fixtures. | Each prohibited operation is denied; the Keycloak DB remains usable for its supported schema lifecycle. | Not run; no isolated DB. | No database logs. | `BLOCKED` |
| SR005-DB-004 | FR-017; DBA-SEC003-01/02 | Separately inspect the existing `aios` role only under an authorized, read-only DBA session; do not mutate it. | Report actual role status separately; no inference from test Keycloak role. | Not run; no DBA session or live DB inventory available. | None. | `NOT_RUN` |

## Setup / cleanup command guardrails

Commands are intentionally **not executed**. When prerequisites are restored, use a separately created test-only Compose file and unique project/volume/network names. Never run commands against the root `docker-compose.yml`; never use `down -v`, `volume prune`, or remove any pre-existing resource. Before cleanup, enumerate exact test container, network, and volume identifiers and confirm they belong only to the disposable test project. The existing `aios-postgres`, `postgres_data`, and `aios` account must remain untouched.

No positive or negative privilege result is claimed. DBA review of actual grants and release-specific migration behavior remains required.
