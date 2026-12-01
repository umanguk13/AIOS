# SEC-003 SR-003 Product Owner Follow-up

**Follow-up ID:** AIOS-SEC-003-SR-003-PO-FOLLOWUP  
**Status:** `OPEN — no new Product Owner decisions recorded`  
**Purpose:** Carry forward current decisions and identify privacy decisions/evidence still needed without reopening settled responses.

## Existing Product Owner decisions preserved

| Decision | Current recorded outcome | Follow-up treatment |
|---|---|---|
| DEC-SEC003-01 | `ACCEPTED_BY_PRODUCT_OWNER`: tenant-per-realm for cloud, one AIOS realm per independent Keycloak instance, `master` reserved for administration. | Do not ask again. Security/Engineering tenant lifecycle and isolation validation remains pending. |
| DEC-SEC003-02 | `ACCEPTED_BY_PRODUCT_OWNER`: shared PostgreSQL server per local installation with separate Keycloak/AIOS databases and roles, contingent on DBA/Operations validation. | Do not ask again. No database or role creation is authorized; `aios` remains independently unverified. |
| DEC-SEC003-03 | `ACCEPTED_BY_PRODUCT_OWNER`: self-managed cloud PostgreSQL, contingent on named DBA/Operations ownership and evidence. | Do not ask again. Provider/region and technical/operational evidence remain open. |
| DEC-SEC003-04 | `DEFERRED_BY_PRODUCT_OWNER`: single Linux VM/container host is a candidate direction only. | Do not treat as a selected platform. Concrete provider, region, edge, hostname, admin route, and private BFF path remain open. |
| DEC-SEC003-05 | `DEFERRED_BY_PRODUCT_OWNER`: single-node is a candidate direction only. | Do not treat as an approved availability/support target; no HA or availability claim is approved. |
| DEC-SEC003-06 | `DEFERRED_BY_PRODUCT_OWNER`: admin MFA direction, mandatory end-user MFA, passkey-first/password fallback; exact values and recovery deferred. | Preserve direction. Do not invent factor assurance, password, lockout, token/session, or recovery values. |
| DEC-SEC003-07 | `DEFERRED_BY_PRODUCT_OWNER`: protected owner bootstrap, explicit reauthenticated transfer, owner-mediated recovery, owner-controlled encrypted local backup, retain/export on uninstall; retention deferred. | Preserve direction. Do not infer retention, recovery proofing, backup key custody, or deletion behavior. |

These are Product Owner decisions only. All nine specialist approvals remain `PENDING`.

## SR-003 privacy follow-up items

The following are open questions, not new formal DEC-SEC003 decisions. No options or recommendation are added where the authoritative documents provide none.

| Follow-up reference | Source/status | Exact Product Owner input needed | Blocking effect |
|---|---|---|---|
| PO-FU-SR003-01 — Minimum Keycloak profile | A2 received no response. Current AIOS `User` stores email and display name, but no fields are selected for Keycloak. | Specify the minimum end-user profile attributes Keycloak may hold and any attributes that must be excluded, or explicitly defer pending evidence. | Blocks approved profile/claim minimization and the privacy portion of SEC-SEC003-01. |
| PO-FU-SR003-02 — Privacy/legal determination | A4 confirms stated purposes; response is `not determined`. No jurisdiction/legal basis, notice, or consent determination was found. | Identify the accountable privacy/legal owner and source of an applicable determination, or record that the determination is still pending. | Blocks privacy closure and production notice/consent conclusions; no legal answer is inferred here. |
| PO-FU-SR003-03 — Location and transfer scope | A6 response is `not determined`; no cloud provider/region or support-access location is selected. | Identify any approved jurisdiction, residency, support-location, or cross-border rule, or leave it explicitly undecided until platform selection. | Blocks cloud data-location/transfer assessment and region-specific operations approval. |
| PO-FU-SR003-04 — Retention and deletion | DEC-SEC003-07 retention remains deferred; A5 found no additional already-approved lifecycle requirements. | No repeat decision requested. A future Product Owner decision must set identity/event/backup retention and deletion/export consequences when evidence is ready. | Blocks retention, account closure, backup expiry, uninstall, and deletion acceptance. |
| PO-FU-SR003-05 — Local telemetry/support diagnostics | DEC-SEC003-12 and current approval register leave telemetry/diagnostic scope unresolved; A3 identified no additional recipient. | No new telemetry decision is requested in this review. A future decision must state whether local diagnostic export is disabled, opt-in, or otherwise explicitly governed, with fields and recipient. | Blocks any remote local telemetry/support export; no collection is authorized by this package. |
| PO-FU-SR003-06 — Transparency and support contact | A8 response is `none known`; no approved Keycloak notice, terms, or contact was identified. | Identify the accountable owner and approve an appropriate user-facing notice/support path after the data, purpose, location, and retention decisions are complete. | Blocks deployment readiness; this review does not draft or approve legal text. |

## Response rules and readiness

- A Product Owner may provide an approved source/owner, explicitly defer an item, or state that a decision remains pending.
- Do not infer acceptance from a blank response, a technical proposal, an `ACCEPT` review-item disposition, or a status in a historical snapshot.
- Do not change DEC-SEC003-01 through DEC-SEC003-07 or any specialist status through this follow-up.
- These questions do not authorize Keycloak installation, infrastructure changes, database/role creation, OIDC implementation, route protection, or production enablement.
