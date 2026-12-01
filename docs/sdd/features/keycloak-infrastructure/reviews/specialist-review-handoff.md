# SEC-003 SR-004 — Specialist Review Handoff

**Handoff ID:** AIOS-SEC-003-SR-004-HANDOFF  
**Status:** Packages prepared; no named reviewer response or approval recorded  
**Purpose:** Present SR-004 Product Owner directions and the evidence required for independent Legal/Privacy, Security, Engineering, DBA, and Operations review.

## Review boundary and current status

The [Product Owner decision record](product-owner-privacy-decisions-sr004.md) is the source for SR-004 selections. They are product directions only. They are not Legal/Privacy conclusions, specialist recommendations, approvals, or implementation authorization.

The architecture remains: self-hosted Keycloak; one independent Keycloak instance per local installation; a separate cloud instance; no automatic local/cloud identity linking or synchronization; browser authentication through the Node.js BFF; desktop authentication through its associated local BFF; and a separate Keycloak database and credentials. Existing SEC-002/SEC-003 decisions and all SR-001/SR-002/SR-003 records remain preserved.

The individual identities and response dates of the independent reviewers were not supplied. This document prepares handoffs; it does not claim that they have been sent or accepted.

## Product Owner directions for reviewers

| Area | Recorded SR-004 direction | Independent review still required |
|---|---|---|
| Identity profile | Issuer-qualified subject maps to AIOS ID; email login (email stored only because the selected login flow requires it); verified-state only with email; no display-name/business-profile duplication; minimal enabled/disabled state and authentication metadata. | Release compatibility, field/claim allowlist, email verification/recovery behavior, minimization, and BFF mapping. |
| Residency | Local identity stays within the local installation and owner-controlled encrypted local backup; cloud identity stays separate; cloud backup within a future approved region; no cross-region access absent separate approval. | Provider/region/jurisdiction, storage and support-access locations, transfer and backup evidence. |
| Lifecycle | Disable/revoke promptly; separate Keycloak, AIOS, audit, and backup disposition; local uninstall preserves/export identity state with owner-controlled later disposal; no duration selected. | Applicable obligations/holds, retention schedule, implementation behavior, DBA/Operations backup expiry and recovery. |
| Telemetry | Local telemetry off by default with owner opt-in; minimized cloud telemetry; exclude user content, secrets, and sensitive query values; local diagnostic export owner-initiated with preview/redaction. | Exact fields, sink access, retention, consent/notice assessment, redaction and negative tests. |
| Transparency | Separate local/cloud notices before use; explain identity/BFF and lifecycle boundaries; provide access/export request path; name support channels before launch. | Independent notice/legal review and actual data/location/support facts. |
| Privileged access | Local per-session owner grant; per-case cloud customer authorization; individually attributable, time-limited, audited administration; separate authorization for content access. | Security architecture, authorization UX, enforcement, audit integrity, emergency handling and support runbooks. |
| Privacy risks | `accept_as_product_direction` selected for all eight SR-003 risks. | All eight risks remain open; validate evidence and record any independent residual-risk decision separately. |

## Independent Legal/Privacy reviewer

**Formal SEC-003 gate:** No separate Legal/Privacy gate ID is added by SR-004. The independent privacy review is a required closure input to `SEC-SEC003-01`; the [approval register](../approval-register.md) remains authoritative.  
**Reviewer identity/status:** No reviewer name was supplied; assessment pending.

**Package:** [Privacy review](privacy-review.md), [data inventory](privacy-data-inventory.md), [Product Owner directions](product-owner-privacy-decisions-sr004.md), [risk register](privacy-risk-register.md), and [follow-up register](product-owner-follow-up-sr004.md).

**Requested independent assessment:**

- Identify applicable privacy/legal assessment scope, jurisdictions, legal basis, consent/notice obligations, user rights/request channels, and any documented legal-hold instructions. Do not infer these from Product Owner selections.
- Review email as the selected login identifier, the minimum profile/claim scope, the identity/BFF data flow, and distinction between identity data and AIOS application content.
- Review local/cloud location, support/admin access origins, backup geography, recipients, and any transfer implications once evidence is available.
- Review the local/cloud transparency requirements and the deletion/retention separation. No retention period or compliance claim is supplied by SR-004.
- Record scope, evidence, unanswered questions, recommendation, residual issues, reviewer identity/date only when actually supplied, and an explicit conclusion. Do not treat this handoff as approval.

## Security Owner

