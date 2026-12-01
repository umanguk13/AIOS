# SEC-003 SR-005-R1.1 isolated experiment plan

**Decision state:** Product Owner conditionally approved this exact plan for future execution after every listed preflight gate passes. This does not authorize execution now.  
**Current result:** `BLOCKED_RESOURCE_CAPACITY`; do not execute while the readiness gate is red.

## Proposed identity and topology

```text
Windows Host
  |
  +-- Docker Desktop / Linux Engine (desktop-linux, Linux amd64)
       |
       +-- Proposed Compose project: aios-sec003-kc-validation-r1-202611
            |
            +-- PostgreSQL container: aios-sec003-kc-validation-r1-202611-postgres
            |    +-- dedicated test DB: keycloak_test
            |    +-- dedicated login role: kc_test
            |    +-- separate temporary setup administrator
            |    +-- unique volume: aios-sec003-kc-validation-r1-202611-pgdata
            |
            +-- Keycloak container: aios-sec003-kc-validation-r1-202611-keycloak
                 +-- synthetic test realm and account
                 +-- loopback only: 127.0.0.1:18080 -> container 8080
                 +-- PostgreSQL reachable as postgres:5432 only on test network
            |
            +-- unique internal-only Docker network:
                 aios-sec003-kc-validation-r1-202611-net
```

The Compose file and temporary credential material would live outside the repository at:

```text
C:\Users\umang\AppData\Local\Temp\aios-sec003-kc-validation-r1-202611\
```

The proposed credential file is `C:\Users\umang\AppData\Local\Temp\aios-sec003-kc-validation-r1-202611\test-credentials.env`; the proposed Compose file is `C:\Users\umang\AppData\Local\Temp\aios-sec003-kc-validation-r1-202611\compose.yaml`. This directory did not exist at the 10:01 read-only check. Recheck before creation. Create the credential file only after explicit authorization, with unpredictable synthetic values and restrictive Windows ACLs; never display its contents. Only sanitized evidence would be retained in the SEC-003 review folder. The Keycloak container needs no persistent volume for realm/account state because that state is PostgreSQL-backed; PostgreSQL gets the one dedicated data volume above. Do not mount or connect any existing AIOS volume/database/network.

## Exact proposed resources

| Item | Proposed value |
|---|---|
| Compose project | `aios-sec003-kc-validation-r1-202611` |
| PostgreSQL container | `aios-sec003-kc-validation-r1-202611-postgres` |
| Keycloak container | `aios-sec003-kc-validation-r1-202611-keycloak` |
| PostgreSQL image | `postgres:16.16-alpine@sha256:9d9e487c1bd6413c52ccb3c02f46c8e37fa1e1d1a32a84519eb4e68d0ad1da30` |
| Keycloak image | `quay.io/keycloak/keycloak:26.8.2@sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3` |
| Network | `aios-sec003-kc-validation-r1-202611-net`, private/internal Compose network |
| PostgreSQL volume | `aios-sec003-kc-validation-r1-202611-pgdata` |
| Keycloak persistent volume | None; PostgreSQL owns persistent test state |
| Host mapping | Keycloak HTTP only: `127.0.0.1:18080 -> 8080/tcp`; no PostgreSQL host mapping; no separate admin/management port published |
| Container limits | PostgreSQL: 1 CPU / 768 MiB; Keycloak: 2 CPUs / 1,536 MiB; 512 MiB additional Docker overhead estimate |
| Pre-start memory condition | At least 4.75 GiB Windows available physical RAM, including a 2 GiB host reserve after estimated workload |
| Disk condition | At least 5 GiB free on C: and verified Docker storage headroom |
| Duration | Approximately 30–45 minutes of active test time, plus up to 10 minutes for verified cleanup |
| Credentials | Fresh, unpredictable synthetic credentials; generated only after authorization; protected temporary file with restrictive Windows ACLs; never displayed, committed, or written to evidence |

The image digests were observed in the local image inventory on 2026-11-27 and match the candidate digests already recorded in SR-005. Do not pull an image to verify or obtain a digest. If either exact digest is absent at a future preflight, stop and seek a separate explicit authorization before any pull.

## Isolation and access controls

- Use a Compose file outside the repository and an explicit, unique project name.
- The PostgreSQL service has no published host port. Keycloak reaches PostgreSQL using service DNS on the dedicated Compose network.
- Bind Keycloak HTTP exclusively to `127.0.0.1:18080`; do not publish 9000/8443 or any management endpoint.
- The isolated network is internal-only and has no AIOS network attachment. Do not connect any service to an existing network.
- PostgreSQL bootstrap/setup administrator credentials are temporary synthetic values and are never given to Keycloak. Keycloak receives only its separate dedicated `kc_test` login.
- The Keycloak role is a non-superuser with no CREATEDB, CREATEROLE, REPLICATION, or unnecessary role membership. A separate disposable admin identity is used only for test setup and privilege inspection.
- Create the disposable database owned by the Keycloak role to observe the release's actual schema initialization needs. Record allowed and denied operations; do not assume a DML-only role or invent a migration-role split.
- Configure bounded containers and log rotation. Keep evidence sanitized; do not capture process environments, passwords, tokens, cookies, or private values.
- Preserve the mandatory architecture boundaries: independent Keycloak per local AIOS installation and a separate cloud Keycloak; cloud tenant-per-realm remains subject to review; no AIOS credential reuse or local/cloud identity synchronization; BFF tokens remain server-side; authorization remains fail-closed and high-impact autonomous actions require user approval.

