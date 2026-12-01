# SEC-003 SR-005 — Evidence Closure Matrix

**Matrix ID:** AIOS-SEC-003-SR-005-GATES  
**Authority:** The [approval register](../approval-register.md) remains authoritative. This matrix records evidence only; all nine formal specialist approval gates remain `PENDING`.

| Gate | Required evidence | Evidence obtained in SR-005 | Remaining gap | Status |
|---|---|---|---|---|
| SEC-SEC003-01 | Threat/privacy review, realm/client/redirect and issuer/audience rules, signing keys, authentication/admin/recovery policy, BFF validation and privacy-minimized logs. | Current architecture and source inspected; BFF/OIDC contract and test plan prepared; candidate compatibility references captured. | No independent Legal/Privacy assessment, runtime configuration, OIDC implementation/tests, tested controls, named reviewer, or residual-risk disposition. | `PENDING` |
| SEC-SEC003-02 | Image provenance, TLS/proxy/hostname, network segmentation, secrets/key custody, backup security and incident response. | Candidate image tags/digests and vendor guidance recorded; repository secret/network boundaries inspected. | No image pull/provenance/SBOM, deployed network/TLS test, secret facility, key custody, backup, incident exercise, or reviewer approval. | `PENDING` |
| ENG-SEC003-01 | Reproducible local profile, supported versions, BFF contract, readiness/restart and local isolation tests. | Architecture evidence and neutral BFF contract prepared; candidate supported pair recorded. | No local profile, Docker engine, Keycloak instance, tested database privileges, BFF implementation, or readiness/restart tests. | `PENDING` |
| ENG-SEC003-02 | Concrete cloud platform/edge, stable hostname, TLS, private BFF route, restricted admin/backend, scale/failure evidence. | Current absence and required network evidence documented. | Provider/region/platform/edge/hostname/route not selected; no cloud infrastructure or network test; no operations evidence. | `PENDING` |
| DBA-SEC003-01 | Dedicated DB/login, object ownership, exact startup/upgrade privileges, denied cross-DB/admin operations, supported PostgreSQL. | Keycloak 26.8.2 / PostgreSQL candidate support matrix and role test plan documented. | Docker engine unavailable; no isolated DB/role, no privilege tests, no exact startup/upgrade privilege evidence; `aios` unverified. | `PENDING` |
| DBA-SEC003-02 | Cloud self-managed DB ownership, TLS/network, encrypted backup/PITR, backup roles, key custody and restore evidence. | Backup/recovery evidence plan documented; no environment modified. | No named DBA/operator, provider/region, backup target, retention/targets, key custody, or restore. | `PENDING` |
| OPS-SEC003-01 | Local/cloud ownership, health/readiness, monitoring/alerts, patching, incident/support runbooks. | Current runtime limitations and evidence requirements documented. | No owner, monitoring, alerts, patch plan, incident exercise, support channel, or Keycloak operations. | `PENDING` |
| OPS-SEC003-02 | Separate encrypted backups, retention, local recovery and cloud RPO/RTO/DR with restore drill. | Required coverage and non-destructive test plan documented; realm export limitation cited. | No backup mechanism, recovery owner, approved retention/targets, or restore evidence. | `PENDING` |
| OPS-SEC003-03 | First-release scope, support/availability/recovery targets, capacity, rollback/upgrade and release gates. | Candidate versions and current lack of runtime evidence recorded. | Cloud topology/targets/owners not selected; no capacity, failure, upgrade, restore, or support evidence. | `PENDING` |

## Gate rules

- A technical experiment is evidence, not formal approval.
- Product Owner selections and prior proposal `ACCEPT` dispositions do not close specialist gates.
- A gate changes only when its authorized reviewer explicitly records approval in the authoritative register.
- A missing, `NOT_RUN`, blocked, or documentation-only item is not evidence that a control passed.
- All approvals are `PENDING`; no implementation or production authorization is implied.
