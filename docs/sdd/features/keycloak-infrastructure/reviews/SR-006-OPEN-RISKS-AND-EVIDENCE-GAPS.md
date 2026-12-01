# SR-006 Open Risks and Evidence Gaps

**Status:** Risks below remain open unless an authoritative reviewer records closure. Product Owner direction is not risk mitigation or residual-risk acceptance.

## Privacy risks carried forward

| ID | Open risk | Evidence gap / closure owner(s) |
|---|---|---|
| PRIV-SEC003-01 | Profile fields, claims or auth metadata exceed necessary scope. | Release-specific field inventory, approved claim allowlist, negative tests — Security, Engineering, Legal/Privacy. |
| PRIV-SEC003-02 | Issuer/subject/session confusion links independent instances or wrong accounts. | Exact issuer/audience configuration, issuer-qualified subject mapping and wrong-issuer/cross-instance tests — Security, Engineering. |
| PRIV-SEC003-03 | Authentication/admin/diagnostic events over-collect or retain without approved purpose. | Event/recipient/access inventory, minimization/redaction, approved retention and sink tests — Security, Operations, Legal/Privacy. |
| PRIV-SEC003-04 | Backup/key exposure or wrong-instance restore discloses identity state. | Per-instance encryption/key custody, access controls, integrity and isolated restore drill — DBA, Operations, Security. |
| PRIV-SEC003-05 | Weak bootstrap/recovery/ownership-transfer proofing leaves takeover or lockout risk. | Proofing/revocation/audit contract and exercised recovery/transfer tests — Security, Engineering, Operations. |
| PRIV-SEC003-06 | Cloud location, support, telemetry or diagnostics transfers data to an unreviewed place/recipient. | Provider/region/operator-location and recipient inventory, transfer review, telemetry configuration tests — Legal/Privacy, Security, Operations. |
| PRIV-SEC003-07 | Identity, audit or backup copies persist unexpectedly, or expected local state is deleted. | Separate lifecycle schedules, backup expiry, uninstall/termination behavior and end-to-end deletion tests — Legal/Privacy, Security, DBA, Operations, Engineering. |
| PRIV-SEC003-08 | API request logging may capture sensitive query values via `originalUrl`. | Route/query and sink review, redaction design, synthetic log-output proof — Engineering, Security, Operations, Legal/Privacy. |

## Technical and operational risks

| ID | Risk / blocker | Current evidence | Required next evidence / owner |
|---|---|---|---|
| SR006-R01 | Host lacks safe available-memory headroom for the proposed experiment. | SR-005-R1.1 recorded 859,586,560 bytes (0.801 GiB) Windows available RAM, below the 4.75 GiB planning precondition. | Re-measure only during a future authorized read-only preflight; wait for capacity or use a separate host. Do not lower reserve to pass. |
| SR006-R02 | Docker readiness/inventory is time-sensitive and previously intermittent. | R1.1 history records intermittent Engine availability and a latest successful inventory; no SR-006 Docker call was made. | Revalidate context, Linux engine, resource limits, all resources and names immediately before any separately authorized experiment. |
| SR006-R03 | Existing resources could be damaged by name-based reuse/cleanup. | R1.1 identifies a user-recognized stopped SR-005-R1-like project, active `pantryloop-n1`, plus other existing Docker resources; all explicitly excluded. | Never reuse or modify; repeat exact inventory and ownership verification before any future test. Stop if uncertain. |
| SR006-R04 | Actual AIOS `aios` role might not meet least privilege. | Source config uses environment-selected `DB_USER`; Compose defaults to `aios`; no live grants verification exists. | Authorized read-only DBA inspection; do not infer from role name, config, or test role. |
| SR006-R05 | Keycloak schema initialization/upgrade may need privileges not yet approved. | No Keycloak instance or PostgreSQL privilege test exists. Candidate docs warn not to presume DML-only access or separate migrator. | Test fresh init and supported upgrade with selected exact release in authorized disposable DB; capture role attrs, ownership, allows/denials; DBA review. |
| SR006-R06 | Candidate versions/digests may be mistaken for approved production pins. | SR-005 records Keycloak 26.8.2, PostgreSQL 16.16, Java 21 and candidate digests; no pull/provenance approval occurred. | Revalidate support, target platform digest, provenance/SBOM/extensions/advisories/upgrade path; authorized owners select pins. |
| SR006-R07 | BFF/OIDC and desktop auth are not implemented. | Production auth rejects; development UUID header is not production OIDC. No desktop app exists. | Approve BFF/session/claims and desktop transport contracts; implement only under separate authorization and run negative/failure tests. |
| SR006-R08 | Secrets, signing keys and TLS/backup keys lack an operational custody design. | No Keycloak secret, account or key has been generated; repository guidance is generic. | Select per-environment facility, owner, access audit, rotation/recovery and test evidence; Security/Operations approval. |
| SR006-R09 | No backup/restore evidence or approved retention/recovery targets. | Plans only; no backup or restore run performed. | Product Owner/DBA/Operations decision, destination/key model, approved retention/RPO/RTO and isolated restore drill. |
| SR006-R10 | Cloud topology, data location, support, availability and HA remain unresolved. | DEC-SEC003-04/05 candidate-only; no provider, region or platform selected. | Concrete proposal and Legal/Privacy/Security/Engineering/Operations evidence; no availability/HA claim before proof. |
| SR006-R11 | Operational monitoring, support and incident response are untested. | No Keycloak service, named operators, alerts, runbooks or exercises. | Assign accountable roles, define redacted monitoring/support controls, patch/runbook process, and exercise before approval. |
| SR006-R12 | Conditional Product Owner approval for the test could be overread as permission to execute now. | Exact R1.1 plan has future-only conditional approval; same report records memory gate fails and execution is not authorized now. | Reconfirm all preconditions and approval scope before future execution; plan changes require renewed approval. |

## Evidence gaps by readiness state

- **BLOCKED:** resource capacity; actual restricted `aios` role inspection; isolated Keycloak/PostgreSQL experiment.
- **DOCUMENTED_ONLY:** topology, versions, privilege model, secret custody, OIDC/BFF contract, network/TLS, backup/recovery, monitoring/support.
- **NOT_RUN:** all SR-005-R1.1 database, Keycloak startup/realm/restart, isolation, cleanup and out-of-scope BFF/backup/cloud tests.
- **NOT_STARTED:** production deployment, production OIDC, browser session implementation, desktop authentication, secret manager, backup automation, monitoring implementation, cloud deployment.

## Governance evidence gap

All nine formal specialist approval IDs remain `PENDING`. The SR-002 reviewer role/designation was self-attested; separate designation evidence was not supplied. No implementation authorization exists. Independent Legal/Privacy assessment is outstanding and informs the Security review; it is not an additional formal approval ID.

## Stop conditions

Stop if resource thresholds fail, Docker is unavailable, an existing resource/name/port conflicts, ownership is ambiguous, image digests are absent, or the requested plan differs from the conditionally approved plan. Do not pull images, create resources, or clean uncertain resources without the required explicit authorization. Never infer PASS from a plan, vendor support matrix, source declaration, or successful documentation validation.
