# SEC-003 SR-005 — Operations Readiness Evidence

**Evidence ID:** AIOS-SEC-003-SR-005-OPS  
**Status:** Evidence requirements prepared; no operational readiness or service ownership is established.

| Area | Required evidence | Current evidence / gap |
|---|---|---|
| Service ownership | Named operator, DBA, Security escalation, support access and change authority for local/cloud systems. | No accountable operational owner or support channel recorded. |
| Health/readiness | Separate startup, liveness and readiness; readiness stays down until DB/schema initialization completes; private probe endpoint; synthetic outage testing. | No Keycloak instance or Keycloak probe configuration. Official guidance documents management health on port 9000; no project implementation. |
| Monitoring/alerting | Redacted health, DB pool/errors, login failure, admin/config changes, certificates/keys, disk, image drift, backup age/failure; named routes and response ownership. | No Keycloak telemetry, alert routes, thresholds, or on-call owner. Product direction: local telemetry off by default/owner opt-in; minimized cloud telemetry. |
| Patching/image provenance | Release support window, vulnerability/advisory monitoring, approved image digest, SBOM/provenance/extension inventory, patch decision and rollout record. | Candidate versions/digests captured in compatibility report; no image inspection, SBOM, scanner, or patch policy reviewed. |
| Upgrade/rollback | Selected supported direct upgrade path; pre-upgrade DB backup; isolated rehearsal; schema migration timing; rollback through tested compatible DB/image restore, not assumed image downgrade. | No test environment or rehearsal. |
| Backup/recovery | Per-instance encrypted backups, key custody, integrity tests, restore rehearsal, expiry schedule, operator role, RPO/RTO only when approved. | No backup facility/destination/retention/targets. |
| Incident response | Admin compromise, DB credential leak, signing-key compromise, provider outage, wrong backup, host compromise, and privacy incident response with revocation and evidence custody. | No runbook or exercise. |
| Capacity | CPU/memory, DB sizing/pool, login throughput, disk growth, support load and resource budgets for actual local and cloud targets. | No Docker host resource availability; no workload data or sizing evidence. |
| Tenant/realm operation | Tenant-per-realm cloud lifecycle, names, provisioning/termination, customer admin, cross-tenant isolation, quotas and audit. | Product Owner direction exists; Security/Engineering semantics and tests remain pending. |
| Desktop operations | Local BFF pairing, lifecycle, endpoint binding, support and recovery for selected desktop. | No desktop shell/transport selected or implemented. |

## Operational test plan

| Test ID | Check | Status |
|---|---|---|
| SR005-OPS-001 | Startup/readiness with DB slow, unavailable, credentials revoked, and recovery | `NOT_RUN` |
| SR005-OPS-002 | Alert delivery and redaction for auth/admin/DB/cert/backup failure | `NOT_RUN` |
| SR005-OPS-003 | Patch/upgrade rehearsal with backup and restore-based recovery | `NOT_RUN` |
| SR005-OPS-004 | Capacity/load and resource limits in approved target environment | `NOT_RUN` |
| SR005-OPS-005 | Incident and support authorization exercise with individual attribution and revocation | `NOT_RUN` |

No availability, SLO, RPO, RTO, patch SLA, capacity, or retention value is inferred. Operations and Security must review evidence and name accountable owners before readiness can be assessed.
