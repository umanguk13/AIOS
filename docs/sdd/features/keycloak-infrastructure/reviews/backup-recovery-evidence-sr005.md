# SEC-003 SR-005 — Backup and Recovery Evidence

**Evidence ID:** AIOS-SEC-003-SR-005-BACKUP  
**Status:** Requirements and recovery plan prepared; no backup or restore was performed.

## Recovery evidence plan

| Area | Evidence required | Current state |
|---|---|---|
| Keycloak DB backup | DBA-approved consistent PostgreSQL backup/PITR procedure for the selected version; dedicated backup identity; per-instance labels; encryption and integrity checks; redacted logs. | No Keycloak DB, backup destination, or backup identity exists in the repository. |
| Encryption/key custody | Backup encryption at rest and in transit; key stored/accessed separately; named recovery roles; rotation and compromise procedure; demonstrate key recovery without logging values. | Facility and key custody not selected. |
| Restore isolation | Restore only into a new disposable database/volume and isolated Keycloak instance. Verify source instance ID, matching image/config/secret references, issuer, realm, JWKS and admin access. Wrong-instance/corrupt backups must be rejected. | No restore target exists. No destructive operation performed. |
| Realm export distinction | Realm JSON export is supplementary portability/configuration evidence, not a complete recovery backup. Keycloak documentation states export consistency is not guaranteed unless nodes are stopped and exports omit persisted sessions, events, workflow state, and revoked tokens. | Not executed; documented using [official Keycloak import/export guidance](https://www.keycloak.org/server/importExport). |
| Identity/application lifecycle | Separate Keycloak account/session disposition from AIOS user profile/content, audit, and backups. Preserve owner-controlled local identity export on uninstall per Product Owner direction. No automatic local-to-cloud identity transfer. | Policy directions exist; no lifecycle implementation or tests. |
| Cloud recovery ownership | Self-managed PostgreSQL is a Product Owner selection; assign DBA/Operations ownership, approved cloud region, access locations, backup expiry, and recovery targets. | Provider, region, owner names, retention, RPO/RTO, and DR model are unresolved. |
| Local uninstall/disposal | Document owner-controlled export/disposal and ensure deleting a Keycloak test instance cannot delete AIOS DB/data. | No install/uninstall workflow exists. |

## Non-destructive test plan

| Test ID | Procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| SR005-BACKUP-001 | Inventory selected test DB/image/config; produce an encrypted backup using synthetic data and separate test-only key; verify integrity. | Backup belongs to one test instance and secret material is not logged. | Not run; no DB or backup facility. | `NOT_RUN` |
| SR005-BACKUP-002 | Restore the test DB into a newly named isolated DB/volume after explicitly authorizing that restore; start matching candidate image/config and inspect realm/issuer/JWKS/admin smoke tests. | Restore works only for intended instance, with no cross-instance identity or production connection. | Not run; no environment/backup. | `NOT_RUN` |
| SR005-BACKUP-003 | In a disposable copy only, exercise corrupted/wrong-instance backup rejection and confirm traffic remains blocked. | Integrity/instance mismatch detected; no service returns to use. | Not run; no environment/backup. | `NOT_RUN` |
| SR005-BACKUP-004 | Compare database backup and realm export coverage; verify data omitted from exports is not claimed recovered. | DB backup is primary recovery evidence; export is supplemental only. | Documentation check only; no export/backup was generated. | `NOT_RUN` |

No restore against an existing environment is authorized. Any disposable restore experiment requires explicit confirmation immediately before execution, and a verified isolated target. Do not invent retention, RPO, RTO, availability, or legal-hold values.
