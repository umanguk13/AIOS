# SEC-003 SR-004 — Product Owner Privacy Decision Record

**Review ID:** AIOS-SEC-003-SR-004  
**Status:** Product Owner directions recorded; independent review and evidence remain pending  
**Source:** Explicit selections submitted by the Product Owner in the SR-004 interactive review in this session. No respondent name, rationale, or decision date was supplied.  
**Approval status:** This record is not a Legal/Privacy, Security, Engineering, DBA, or Operations approval and does not authorize implementation.

## Governance and identifier convention

The existing `DEC-SEC003-01` through `DEC-SEC003-12` and inherited SEC-002 decisions were inspected before recording these responses. The identifiers below (`PO-PRIV-SR004-A1` through `PO-PRIV-SR004-A7`) are supplemental SR-004 Product Owner decision-record references. They do not create duplicate `DEC-SEC003` decisions, amend the historical decision register, or replace a formal architecture decision. The binding baseline remains self-hosted Keycloak, independent local instances, a separate cloud instance, no automatic local/cloud identity synchronization, and authentication through the associated Node.js BFF.

The response values below are the exact option keys selected in the interactive form. No blank optional notes or rationale have been filled in. “Direction recorded” does not mean a control is implemented, a risk is accepted, or a specialist gate is approved.

## PO-PRIV-SR004-A1 — Minimum Keycloak profile

| Category | Product Owner selection | Recorded direction and boundary |
|---|---|---|
| Immutable identity identifier | `issuer_subject_maps_to_aios_id` | Map the issuer-qualified Keycloak subject to the AIOS internal user ID. Do not copy the AIOS internal ID into Keycloak or use mutable profile attributes as identity keys. |
| Login identifier | `email_login` | Email is the intended login identifier, subject to release-specific flow validation. |
| Email address | `exclude_unless_required` | Because the selected login identifier is email, an email address is required for that selected flow and is therefore included only for that purpose. This is not authorization for email-based recovery or external delivery. |
| Email verification state | `include_if_email` | Include verification state only because email is included; proofing and operational behavior remain to be validated. |
| Display name | `aios_only` | Keep the display name in the AIOS application profile; do not duplicate it in Keycloak. |
| Account status | `minimal_enabled_disabled` | Keycloak holds only the minimum enabled/disabled authentication state, not richer business status. |
| Authentication/security metadata | `minimum_necessary` | Limit to credentials/factors and security metadata necessary for authentication; exact fields/events need independent review. |
| AIOS business-profile data | `aios_only` | Keep business-profile data in AIOS and do not duplicate it in Keycloak. |

**Open evidence:** Validate email-login and verification flows against the selected Keycloak release; decide any email delivery/recovery workflow separately; document the Keycloak-to-BFF claim allowlist and test that excluded attributes are not exposed. No email address value, email provider, recovery flow, credential value, or retention period was selected.

## PO-PRIV-SR004-A2 — Local and cloud data residency

| Area | Product Owner selection | Recorded direction and boundary |
|---|---|---|
| Local identity | `local_boundary_only` | Keep identity in the independent local installation and its owner-controlled encrypted local backup; do not move local identity to cloud for recovery. |
| Cloud identity | `separate_cloud_only` | Keep cloud identity in the separate cloud instance; no local/cloud linking, synchronization, or authentication fallback. |
| Backup geography | `same_approved_region_only` | Keep future cloud backups within the deployment's approved region; no cross-region copy without explicit later Product Owner direction. No region is selected here. |
| Support/admin access location | `no_cross_region_access_without_separate_approval` | No cross-region support/admin access until explicit direction and independent review. This does not establish a provider, region, or jurisdiction. |

**Open evidence:** Cloud provider, region, jurisdiction, residency commitments, backup destination, physical hosting, and actual support/operator access locations remain unselected. The local backup direction does not authorize cloud recovery or automatic export.

## PO-PRIV-SR004-A3 — Retention and deletion

| Area | Product Owner selection | Recorded direction and boundary |
|---|---|---|
| Sign-in and sessions | `disable_revoke_immediately` | Disable sign-in and revoke active sessions promptly after closure is confirmed. |
| Keycloak account | `delete_after_closure_checks` | Delete after closure/dependency checks, subject to independently determined holds and backup lifecycle. No deadline is set. |
| AIOS profile/content | `separate_deletion_workflow` | Handle through a distinct AIOS deletion/export workflow; Keycloak account closure does not itself delete AIOS content. |
| Security audit | `minimize_independent_schedule` | Minimize/pseudonymize where appropriate and retain/delete only under a separately approved schedule. No duration is selected. |
| Backups | `expire_approved_schedule` | Require an approved expiry/deletion schedule after DBA/Operations evidence; no duration or backup mechanism is selected. |
| Legal holds | `documented_independent_instruction` | Apply only documented, scoped instructions from an accountable Legal/Privacy reviewer; restrict access and review later. This is not a legal determination. |
| Local uninstall | `retain_export_owner_controls_disposal` | Preserve/export identity state in accordance with DEC-SEC003-07; the owner explicitly controls later disposal of exports/backups. |
| Cloud termination | `revoke_then_separate_disposition` | Revoke cloud access first, then handle cloud identity/data through a separately approved closure/export/deletion process. Local identity remains separate. |

**Open evidence:** No retention period, backup expiry interval, legal-hold rule, AIOS deletion behavior, or account-closure workflow is approved. The local retain/export direction in DEC-SEC003-07 is preserved.

## PO-PRIV-SR004-A4 — Telemetry and diagnostics

