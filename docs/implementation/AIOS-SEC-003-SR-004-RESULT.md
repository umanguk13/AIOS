# AIOS SEC-003 SR-004 — Product Owner Privacy Decisions and Evidence Closure

**Review ID:** AIOS-SEC-003-SR-004  
**Overall status:** `SR004_BLOCKED_PENDING_EVIDENCE`  
**Scope:** Interactive Product Owner privacy directions, documentation, and independent review/evidence preparation  
**Implementation authorization:** None

## 1. Executive summary

The Product Owner supplied explicit directions for SR-004 A1 through A7. They are recorded separately from the formal SEC-003 decision and approval registers. SR-004 preserves all inherited architecture constraints and SR-001/SR-002/SR-003 history, adds a current privacy data inventory and risk register, expands the evidence closure matrix, prioritizes technical evidence work, and prepares handoffs for independent reviewers.

SR-004 is blocked pending evidence and independent review. No Product Owner direction is treated as legal/privacy approval, specialist recommendation/approval, mitigation evidence, residual-risk acceptance, or implementation authorization. All nine formal specialist approval gates remain `PENDING`.

## 2. Product Owner decisions collected

The [SR-004 decision record](../sdd/features/keycloak-infrastructure/reviews/product-owner-privacy-decisions-sr004.md) records exact interactive selections under supplemental references `PO-PRIV-SR004-A1` through `PO-PRIV-SR004-A7`. These are supplemental review references, not duplicate `DEC-SEC003` decisions.

- **A1 — Minimum profile:** issuer-qualified Keycloak subject maps to AIOS internal ID; email is the selected login identifier and is stored only because that flow requires it; verification state only with email; display name/business profile remains AIOS-only; minimum enabled/disabled account state and authentication metadata.
- **A2 — Residency:** local identity remains within the independent installation and owner-controlled encrypted local backup; cloud identity remains separate; cloud backup is confined to a future approved region; no cross-region support/admin access without separate direction and review. No provider, region, or jurisdiction was selected.
- **A3 — Lifecycle:** disable sign-in/revoke sessions promptly; delete the Keycloak account after closure checks subject to independently determined holds and backup lifecycle; keep AIOS data on a separate deletion/export workflow; minimize audit records under an independently approved schedule; require approved backup expiry; preserve/export local identity on uninstall with owner-controlled later disposal; revoke cloud access before separate cloud disposition.
- **A4 — Telemetry:** local telemetry disabled by default with owner opt-in; minimized cloud telemetry; exclude user messages/documents, secrets, recovery material, and sensitive query values; local diagnostics may be shared only through owner-initiated scoped export with preview/redaction; provide owner controls. Legal consent remains for independent review.
- **A5 — Transparency:** require separate local/cloud notices before use; explain identity, authentication/session, BFF, and application-data separation; provide an access/export request path; accurately explain distinct deletion/backup lifecycles; require a local-owner-controlled contact and named cloud support channel before launch; explain actual locations only when selected.
- **A6 — Support/admin:** local support requires a scoped, revocable per-session owner grant; cloud support requires customer authorization per case; admin access must be individually attributable, time-limited, and audited; user-content access requires separate explicit authorization.
- **A7 — Privacy risks:** `accept_as_product_direction` was selected for each of the eight SR-003 privacy risks. This is not residual-risk acceptance or proof of mitigation; all eight risks remain open.

The interactive responses did not supply a respondent name, rationale, date, provider, region, support contact, or retention period. None has been invented.

## 3. Product Owner matters deferred or unresolved

No A1-A7 choice was silently treated as accepted when unanswered; all seven workstreams received explicit selections. However, the following detail remains open:

- Keycloak release-specific email login/verification, email change/recovery, BFF claim allowlist, and exact authentication/security metadata.
- Cloud provider, region, jurisdiction, residency, actual hosting/support access locations, and named cloud support channel.
- Retention durations, backup expiry, legal-hold procedure, AIOS application-data deletion scope, and local export disposal workflow.
- Exact telemetry/log/event fields, sinks, access, retention, redaction behavior, and whether any legal consent is required.
- Notice wording, applicable user rights and legal/privacy basis.
- Support authorization UX, emergency handling, content-access enforcement, and audit controls.
- Evidence for each product-direction risk disposition.

These are tracked in the [SR-004 Product Owner follow-up register](../sdd/features/keycloak-infrastructure/reviews/product-owner-follow-up-sr004.md).

## 4. Privacy/legal questions requiring independent review

An independent Legal/Privacy reviewer must assess the applicable scope and jurisdiction, lawful basis and consent/notice requirements, rights/request handling, regional/data-transfer implications, legal-hold direction, and the accuracy of local/cloud notices once actual data flows and locations are evidenced. No reviewer identity was supplied, and no legal determination or compliance claim is recorded. This independent assessment is a required input to `SEC-SEC003-01`; it does not create a tenth formal gate.

