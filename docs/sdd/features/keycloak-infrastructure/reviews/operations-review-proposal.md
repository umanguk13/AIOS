# SEC-003 Operations Review Proposal

**Document ID:** AIOS-SEC-003-SR-OPERATIONS  
**Status:** Prepared for Operations review — proposal only; not approved  
**Review date:** 2026-11-25  
**Related feature:** [SEC-003 specification](../spec.md), [plan](../plan.md), [approval register](../approval-register.md)  
**Availability:** No first-release HA, SLO, RPO or RTO is approved or assumed.

## Purpose and operating boundaries

This is an Operations proposal for review, not an Operations approval, service commitment or implementation authorization. Local and cloud responsibilities must remain separate. No Keycloak instance, cloud service, secret facility, backup target, monitoring integration or runbook is created here.

Keep the accepted architecture: self-hosted Keycloak; a separate instance for each local installation and for cloud; no automatic identity sync; browser and desktop authentication through the associated Node.js BFF; separate Keycloak database/credentials; current stack unchanged. The Product Owner's single-node first-release direction is a preference pending targets, not a support commitment. DEC-SEC003-02's local shared-PostgreSQL direction is also a preference pending DBA/Operations validation.

## Local installation responsibilities

| Concern | Proposed owner/responsibility | Status and decision required |
|---|---|---|
| Instance and data ownership | A clearly identified local installation owner controls bootstrap, local administrators, identity data, local DB/volume and backup choice. The installer/operator performs setup only under the owner's authority. | Ownership, transfer and recovery UX remain open under DEC-SEC003-07 and SEC-002 PO-SEC002-02. |
| Provisioning | Reproducible per-install configuration creates isolated service/network/volume and references a separate Keycloak DB and role. | Future Engineering implementation only after approvals. |
| Health/restart | Local health checks are private and distinguish process liveness from readiness; restart preserves identity state and fails closed if DB/config/secrets are unavailable. | Probe behavior and support diagnostics require validation on target OS/container mode. |
| Updates | Provide a pinned image update path, clear owner consent, backup and rollback/recovery guidance; do not silently update a running local identity service. | Patch cadence, supported local OS/device floor and maintenance UX require approval. |
| Backup/recovery | Default proposal: keep local identity backup under local owner control; remote/cloud backup only by explicit opt-in after encryption, custody, residency and deletion rules are approved. | Destination, retention, recovery key and support responsibility are unresolved. |
| Telemetry/support | Local-first, privacy-minimized diagnostics; no remote telemetry or support export by default without a Product Owner privacy decision and user consent. | DEC-SEC003-12 and current PO decisions remain open. |
| Uninstall/transfer | Explain separately what happens to Keycloak identity data, backups, secrets and AIOS application data; require explicit owner action for retain/export/delete and transfer. | No implicit AIOS application-data deletion or local-to-cloud identity transfer. Product Owner options required. |

Local support expectation must state what happens if the host, disk, owner credential or local database is lost. No centralized recovery service is implied.

## Cloud provisioning ownership

Cloud operations should have named accountable roles for infrastructure, Keycloak service, PostgreSQL, TLS/edge, secrets, monitoring, backup, incident response and release approval. A role is not a person; no approver/operator names are supplied. The Product Owner must select the cloud support and account-recovery model before production.

Proposed cloud trust boundaries:

- Only reviewed HTTPS OIDC/login paths are public through the edge.
- Keycloak backend, management interface and PostgreSQL remain on private networks.
- Administrative access uses an approved private management route with attributable accounts and MFA; the public frontend hostname must not be assumed to block admin API routes.
- BFF-to-Keycloak backchannel, database traffic and backup paths are explicit and monitored.
- A separate cloud Keycloak, database, role, keys, secrets and backup domain is maintained; no local identity backups or credentials are copied to cloud.

Cloud provider, region, container platform, managed/self-managed PostgreSQL, edge product and admin gateway remain unselected under DEC-SEC003-03/04.

## Health monitoring, alerting and privacy

Candidate private health/operations signals:

- Startup, liveness and readiness, including DB connection and Keycloak initialization state.
- PostgreSQL connection failures, pool pressure, storage capacity and backup-age/failure.
- Authentication failures/brute-force signals, administrative/configuration changes, suspicious redirect/client/issuer drift.
- TLS certificate validity/expiry, signing-key rotation checkpoints, image digest/version drift and supported-release advisories.
- Restore-drill completion, failed restore, incident runbook ownership and alert delivery.

Health and metrics endpoints must remain private and must not expose credentials, token values, user records or sensitive topology. Logs should use redacted operational context and avoid passwords, OIDC tokens, recovery material and authentication payloads. Alert thresholds, retention, destinations, on-call windows and local diagnostic upload behavior require Security/Operations/Product Owner approval; no numeric values are invented.

Keycloak documentation distinguishes `/health/started`, `/health/live` and `/health/ready`; use readiness to route traffic only after initialization and DB readiness. A readiness failure should remove the instance from service; do not blindly restart solely because readiness is down. Liveness and startup policy must be separately reviewed.

## Image provenance, patches and upgrades

- Maintain an inventory of exact Keycloak version, immutable image digest, build options, extension/provider artifacts, PostgreSQL version and configuration profile.
- Monitor upstream Keycloak and base-image security advisories; assign triage and patch ownership before launch.
- Rebuild/redeploy from reviewed inputs; do not pull mutable `latest` in operational deployment. Review image provenance/SBOM and scan findings under the approved supply-chain process.
- No patch SLA or calendar cadence is selected. Security/Operations must define severity-based response windows and exception expiry using support capability and risk evidence.
- Test upgrades in isolated staging with matching database/configuration. Take and verify pre-upgrade backup, validate supported migration path, readiness, OIDC/BFF behavior, issuer/JWKS, admin access and rollback/recovery. Image-only downgrade is not assumed safe.
- Treat manual Keycloak Admin Console changes as configuration drift; alert/review and reconcile against the approved configuration model. Keep emergency changes attributable and followed by documented review.