| Area | Product Owner selection | Recorded direction and boundary |
|---|---|---|
| Local operational telemetry | `disabled_by_default_owner_opt_in` | Disabled by default; only the local owner may explicitly enable narrowly scoped telemetry. |
| Cloud operational telemetry | `minimized_cloud_boundary` | Allow minimized operational telemetry within the cloud service boundary; exact fields remain for review. |
| Diagnostic exclusions | `strict_exclusion` | Exclude user messages/documents, passwords, tokens, private keys, recovery codes, and sensitive query values; minimize/redact identifiers. |
| Remote local diagnostics | `owner_initiated_preview` | No automatic sharing; allow only owner-initiated, scoped export with preview/redaction. |
| Controls | `explicit_owner_control` | Provide clear owner controls, opt-in where applicable, and a way to disable/revoke local telemetry. Independent review determines legal consent requirements. |

**Open evidence:** Inventory exact event/log/metric fields, destinations, access, retention, and redaction behavior. The selection does not authorize remote local telemetry, determine legal consent, or establish that current `originalUrl` logging is remediated.

## PO-PRIV-SR004-A5 — Privacy transparency

| Area | Product Owner selection | Recorded direction and boundary |
|---|---|---|
| Notice | `separate_notices_before_use` | Require separate local/cloud notices before account creation or first use, with independent review before release. |
| Identity-data explanation | `explain_identity_and_bff` | Explain identity fields, authentication/session processing, the BFF boundary, and separation from AIOS business data. |
| Access/export | `provide_request_path` | Provide a clear request path for access/export; self-service is not required by this direction. |
| Deletion information | `explain_separate_lifecycle` | Distinguish identity-provider closure, AIOS application data, audit records, and unresolved backup timing. |
| Support contact | `local_owner_cloud_named_channel` | Local owner supplies/controls a local support contact; a cloud support channel must be named before launch. No contact was supplied. |
| Local/cloud explanation | `explain_separation_location_when_known` | Explain independent local/cloud identity and no automatic synchronization; state actual storage/access locations only once selected. |

**Open evidence:** No notice text, support contact, legal claims, or jurisdiction-specific rights statement has been approved. Independent Legal/Privacy review remains required.

## PO-PRIV-SR004-A6 — Support and administrative access

| Area | Product Owner selection | Recorded direction and boundary |
|---|---|---|
| Local support | `owner_granted_per_session` | No support access unless the local owner explicitly grants a scoped, revocable session. |
| Cloud support | `customer_explicit_per_case` | Require customer authorization per support case before privileged access. |
| Administration | `individual_time_limited_audited` | Require individually attributable, time-limited privileged access with audit records. |
| User content | `separate_explicit_authorization` | Require separate explicit authorization for each content-access purpose; identity administration alone does not grant content access. |

**Open evidence:** Define authorization UX, scope, expiry, revocation, audit data/access/retention, emergency handling, and content-access enforcement. No support personnel, locations, workflow, or credentials were designated.

## PO-PRIV-SR004-A7 — Product Owner disposition of SR-003 privacy risks

The same selection was submitted for each risk. It records acceptance of the stated product direction only; it is **not** residual-risk acceptance, proof of mitigation, legal/privacy assessment, or specialist approval. Every risk remains open pending evidence and independent review.

| Privacy risk | Product Owner selection | Direction captured in SR-004 | Current risk status |
|---|---|---|---|
| PRIV-SEC003-01 — Excess profile/claim data | `accept_as_product_direction` | Apply the minimum-profile direction from A1; verify release-specific fields and BFF claim allowlist. | OPEN — evidence and independent review pending |
| PRIV-SEC003-02 — Local/cloud or issuer confusion | `accept_as_product_direction` | Preserve issuer-qualified subject mapping and separate local/cloud identity; verify negative issuer/audience/isolation cases. | OPEN — BFF implementation/test evidence pending |
| PRIV-SEC003-03 — Excess events or unapproved retention | `accept_as_product_direction` | Minimize event/telemetry data and use only a separately approved retention schedule. | OPEN — event inventory, schedule, and tests pending |
| PRIV-SEC003-04 — Backup compromise or wrong-instance restore | `accept_as_product_direction` | Preserve owner-controlled encrypted local backup and require approved expiry/recovery controls. | OPEN — key custody, destination, restore, and isolation evidence pending |
| PRIV-SEC003-05 — Bootstrap/recovery/transfer misuse | `accept_as_product_direction` | Preserve protected, owner-controlled recovery and explicitly authorized support/access directions. | OPEN — proofing, revocation, and audit evidence pending |
| PRIV-SEC003-06 — Unreviewed hosting/support/telemetry transfer | `accept_as_product_direction` | Keep local/cloud separate; require approved location and block cross-region support until separately approved. | OPEN — provider/region/recipient and independent review pending |
| PRIV-SEC003-07 — Deletion/uninstall leaves unintended copies | `accept_as_product_direction` | Separate identity and AIOS deletion; preserve owner-controlled local export; require approved backup expiry. | OPEN — schedules and lifecycle tests pending |
| PRIV-SEC003-08 — Sensitive query values in request logs | `accept_as_product_direction` | Exclude sensitive query values and minimize/redact identifiers in diagnostics. | OPEN — route/sink review and log-output evidence pending |

## Deferred and independently owned matters

No selection above supplies a retention period, cloud provider/region/jurisdiction, named support contact, Legal/Privacy conclusion, or specialist approval. Product directions that depend on those inputs remain pending. See the [SR-004 Product Owner follow-up](product-owner-follow-up-sr004.md), [privacy review](privacy-review.md), and [specialist handoff](specialist-review-handoff.md).