## 5. Specialist evidence completed and missing

**Completed as documentation/input only:** existing SDD and source evidence was carried forward; the Product Owner supplied initial profile, residency, lifecycle, telemetry, transparency, support/admin, and privacy-risk directions; the [data inventory](../sdd/features/keycloak-infrastructure/reviews/privacy-data-inventory.md), [risk register](../sdd/features/keycloak-infrastructure/reviews/privacy-risk-register.md), [gate matrix](../sdd/features/keycloak-infrastructure/reviews/evidence-closure-matrix.md), [prioritized evidence plan](../sdd/features/keycloak-infrastructure/reviews/technical-evidence-plan.md), and [specialist handoff](../sdd/features/keycloak-infrastructure/reviews/specialist-review-handoff.md) are prepared.

**Missing:** selected Keycloak/PostgreSQL/platform version compatibility evidence; tested database-role privileges and local shared-server isolation; cloud self-managed PostgreSQL topology/ownership; secret and cryptographic key custody; backup/restore and recovery evidence; BFF/OIDC contract and tests; network/proxy/admin path validation; monitoring, patching, support, and exercised operational ownership/runbooks; independent Legal/Privacy assessment. No infrastructure or runtime evidence was created or claimed.

## 6. Approval status of all nine formal gates

The [approval register](../sdd/features/keycloak-infrastructure/approval-register.md) remains authoritative. No formal approval status was changed.

| Gate | Accountable role | Status |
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

## 7. Documents created and updated

**Created:**

- [Product Owner privacy decisions](../sdd/features/keycloak-infrastructure/reviews/product-owner-privacy-decisions-sr004.md)
- [Product Owner follow-up register](../sdd/features/keycloak-infrastructure/reviews/product-owner-follow-up-sr004.md)
- [Privacy data inventory](../sdd/features/keycloak-infrastructure/reviews/privacy-data-inventory.md)
- [Privacy risk register](../sdd/features/keycloak-infrastructure/reviews/privacy-risk-register.md)
- [Specialist review handoff](../sdd/features/keycloak-infrastructure/reviews/specialist-review-handoff.md)
- This result report.

**Updated:**

- [Privacy review](../sdd/features/keycloak-infrastructure/reviews/privacy-review.md) — SR-003 historical responses preserved; current SR-004 directions linked.
- [Decision register](../sdd/features/keycloak-infrastructure/decisions.md) — supplemental SR-004 references added without changing DEC-SEC003 history.
- [Evidence closure matrix](../sdd/features/keycloak-infrastructure/reviews/evidence-closure-matrix.md) and [technical evidence plan](../sdd/features/keycloak-infrastructure/reviews/technical-evidence-plan.md) — explicit gate dependencies, acceptance criteria, reviewer roles, and prioritized evidence packages added.
- [Approval register](../sdd/features/keycloak-infrastructure/approval-register.md) — SR-004 handoff links added; all specialist statuses unchanged.
- [SDD index](../sdd/README.md) — SR-004 package and result report linked.

All prior SR-001/SR-002/SR-003 review artifacts and test statuses remain preserved.

## 8. Validation results

Validation performed after document updates:

- Internal Markdown link and anchor checks across 13 package and affected SDD documents: **163 local links checked; 0 broken links/anchors**.
- Markdown code-fence balance: **13 documents checked; 0 unbalanced fences**.
- Decision/risk/gate checks: **7 unique SR-004 Product Owner decision sections**, **8 unique privacy-risk rows**, and all **9 formal specialist gates** represented.
- Approval status check: **9/9 gates remain `PENDING`**; no approval was fabricated.
- Acceptance-test status check: **25/25 SR-003 supplemental scenarios remain `NOT_RUN`**; no test status was changed.
- Scope check: all files modified for SR-004 are Markdown documentation; no implementation, Docker Compose, database, credential, Keycloak, cloud, or infrastructure file was modified.

## 9. Tests executed and not executed

- **Executed:** documentation-only static validation described above, including local link/anchor resolution, fence balance, decision/risk/gate coverage, pending approval status, and retained test states.
- **Not executed:** application unit/integration/e2e tests, builds, Keycloak/OIDC/database/network tests, backup/restore drills, cloud tests, or any infrastructure test. No test is reported as passed.

## 10. Remaining blockers and recommended next step

The work is not implementation-ready. Independent Legal/Privacy assessment and all specialist approvals remain outstanding; provider/region, retention, selected releases, database privilege tests, secrets/key custody, backup/recovery, BFF/OIDC, network/proxy, and operating evidence are absent.

Next, assign accountable reviewer identities (without inferring names), complete the independent Legal/Privacy assessment, and collect evidence in the priority order in the technical plan under separately authorized, non-production test tasks. Update formal approval statuses only after each actual reviewer records a decision and evidence. No implementation authorization is granted by SR-004.