## Backup, restore and recovery ownership

| Deployment | Backup responsibility proposal | Restore responsibility proposal | Open policy |
|---|---|---|---|
| Local | Installation owner chooses an approved local destination; key protection and backup ability are clearly explained. A cloud copy is opt-in only after approval. | Owner-led recovery with a guided, isolated restore path; support boundaries and recovery-material loss behavior must be explicit. | Destination, retention, frequency, deletion, user consent and local support duties. |
| Cloud | Operations owns encrypted DB backup/PITR configuration, separated credentials/key custody, alerting and evidence. DBA defines technical recovery; Security approves access/encryption risk. | Operations and DBA restore a matching DB/config/image into isolation; Security/Engineering validate issuer/JWKS/BFF and release traffic only after checks. | RPO/RTO, retention, immutability, region scope, restore cadence, account recovery and support ownership. |

PostgreSQL backup methods have distinct trade-offs; the selected method must be proven by restore, not by a successful backup job alone. A Keycloak realm export is not a complete backup and should not be used as evidence of full recovery. Each backup set must be instance-labelled, integrity-checked and protected against cross-instance restore.

Restore exercises should include a normal restore, corrupt/incomplete backup, wrong-instance backup, encryption-key unavailable, and post-upgrade recovery. Cadence, acceptable data loss and service restoration objectives remain unapproved. No availability percentage or recovery time is claimed.

## Incident response and maintenance

Runbooks should cover: suspected admin compromise; DB credential/host compromise; signing-key compromise; malicious redirect/configuration change; secret leakage; provider/DB outage; backup disclosure/tampering; unpatched release; certificate expiry; local host loss; failed upgrade and wrong-instance restore.

At minimum: contain the affected instance; preserve relevant redacted evidence; determine affected local/cloud boundary; rotate only impacted instance credentials; assess forced logout/session invalidation and signing-key rollover; restore into quarantine; verify issuer/JWKS/client/admin state; communicate impact; document recovery decision and residual risk. Never use another local or cloud instance as an identity fallback.

Ownership for incident severity, user communication, support hours, recovery authority and evidence retention must be explicitly assigned. Do not infer cloud customer support or local telemetry consent.

## First-release scope and future HA readiness

**Proposal:** Treat the first cloud release as a single-node support candidate with no HA claim, aligned with the Product Owner's preference, only if the Product Owner explicitly accepts the failure mode and Operations defines availability/support hours, backup policy, RPO/RTO and recovery ownership. These target values are absent and cannot be recommended numerically from current evidence.

| Scope | Operational meaning | Evidence required |
|---|---|---|
| Single-node first release | Keycloak node loss, host/zone issue or maintenance can interrupt login. DB, proxy and network can still be separate failure points. Restore/replacement is the recovery approach; no automatic failover or availability guarantee. | Approved outage/support scope; named owner; tested restore; measured resource envelope; alerting and patch plan; explicit user-facing limitations. |
| Explicit HA topology | Multiple Keycloak nodes plus supported cache/network topology, database availability/failover, load balancer, health routing, certificate/secret delivery, capacity, backups and tested regional/failure behavior. | Target architecture; chosen platform/database; failure injection; capacity and recovery evidence; operational staffing/on-call; approved RPO/RTO/availability targets and cost. |

Replicas alone do not establish end-to-end HA. No topology or availability target is approved here. Future HA design must preserve independent local/cloud identity state and must not create cross-instance failover.

## Required Operations decisions and approvals

Relevant unresolved decisions: DEC-SEC003-02, -03, -04, -05, -07, -09, -10, -11 and -12. Existing Operations approval IDs `OPS-SEC003-01`, `OPS-SEC003-02` and `OPS-SEC003-03` remain `PENDING`.

## Evidence and references

Repository sources: [SEC-003 spec](../spec.md), [plan](../plan.md), [decisions](../decisions.md), [approval register](../approval-register.md), [Product Owner review](../product-owner-review.md), [SEC-003 threat model](../threat-model.md), [SEC-002 decisions](../../production-identity-authorization/decisions.md), [current root Compose](../../../../../docker-compose.yml), [database architecture](../../../../database/DATABASE-ARCHITECTURE.md).

Official references accessed 2026-11-25; rolling/current Keycloak guidance must be checked against the selected release:

- [Keycloak production configuration](https://www.keycloak.org/server/configuration-production)
- [Keycloak health checks](https://www.keycloak.org/observability/health)
- [Keycloak management interface](https://www.keycloak.org/server/management-interface)
- [Keycloak reverse proxy](https://www.keycloak.org/server/reverseproxy)
- [Keycloak container guidance](https://www.keycloak.org/server/containers)
- [Keycloak import/export limitations](https://www.keycloak.org/server/importExport)
- [Keycloak supported configurations](https://www.keycloak.org/server/supported-configurations)
- [PostgreSQL 18 backup and restore](https://www.postgresql.org/docs/18/backup.html)
- [Docker Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/)

## Required Operations response

Confirm or revise local/cloud ownership, observability, maintenance, backup, incident and support proposals. Provide evidence for recovery objectives and first-release service scope; do not state HA or production readiness absent that evidence. Record approval only in the existing [approval register](../approval-register.md) after explicit Operations review. This proposal changes no status.
