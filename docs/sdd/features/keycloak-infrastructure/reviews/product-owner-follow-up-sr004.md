# SEC-003 SR-004 — Product Owner Follow-up Register

**Follow-up ID:** AIOS-SEC-003-SR-004-PO-FOLLOWUP  
**Status:** Product-level directions recorded; detail and evidence follow-ups remain open  
**Authority:** The [SR-004 Product Owner privacy decision record](product-owner-privacy-decisions-sr004.md) is authoritative for interactive selections. This register does not grant specialist approval or implementation authorization.

## Existing constraints and recorded directions

- Preserve self-hosted Keycloak, independent local instances, a separate cloud instance, no automatic local/cloud identity linking or synchronization, browser authentication through the Node.js BFF, and desktop authentication through its associated local BFF.
- Keep Keycloak identity/authentication separate from AIOS business-profile/content data.
- The Product Owner selected issuer-qualified Keycloak subject mapping to the AIOS internal ID; email login (with email stored only because the selected login flow requires it); AIOS-only display/business profile; and minimal enabled/disabled account state.
- Local identity remains within the local installation and owner-controlled encrypted local backup boundary. Cloud identity remains separate. No local identity is moved to cloud for recovery.
- Product Owner directions for closure, audit minimization, backup expiry, telemetry, notices, support, and admin access are recorded in the SR-004 decision record. They are not implemented or independently approved.
- All nine specialist approval gates remain `PENDING`.

## Open follow-up items

| Reference | Accountable role(s) | Required follow-up | Blocking effect |
|---|---|---|---|
| FU-SR004-01 — Profile and login contract | Engineering Owner, Security Owner, Product Owner | Validate email-login and email-verification support for the selected Keycloak release; define email change, account recovery, claim allowlist, and BFF identity mapping. Do not infer email delivery or recovery from the login choice. | Blocks profile/claim closure and SEC-SEC003-01 / ENG-SEC003-01. |
| FU-SR004-02 — Location and transfer evidence | Product Owner, Operations, Security, Legal/Privacy | Select a cloud provider/region and actual hosting/support access locations only after evidence; assess applicable residency/transfer questions. Define approved backup region. | Blocks cloud privacy/location review and relevant Security/Operations approval. |
| FU-SR004-03 — Retention and deletion schedules | Product Owner, Legal/Privacy, Security, DBA, Operations | Specify durations only after independent obligations review and backup/lifecycle evidence. Define identity, audit, AIOS application data, backup expiry, local uninstall export disposal, and cloud termination separately. | Blocks privacy closure, account lifecycle acceptance, backup closure, and production notice accuracy. |
| FU-SR004-04 — Legal holds and applicable obligations | Independent Legal/Privacy reviewer | Identify applicable legal/privacy basis, consent/notice requirements, scoped legal-hold process, and rights/request requirements from an accountable source. | Blocks independent privacy assessment; SR-004 itself makes no legal determination. |
| FU-SR004-05 — Telemetry and diagnostic schema | Product Owner, Security, Operations, Engineering | Inventory exact local/cloud signals, fields, destinations, access, retention, opt-in/disable controls, query redaction, and incident-export preview. Verify sensitive content/secrets are excluded. | Blocks OPS-SEC003-01, SEC-SEC003-02, and privacy-risk closure. |
| FU-SR004-06 — Notice and support channel | Product Owner, Legal/Privacy, Operations | Draft separate local/cloud notices only after data, location, lifecycle, and recipient facts are known; name a cloud support channel before launch; define how local owners supply their contact. Obtain independent review. | Blocks deployment readiness and transparency review. |
| FU-SR004-07 — Privileged/content access workflow | Product Owner, Security, Engineering, Operations | Specify per-session local owner grant, per-case cloud customer authorization, time limits, revocation, audit, emergency handling, and separate content-access authorization. | Blocks Security/Engineering/Operations approval and support operations. |
| FU-SR004-08 — Privacy risk evidence | Security, Engineering, DBA, Operations, Legal/Privacy | Produce the evidence and tests in the [privacy risk register](privacy-risk-register.md); retain each risk as open until controls are independently verified. | No risk disposition is mitigation or residual-risk acceptance; blocks privacy closure and SEC-SEC003-01. |

## Explicitly not decided

- No cloud provider, region, jurisdiction, or cross-border transfer destination is selected.
- No retention period, backup expiry duration, RPO/RTO, or legal-hold duration is selected.
- No email provider, email recovery workflow, or email-based account recovery is approved.
- No named privacy/legal reviewer, support contact, operator, or specialist approver was supplied.
- No legal basis, consent requirement, regulatory compliance claim, risk score, or residual-risk acceptance is recorded.
- No implementation, deployment, infrastructure change, or production readiness is authorized.