## Preflight gates before any future execution

1. The recorded conditional Product Owner approval applies only to this exact plan. Any change to images, names, ports, resource limits, credential handling, tests, or cleanup requires renewed approval.
2. Docker Engine is reachable in `desktop-linux`; Linux OS/architecture, versions and resource limits are revalidated.
3. Windows available physical RAM is at least 4.75 GiB and C: has at least 5 GiB free. If not, stop and wait or use a separate host.
4. Fresh `docker ps -a`, network, volume, image and `docker system df` inventories confirm that no proposed names or ports conflict.
5. Explicitly exclude the recognized `aios-sec003-sr005-r1-20261126` project and all its resources; also exclude all existing AIOS, `pantryloop-n1`, BuildKit, CI, and other listed resources.
6. Confirm exact candidate image digests are present locally. If not, stop; no pull under this plan.
7. Verify the proposed temp directory does not exist, verify ACL approach, and identify the exact evidence and cleanup paths.
8. Reconfirm port 18080 is unused immediately before creation. If occupied, stop and request a revised plan/authorization rather than silently changing the port.

## Tests and expected evidence

| Test ID | Test | Expected evidence |
|---|---|---|
| R1.1-DB-01 | Authenticate as `kc_test`, connect to only `keycloak_test`; inspect role attributes, membership, database/schema ownership and grants. | Sanitized SQL/results; role is not superuser/CREATEDB/CREATEROLE/REPLICATION; no extra role memberships. |
| R1.1-DB-02 | Start Keycloak 26.8.2 against PostgreSQL 16.16 and record schema initialization and startup/upgrade-related operations. | Sanitized Keycloak/PostgreSQL logs and observed operation/grant evidence; actual required privileges, not presumed privileges. |
| R1.1-DB-03 | Attempt database creation, role creation, superuser-only operations, unauthorized membership and access to a separately restricted disposable database with `kc_test`. | Expected denials and sanitized error evidence. No AIOS database or credentials involved. |
| R1.1-KC-01 | Verify database connection, Keycloak startup, readiness and admin access through loopback only. | Readiness/status evidence; port-binding checks; no exposed management port. |
| R1.1-KC-02 | Create synthetic realm/account; verify realm separation from master. | Sanitized API/UI observations with no passwords, tokens or user data. |
| R1.1-KC-03 | Restart only the exact disposable Keycloak container; verify readiness, realm and account persist. | Before/after realm/account identifiers and sanitized readiness/log evidence. |
| R1.1-ISO-01 | Inspect actual DB target, credentials role, network attachments, mounts and published ports. | Container/network/volume inspect fields excluding environment values; confirm no existing AIOS resource attached. |
| R1.1-CLEAN-01 | Stop only the authorized Compose project, remove its exact verified volume and temporary credentials, then re-inventory. | Before/after resource IDs; only test containers/network/volume absent; existing resources unchanged. |

Tests concerning production OIDC/BFF, cloud tenancy, backups/restore, production TLS, secrets management and operational approvals remain outside this experiment and `NOT_RUN`.

## Cleanup and rollback commands (proposed, do not execute now)

The following are proposed only for a later explicitly authorized run. Verify the unique project, exact container IDs, network and volume labels before executing. Never use prune commands or `down -v`.

```powershell
$project = 'aios-sec003-kc-validation-r1-202611'
$envRoot = 'C:\Users\umang\AppData\Local\Temp\aios-sec003-kc-validation-r1-202611'
$compose = Join-Path $envRoot 'compose.yaml'

# Only after verifying this exact project and all member resources:
docker compose --project-name $project --file $compose down

# Inspect exact created names and confirm their project labels before any removal:
docker inspect aios-sec003-kc-validation-r1-202611-postgres
docker inspect aios-sec003-kc-validation-r1-202611-keycloak
docker network inspect aios-sec003-kc-validation-r1-202611-net
docker volume inspect aios-sec003-kc-validation-r1-202611-pgdata

# Only after confirming this volume is the authorized test volume and no longer mounted:
docker volume rm aios-sec003-kc-validation-r1-202611-pgdata

# Remove only the exact generated credential file and Compose file after verifying paths.
Remove-Item -LiteralPath (Join-Path $envRoot 'test-credentials.env')
Remove-Item -LiteralPath $compose
# Retain sanitized evidence; do not remove shared image layers.
```

If any resource identity, project label, attachment or owner is ambiguous, stop cleanup and report identifiers; do not delete. Rollback before startup is simply to make no changes. For a failed test, capture sanitized logs, stop only this exact Compose project, then verify every created resource and credential path. Existing images may be shared and are deliberately not deleted.

## Approval statement

The Product Owner selected conditional approval for future execution. This is a bounded, disposable, non-production experiment only; it is not a production pin, database approval, specialist gate approval, implementation authorization, or permission to overcome a failed capacity gate. The host currently fails the memory preflight, so no execution is authorized now. All nine specialist gates remain `PENDING`.
