# SEC-003 SR-005 — Isolated Keycloak Experiment

**Experiment ID:** AIOS-SEC-003-SR-005-KC  
**Result:** `BLOCKED`  
**Purpose:** Record the proposed disposable experiment and its truthful execution status; this is not deployment authorization.

## Preconditions and environment

- Candidate only: Keycloak `26.8.2` with a tested supported PostgreSQL release. Candidate image reference/digest evidence is in [compatibility evidence](keycloak-postgresql-compatibility-sr005.md).
- Docker CLI `29.8.1` is installed, but `docker info` fails because `npipe:////./pipe/dockerDesktopLinuxEngine` is absent. Existing containers/volumes and resource availability could not be inspected.
- No synthetic Keycloak environment was created; no image was pulled; no secret/account was created; no existing Compose or database was changed.
- The experiment must use a new isolated Compose project, private network, dedicated disposable named volume, no published PostgreSQL port, and synthetic accounts/credentials only. Do not connect it to AIOS or use an existing volume.
- Cleanup confirmation: not applicable; no test resources were created.

## Test records

| Test ID | Requirement / gate | Procedure and expected result | Actual result | Evidence | Status |
|---|---|---|---|---|---|
| SR005-KC-001 | FR-005/006/007; ENG-SEC003-01 | After isolated DB privilege checks pass, start the pinned candidate image against only the dedicated test DB. Verify explicit DB failure on bad credentials; then successful DB connection and readiness only after initialization. | Not attempted because Docker Engine and safe-resource inventory are unavailable. | `docker info` failure; [architecture evidence](technical-architecture-verification-sr005.md). | `BLOCKED` |
| SR005-KC-002 | FR-001/004/009; SEC-SEC003-01, ENG-SEC003-01 | In the disposable instance, create one synthetic realm and test accounts; check issuer, realm isolation, and no account sync/linking. | Not run; Keycloak not started. | No logs or account data. | `BLOCKED` |
| SR005-KC-003 | FR-007; OPS-SEC003-01 | Observe private startup/live/ready endpoints, including startup delay, unavailable DB, process restart, and readiness recovery. | Not run; no service exists. | No health output. | `BLOCKED` |
| SR005-KC-004 | FR-015/030; SEC-SEC003-02, ENG-SEC003-02 | Verify admin and management endpoints are not published; only explicitly approved local test endpoints are reachable. Confirm stop/restart preserves test realm state. | Not run; no network/container exists. | No endpoint or restart evidence. | `BLOCKED` |

## Planned verification sequence

1. Confirm Docker Engine is available and inspect current contexts, containers, networks, volumes, and resource headroom without changing them.
2. Use a new isolated project identifier and never reuse AIOS Compose service, network, container, or volume names. Keep PostgreSQL private; only Keycloak-to-DB communication is allowed.
3. Use the candidate Keycloak and PostgreSQL image references pinned by digest, synthetic non-production credentials delivered outside command arguments/logs, and no `master` or production accounts reused.
4. Verify startup, schema creation, readiness, synthetic realm creation, restart persistence, and isolated shutdown.
5. Capture redacted command output, image/platform/digest, test project IDs, and exact cleanup confirmation. Do not export secrets or test account credentials into reports.
6. Clean up only the exact disposable resources after listing them and checking ownership. Do not delete any existing AIOS volume/database.

No OIDC client or BFF integration is part of this experiment. Cloud deployment, production admin policy, and approval remain out of scope.