**Formal gates:** `SEC-SEC003-01`, `SEC-SEC003-02`  
**Reviewer identity/status:** No reviewer name supplied; both gates remain `PENDING`.

**Package:** [Threat model](../threat-model.md), [risk register](privacy-risk-register.md), [evidence matrix](evidence-closure-matrix.md), [technical plan](technical-evidence-plan.md), [privacy review](privacy-review.md), and [Product Owner directions](product-owner-privacy-decisions-sr004.md).

**Requested review:** Validate realm/client/redirect and issuer/audience boundaries, signing-key lifecycle, MFA/admin/recovery policy, BFF claims/session behavior, local/cloud separation, secrets/key custody, TLS/proxy/network boundaries, backup protection, event/diagnostic minimization, and threat scenarios. Require negative/fault test evidence and record residual risks separately. Product Owner directions do not count as control evidence or risk acceptance.

## Engineering Owner

**Formal gates:** `ENG-SEC003-01`, `ENG-SEC003-02`  
**Reviewer identity/status:** No reviewer name supplied; both gates remain `PENDING`.

**Package:** [Specification](../spec.md), [plan](../plan.md), [Product Owner directions](product-owner-privacy-decisions-sr004.md), [data inventory](privacy-data-inventory.md), [evidence matrix](evidence-closure-matrix.md), and [technical plan](technical-evidence-plan.md).

**Requested review:** Provide versioned local/cloud deployment and BFF/OIDC contracts; validate selected-release email login/verification; map issuer-qualified subject to AIOS ID; define exact claim allowlists, callback/logout behavior, token/session handling, readiness/restart/upgrade, network boundaries, and privacy-safe logging. Supply reproducible, authorized tests. No application or infrastructure changes are authorized by this handoff.

## DBA

**Formal gates:** `DBA-SEC003-01`, `DBA-SEC003-02`  
**Reviewer identity/status:** No reviewer name supplied; both gates remain `PENDING`.

**Package:** [Database requirements](../spec.md), [evidence matrix](evidence-closure-matrix.md), [technical plan](technical-evidence-plan.md), and [Product Owner directions](product-owner-privacy-decisions-sr004.md).

**Requested review:** Verify selected Keycloak/PostgreSQL compatibility; define separate Keycloak database, role, owner/schema lifecycle, and actual startup/upgrade privileges; test denied cross-database/admin operations; assess the local shared PostgreSQL server boundary; specify cloud self-managed ownership, backup/PITR, restore, encryption, key custody, expiry, and target evidence. Do not assume the existing AIOS `aios` role is verified.

## Operations

**Formal gates:** `OPS-SEC003-01`, `OPS-SEC003-02`, `OPS-SEC003-03`  
**Reviewer identity/status:** No reviewer name supplied; all three gates remain `PENDING`.

**Package:** [Evidence matrix](evidence-closure-matrix.md), [prioritized technical plan](technical-evidence-plan.md), [Product Owner directions](product-owner-privacy-decisions-sr004.md), [privacy data inventory](privacy-data-inventory.md), and [follow-up register](product-owner-follow-up-sr004.md).

**Requested review:** Assign accountable local/cloud operating roles; propose and validate health, monitoring, alerting, patch/upgrade, incident, support, backup/restore, recovery, rollback, and cloud availability/support targets. Reflect local telemetry disabled by default, cloud telemetry minimized, strict diagnostic exclusions, owner/case-level support authorization, same-approved-region cloud backups, and no cross-region support without separate approval. Single-node remains a candidate direction; no HA or availability claim is approved.

## Formal approval status summary

| Gate | Role | Status |
|---|---|---|
| SEC-SEC003-01 | Security Owner | `PENDING` |
| SEC-SEC003-02 | Security Owner | `PENDING` |
| ENG-SEC003-01 | Engineering Owner | `PENDING` |
| ENG-SEC003-02 | Engineering Owner | `PENDING` |
| DBA-SEC003-01 | DBA | `PENDING` |
| DBA-SEC003-02 | DBA | `PENDING` |
| OPS-SEC003-01 | Operations | `PENDING` |
| OPS-SEC003-02 | Operations | `PENDING` |
| OPS-SEC003-03 | Operations + Security Owner | `PENDING` |

## Required reviewer record

For any later review, record the actual reviewer role and identity if supplied, review date if supplied, exact evidence examined, findings and conditions, residual risks, and explicit disposition in the appropriate authoritative register. A proposal review, Product Owner response, or test plan is not a formal specialist approval. Do not fill missing identities or dates by inference.

