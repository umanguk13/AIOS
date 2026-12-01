# SR-006 Privacy and Operations Readiness

## Privacy review state

SR-003 is a documentation review, not a Legal/Privacy determination. Its factual current-data inventory, proposed Keycloak data-flow scope, intended-purpose descriptions, and eight privacy scenarios were confirmed as written. The current source and prospective Keycloak processing are distinguished. The eight risks remain open and unrated.

SR-004 records seven supplemental Product Owner directions. These clarify product intent but do not establish lawful basis, consent, jurisdiction, mitigation, residual-risk acceptance, or specialist approval.

| Topic | Current direction/evidence | Outstanding work |
|---|---|---|
| Legal/privacy review | No independent Legal/Privacy reviewer or conclusion is recorded. | Determine applicable scope/jurisdiction, lawful basis, consent/notice requirements, rights handling, transfer implications and any hold requirements from actual chosen flows/locations. No legal claim may be inferred. |
| Data location and jurisdiction | Local/cloud identity remains separate; local backup owner-controlled; future cloud backup within an approved region; no cross-region access without separate approval. | Provider, region, jurisdiction, physical hosting, operator/support locations and transfer rules remain undetermined. |
| Profile and claims | Issuer-qualified subject maps to AIOS ID; email is intended only for the selected email login; display name/business profile remains AIOS-only; minimal auth state/metadata. | Validate selected Keycloak release fields, email verification/recovery, BFF claim allowlist, and negative exclusion tests. |
| Retention and deletion | Product direction separates Keycloak, AIOS, audit and backup lifecycles; promptly revoke access; owner controls local identity export/disposal. | No retention duration, backup expiry, legal hold, account closure, deletion propagation or recovery schedule is approved or implemented. |
| User notices and support contacts | Separate local/cloud notice before use; explain identity/BFF/lifecycle and provide access/export path. Local owner controls local support contact; cloud channel required before launch. | No notice, support contact, rights statement or legal review is approved. |
| Telemetry and diagnostics | Local telemetry disabled by default with owner opt-in; minimized cloud telemetry; strict content/secret/query exclusions; local export is owner-initiated with preview/redaction. | Exact event/log/metric fields, destinations, access, retention, consent and redaction behavior remain unverified. `originalUrl` query exposure remains open. |
| Support and administrative access | Local support per-session owner grant; cloud support per-case customer authorization; individual time-limited audited administration; separate content authorization. | No authorization UX, role assignments, enforcement, expiry/revocation, emergency path or auditability test exists. |
| Backup lifecycle | Owner-controlled encrypted local backup direction; cloud backups only within future approved region; expiry schedule required. | No mechanism, destination, key custody, retention, recovery target, access separation or restore drill. |

## Operations readiness

| Operational concern | Status | Required closure evidence |
|---|---|---|
| Named service owners and support | NOT_STARTED | Accountable Security, Engineering, DBA, Operations and support roles; local owner/cloud operator boundaries and support channels. |
| Provisioning and access | DOCUMENTED_ONLY | Selected topology, versioned configuration, controlled bootstrap, per-instance credentials, attributable/time-limited administration and audit evidence. |
| Readiness and monitoring | DOCUMENTED_ONLY | Private liveness/readiness/metrics, DB and capacity signals, redacted log schema, alert ownership/routing and tested failure behavior. |
| Patching and upgrades | DOCUMENTED_ONLY | Approved release/digest/provenance, advisory monitoring, patch cadence, staged upgrade and compatible restore runbook with rehearsal. |
| Backup and recovery | DOCUMENTED_ONLY | Approved backup/PITR model, encryption and key custody, retention/expiry, recovery owners, approved RPO/RTO and restore/failure drills. |
| Incident response | DOCUMENTED_ONLY | Runbooks for compromise, outage, key/credential rotation, failed upgrade, corrupt/wrong-instance restore, evidence preservation and user communication; exercise results. |
| Availability/HA | BLOCKED | DEC-SEC003-05 is single-node candidate-only; targets are deferred; there is no capacity/failure evidence. Do not claim HA or availability. |
| Host readiness for the proposed experiment | BLOCKED | R1.1 last measured Windows available RAM was 0.801 GiB versus 4.75 GiB planned pre-start headroom. This is historical and not a fresh reading; no run is authorized while preflight fails. |

## Privacy risk dispositions

Product Owner selection `accept_as_product_direction` applies to PRIV-SEC003-01 through -08. All eight remain `OPEN`; this is not residual-risk acceptance or evidence that controls are implemented. The [risk register](privacy-risk-register.md) retains the specific closure evidence and independent reviewer roles.

## Separation from specialist approval

Independent Legal/Privacy work is required input to `SEC-SEC003-01`, not a tenth formal gate. The nine formal Security, Engineering, DBA and Operations gates remain `PENDING`. No Product Owner direction substitutes for a gate, and no technical experiment is a formal approval.
