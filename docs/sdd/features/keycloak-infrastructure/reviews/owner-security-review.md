# SEC-003 Owner-Led Security Review

**Review ID:** AIOS-SEC-003-SR-002-SECURITY  
**Status:** `BLOCKED_PENDING_EVIDENCE`  
**Reviewer identity:** `Umang@1308`  
**Reviewer role:** `Admin`  
**Initial review record date:** 2026-11-25  
**Follow-up response dates:** Not supplied  
**Formal approval state:** Not recorded in the approval register; overall `SEC-SEC003-01` remains `PENDING`

## Governance and scope

The reviewer supplied the identity and role above exactly and affirmed that the `Admin` role is formally designated and authorized as Security Owner. This authority is self-attested; no separate designation evidence was supplied. The reviewer selected formal approval intent for the full `SEC-SEC003-01` gate and accepted SEC-R01 through SEC-R15, but the specialist gate remains `PENDING`: the approval register's privacy-review requirement is not separately documented, and selected policy values, topology evidence and applicable implementation tests remain outstanding. No implementation or production authorization is granted.

The Product Owner decision closure was recorded separately in [Owner Product Owner Review](owner-product-owner-review.md): DEC-SEC003-01 through DEC-SEC003-03 have Product Owner selections subject to specialist validation; DEC-SEC003-04/05 are candidate directions only; and DEC-SEC003-06/07 retain deferred details. Specialist approval-register rows remain unchanged and pending evidence/approval.

## Security review items

### SEC-R01 — Independent Keycloak instance and realm isolation

| Field | Record |
|---|---|
| Existing baseline | DEC-SEC002-02 and DEC-SEC002-03 require an independent Keycloak instance per local installation and a separate cloud instance; automatic identity linking/synchronization is prohibited. DEC-SEC003-01 accepts one AIOS realm per instance and reserves `master` for administration; cloud tenant-per-realm versus deployment-wide realm remains deferred. Relevant requirements: SEC-003 FR-001–004 and FR-009. Relevant threat: SEC-003 TH-007. |
| SR-001 proposal | [Security proposal SEC-S1](security-review-proposal.md#security-proposals-for-review) preserves instance boundaries and states that a realm is not a hard infrastructure boundary. |
| Technical recommendation | Preserve the accepted instance/realm scope and keep cloud tenancy open. Require tests proving distinct issuer, database, credentials, signing state, sessions and backups, no cross-instance token/session acceptance, no automatic linking/sync, and no application users in `master`. |
| Evidence considered | Current SEC-002/SEC-003 decisions, SEC-003 requirements/threat model, and SR-001 SEC-S1. No deployed instance or isolation test evidence exists. |
| Risks / unresolved questions | Cloud tenant semantics, realm administration/lifecycle, and actual local/cloud isolation are unverified. Shared Keycloak process/realm boundaries do not replace deployment or application authorization controls. |
| Proposed acceptance criteria | Exact instance issuer separation; negative cross-instance token/session tests; isolated database/credentials/keys/backups; no identity sync; application users absent from `master`. These are unexecuted implementation acceptance criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Initial response: `yes`. Follow-up: `I agree with full`. No more detailed rationale was supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items; cloud tenancy remains a Product Owner decision. Run the required isolation tests before implementation/release acceptance. |
| Formal approval declaration | Reviewer selected `true` for formal Security approval and affirmed the Admin role is designated/authorized as Security Owner. Reviewer later selected full `SEC-SEC003-01` gate scope. |
| Approval record outcome | The approval declaration is captured, but `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R02 — OIDC issuer, audience, JWKS and redirect validation

| Field | Record |
|---|---|
| Existing baseline | Browser and desktop authentication remain mediated by their associated Node.js BFFs. Issuer and audience must not be confused across independent local and cloud instances. Relevant proposal threats: TH-005, TH-006, TH-007, TH-011 and TH-013. |
| SR-001 proposal | [Security proposal SEC-S2](security-review-proposal.md#sec-s2--oidc-issuer-audience-jwks-and-redirect-validation) requires trusted instance-specific issuer configuration, verified-TLS discovery with exact issuer matching, strict token validation, per-issuer JWKS caching, exact environment-specific callback/logout URIs, and rejection of wildcard production redirects and caller-controlled return URLs. |
| Technical recommendation | Preserve the SEC-S2 policy. Invalid or stale configuration must fail authentication explicitly; BFF verification must reject wrong issuer, audience, client, signature, key, nonce, expiry and hostile callback values. |
| Evidence considered | SEC-S2 in the SR-001 security proposal and the accepted BFF/instance-isolation constraints. No OIDC callback, BFF validation implementation, deployed issuer, or test evidence was supplied or executed for this review. |
| Risks / unresolved questions | A correctly trusted but compromised issuer and operator configuration error remain risks. The token profiles, algorithm allowlist, clock-skew tolerance and bounded local loopback URI policy still require Security/Engineering review. |
| Proposed acceptance criteria | Exact match of configured and discovered issuer; rejection tests for wrong issuer, audience, client, signature, key, nonce, expiry and hostile callback; exact production redirect allowlist; discovery only over verified TLS; no fallback to another environment. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | `all` |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Security and Engineering must still approve applicable token profiles, clock-skew tolerance and local loopback URI allocation. Execute the proposed BFF validation tests before implementation/release acceptance. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R03 — Signing-key lifecycle and rotation

| Field | Record |
|---|---|
| Existing baseline | Key material must not be reused across independent local and cloud instances. Signing-key compromise and backup compromise are in the SEC-003 threat model. |
| SR-001 proposal | [Security proposal SEC-S3](security-review-proposal.md#sec-s3--signing-key-lifecycle-and-rotation) proposes Keycloak-managed realm signing keys unique to every instance/environment; restricted administration and protection of database, volume and backup confidentiality; rehearsed BFF/JWKS-cache rotation; observing the new verification key before retiring the old one; and incident response with forced reauthentication/revocation as supported after suspected private-key compromise. |
| Technical recommendation | Preserve the SEC-S3 proposal. Do not reuse or export keys across instances. Rehearse planned rotation and compromise response with the actual BFF/JWKS-cache behavior before release. |
| Evidence considered | SEC-S3 in the SR-001 security proposal and the accepted instance-isolation constraints. No deployed Keycloak signing-key configuration, BFF/JWKS rotation rehearsal, compromise exercise or test evidence was supplied or executed for this review. |
| Risks / unresolved questions | Valid tokens may remain usable until expiry or revocation takes effect. No signing algorithm, rotation interval, overlap duration, token-validity/cache window or recovery objective is selected. External/HSM-backed custody or custom automation would require separate compatibility and recovery evidence. |
| Proposed acceptance criteria | Verify unique signing state per instance/environment; rehearse rollover with the BFF observing the new JWKS key before old-key retirement; demonstrate expected token verification during the approved overlap; exercise the documented response to suspected private-key compromise without exposing key material. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Security must still select and approve algorithm, rotation interval, overlap/token/cache window and recovery objectives. Engineering and Operations must validate and rehearse BFF/JWKS rotation and compromise procedures. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R04 — MFA and passkey policy

| Field | Record |
|---|---|
| Existing baseline | DEC-SEC003-06 defers authentication/admin-security values for Security Owner proposal and Product Owner decision. No user-wide MFA requirement, factor, fallback or recovery path is approved. |
| SR-001 proposal | [Security proposal SEC-S4](security-review-proposal.md#sec-s4--mfa-and-passkey-policy) proposes mandatory MFA for every human Keycloak administrator; preference for phishing-resistant WebAuthn/passkeys where device and recovery support them; and only a reviewed, bounded fallback. For end users, it leaves the choice among mandatory, risk-based/step-up or optional MFA to the Product Owner, while favoring step-up protection for sensitive account/security changes pending evidence. |
| Technical recommendation | Review and validate administrator MFA and the proposed phishing-resistant factor/fallback before deployment. Keep end-user MFA policy unresolved for Product Owner decision; do not activate a production flow before recovery is proven. |
| Evidence considered | SEC-S4 in the SR-001 security proposal and DEC-SEC003-06. No selected Keycloak release, authenticator compatibility results, recovery-path test or user research evidence was supplied or executed for this review. |
| Risks / unresolved questions | Passkey device availability, authenticator compatibility, fallback assurance and recovery UX are untested. User-wide MFA requirements affect access, support and recovery and remain a separate Product Owner decision. |
| Proposed acceptance criteria | Demonstrate required administrator MFA using the approved factor; validate supported-device and bounded-fallback behavior; test device replacement and recovery before enabling a production flow; verify no unapproved bypass. User MFA behavior remains untestable until the Product Owner selects a policy. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Security must specify and approve factor assurance and fallback; Engineering/Operations must validate compatibility and recovery. The Product Owner must separately decide user-facing MFA policy under DEC-SEC003-06. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R05 — Password policy

| Field | Record |
|---|---|
| Existing baseline | DEC-SEC003-06 defers authentication/admin-security values for Security Owner proposal and Product Owner decision. No password numeric values, compromised-password screening service, recovery proofing or user-facing password policy is approved. |
| SR-001 proposal | [Security proposal SEC-S5](security-review-proposal.md#sec-s5--password-policy) prefers passkeys where feasible. If passwords remain enabled, it recommends selecting supported Keycloak controls through Security review, evaluating compromised-password screening for the chosen release, avoiding unapproved length/composition/rotation values, and resetting only through an approved recovery flow. |
| Technical recommendation | Preserve the SEC-S5 constraints; approve no numeric password values or screening service without release-specific evidence and Security review. Distinguish ordinary password reset from account-takeover recovery and prevent account-existence disclosure. |
| Evidence considered | SEC-S5 in the SR-001 security proposal and DEC-SEC003-06. No selected Keycloak release, password-control configuration, screening capability, account-recovery proofing or user research evidence was supplied or executed for this review. |
| Risks / unresolved questions | Password fallback may remain a single-factor path; passkey availability and recovery are not established. The alternatives (password plus approved MFA, passkey-first with password fallback, or supported passwordless) and all user-facing policy choices remain unapproved. |
| Proposed acceptance criteria | Validate selected controls against the chosen Keycloak release; test reset/recovery boundaries and non-disclosing error behavior; verify no unapproved numeric policy values or unsupported screening dependency. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Security must approve supported password controls and any screening capability; Product Owner must resolve user-facing policy and recovery expectations. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R06 — Brute-force defense and lockout

| Field | Record |
|---|---|
| Existing baseline | Brute-force protection, credential guessing and lockout abuse are security concerns; no thresholds, durations, rate limits or alerting values are approved. |
| SR-001 proposal | [Security proposal SEC-S6](security-review-proposal.md#sec-s6--brute-force-defense-and-lockout) proposes enabling and testing Keycloak-supported brute-force protection, combining it with edge request controls where available, alerting on repeated failures, and using temporary/recoverable controls rather than indefinite unaudited lockout. |
| Technical recommendation | Preserve the SEC-S6 controls and select thresholds, durations, reset behavior and rate limits only after Security/Operations review and abuse testing. |
| Evidence considered | SEC-S6 in the SR-001 security proposal. No selected Keycloak release, configured defenses, edge controls, alerting pipeline, abuse test or user-recovery test was supplied or executed for this review. |
| Risks / unresolved questions | No numeric thresholds, challenge provider, rate limit, alert response or recovery target has evidence. Lockout can be abused to deny service if controls are indefinite or recovery is weak. |
| Proposed acceptance criteria | Demonstrate configured Keycloak brute-force controls; test repeated failures, temporary lockout/delay, reset and recovery behavior; validate edge controls and alert delivery where selected; verify no indefinite unaudited lockout. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Security and Operations must select and approve thresholds, durations, reset behavior, edge controls and recovery/alert response; exercise the selected policy before release. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R07 — Session, token and logout policy

| Field | Record |
|---|---|
| Existing baseline | Browser authentication is through the Node.js BFF; desktop authentication is through its associated local BFF. Provider tokens remain server-side, with no local/cloud fallback or automatic identity synchronization. |
| SR-001 proposal | [Security proposal SEC-S7](security-review-proposal.md#sec-s7--session-token-and-logout-policy) proposes BFF-controlled browser and desktop sessions, server-side access/refresh tokens, opaque server-managed session handles, BFF session invalidation on logout/expiry/compromise, and supported Keycloak logout/revocation behavior. |
| Technical recommendation | Preserve the BFF session boundary and server-only provider-token handling. Do not select undocumented defaults as policy values; validate logout, expiry, revocation and compromise behavior on both channels before enabling protected routes. |
| Evidence considered | SEC-S7 in the SR-001 security proposal and accepted DEC-SEC002-14/16 constraints. No BFF session or callback implementation, logout/revocation test, browser CSRF test or desktop anti-replay channel evidence was supplied or executed for this review. |
| Risks / unresolved questions | Session idle/maximum durations, reauthentication frequency, provider-session lifetime, revocation latency, cookie scope/SameSite, CSRF design and desktop resume remain unapproved. |
| Proposed acceptance criteria | Verify provider tokens never reach browser/desktop bundles; validate opaque session lifecycle and invalidation on logout/expiry/compromise; exercise supported provider logout/revocation; test browser CSRF and desktop per-install anti-replay requirements independently; verify no local/cloud fallback. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Security and Engineering must approve session/token values, revocation behavior, browser CSRF/cookie policy and desktop resume/channel design before implementation. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R08 — Administrator access and privilege separation

| Field | Record |
|---|---|
| Existing baseline | DEC-SEC003-01 reserves `master` for administration. Keycloak administration must not undermine independent local/cloud instance boundaries. |
| SR-001 proposal | [Security proposal SEC-S8](security-review-proposal.md#sec-s8--administrator-access-and-privilege-separation) proposes individually attributable administrator identities, least privilege and MFA; a private management path; proxy/network enforcement of admin UI/API path restrictions; removal of temporary bootstrap accounts after permanent administrative access is verified; and audit/alerting for administrative changes. A recovery route must not be an always-on backdoor. |
| Technical recommendation | Preserve the SEC-S8 controls. Do not rely on a separate hostname alone to restrict management access. Select private access and recovery mechanisms only after platform/operator review. |
| Evidence considered | SEC-S8 in the SR-001 security proposal and DEC-SEC003-01's `master` administration boundary. No selected cloud management path, proxy/network configuration, audit pipeline, bootstrap-removal test or recovery exercise was supplied or executed for this review. |
| Risks / unresolved questions | Local management is inherently exposed to the local host owner. Cloud management service/operator design is not selected. A recovery mechanism could become an always-on bypass if not restricted and audited. |
| Proposed acceptance criteria | Test that public ingress cannot reach restricted admin UI/API paths; verify individually attributable least-privilege accounts and MFA; verify bootstrap account removal after permanent access; confirm configuration-change audit/alerting; rehearse a restricted recovery route. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Engineering and Operations must propose and validate private admin paths and recovery procedures for selected local/cloud platforms; Security must approve them. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R09 — Account recovery and lifecycle

| Field | Record |
|---|---|
| Existing baseline | No automatic local/cloud identity linking or synchronization; matching email is not proof of identity. DEC-SEC003-07 and SEC-002 PO-SEC002-02 defer local bootstrap, ownership, recovery and uninstall UX. |
| SR-001 proposal | [Security proposal SEC-S9](security-review-proposal.md#sec-s9--account-recovery-and-lifecycle) proposes approved, auditable ownership verification; distinct user credential and administrator bootstrap recovery; and explicit owner policy for ownership transfer, loss of local recovery material, disablement and deletion. |
| Technical recommendation | Preserve the SEC-S9 security constraints and require recovery flows to state what authority/data is restored, session revocation effects and user consequences. Do not select or implement a Product Owner recovery option through this Security review. |
| Evidence considered | SEC-S9 in the SR-001 security proposal and the accepted no-sync identity boundary. No recovery-flow design, proofing evidence, bootstrap-recovery test or ownership-transfer process was supplied or executed for this review. |
| Risks / unresolved questions | Recovery may become a weaker authentication path. User recovery, local bootstrap and ownership UX remain deferred; no approved verification channel, proofing standard, operator role or deletion/disablement process exists. |
| Proposed acceptance criteria | Demonstrate that recovery uses approved ownership verification; cannot link local/cloud accounts or rely on matching email alone; distinguishes user recovery from admin bootstrap; revokes/handles sessions as documented; removes temporary recovery administrators after use; and records auditable actions. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Product Owner must decide local and user recovery/ownership UX; Security, Engineering and Operations must review the selected process and provide test evidence before use. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R10 — BFF security boundaries

| Field | Record |
|---|---|
| Existing baseline | DEC-SEC002-14 requires browser authentication through the Node.js BFF; DEC-SEC002-16 requires desktop authentication through its associated local Node.js BFF. Provider tokens remain server-side; direct SPA/native-to-Keycloak authentication is outside the accepted architecture. |
| SR-001 proposal | [Security proposal SEC-S10](security-review-proposal.md#sec-s10--bff-security-boundaries) proposes Authorization Code flow with state/nonce checks and PKCE where supported, callback validation, server-side sessions and browser CSRF controls. Desktop-to-BFF requires a separately authenticated installation-bound channel; browser cookies and Origin checks alone are not native-client authentication. |
| Technical recommendation | Preserve the BFF-mediated architecture and ensure provider tokens never reach browser or desktop applications. Do not enable protected routes until callback, session, CSRF and desktop-channel controls are implemented and reviewed. |
| Evidence considered | SEC-S10 in the SR-001 security proposal and DEC-SEC002-14/16. No OIDC callback, BFF session, CSRF defense or desktop channel is implemented; no related test evidence was supplied or executed for this review. |
| Risks / unresolved questions | BFF callback/session details, CSRF mechanism and desktop anti-replay/channel design are unimplemented. PKCE/library behavior and the selected client configuration require compatibility validation. |
| Proposed acceptance criteria | Verify Authorization Code flow, state/nonce and applicable PKCE; reject invalid callbacks; ensure provider tokens stay server-side; test browser CSRF controls and desktop installation-bound authentication/anti-replay independently; confirm no direct SPA/native identity flow. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Engineering and Security must approve the callback/session contract, CSRF controls and desktop channel before protected routes are enabled. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R11 — TLS, proxy and network security

| Field | Record |
|---|---|
| Existing baseline | Cloud public endpoints require secure transport; the public hostname/issuer and private BFF/database/admin paths must not permit direct-backend or cross-instance confusion. The cloud platform and proxy mode remain unselected. |
| SR-001 proposal | [Security proposal SEC-S11](security-review-proposal.md#sec-s11--tls-proxy-and-network-security) requires HTTPS for cloud public endpoints and verified TLS on cloud BFF/database backchannels; prefers proxy-to-Keycloak re-encryption where supported; requires forwarded-header overwrite and network controls preventing proxy bypass; fixes the public hostname/issuer; and keeps admin, management and database paths private while limiting public ingress to required OIDC/login paths. |
| Technical recommendation | Preserve the SEC-S11 boundaries. Evaluate TLS passthrough only with its operational requirements; plaintext proxy-to-backend requires explicit Security approval and documented compensating controls. Do not select a route before platform and trust-path review. |
| Evidence considered | SEC-S11 in the SR-001 security proposal and official Keycloak references cited there. No cloud platform, certificate service, network/backchannel route, proxy configuration or reachability test was supplied or executed for this review. |
| Risks / unresolved questions | Cloud platform, certificate service, proxy mode and private backchannel route remain unresolved. Incorrect forwarded-header trust or direct backend access can undermine hostname/issuer and access controls. |
| Proposed acceptance criteria | Verify stable HTTPS issuer/hostname; validate TLS on public and required backchannel paths; test forwarded-header handling and prove backend/proxy bypass is blocked; confirm admin, management and database paths are not public; verify only required OIDC/login paths are exposed. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Security, Engineering and Operations must review the selected platform, certificate handling, proxy mode, private routes and admin path before deployment. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R12 — Secrets and signing-key custody

| Field | Record |
|---|---|
| Existing baseline | Secrets must remain isolated per instance/environment and must not be exposed in source, images, logs or frontend bundles. No local/cloud secret facility or key-custody model is selected. |
| SR-001 proposal | [Security proposal SEC-S12](security-review-proposal.md#sec-s12--secrets-and-signing-key-custody) proposes an approved instance/environment-scoped secret facility, least-privilege access to secret references, protection of database/BFF/bootstrap/TLS/signing/backup-encryption material, and rehearsed per-instance rotation. It allows evaluating protected local file injection but requires reviewed cloud runtime secret handling; Docker Compose file secrets are not assumed to be encrypted secret-management storage. |
| Technical recommendation | Preserve the SEC-S12 prohibitions and instance-scoped access/rotation. Select local OS controls, cloud secret product, key custody and recovery only after Security/Operations review. Audit access without logging secret values. |
| Evidence considered | SEC-S12 in the SR-001 security proposal and the accepted local/cloud instance boundary. No local OS ACL assessment, cloud secret product, key-custody design, recovery test or rotation evidence was supplied or executed for this review. |
| Risks / unresolved questions | Secret facility, service access model, local backup-key recovery, cloud key custody and rotation procedures are unassessed. Misconfiguration may expose multiple credentials or identity domains. |
| Proposed acceptance criteria | Demonstrate secrets are absent from source, images, frontend bundles, command lines and logs; verify least-privilege, instance-scoped access; exercise per-instance credential/key rotation and recovery; verify audit records contain no values. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Security and Operations must approve local/cloud secret delivery, key custody, access audit, rotation and recovery before implementation. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R13 — Backup encryption and compromise response

| Field | Record |
|---|---|
| Existing baseline | Keycloak database and credentials are separate from AIOS application database roles. Backups must preserve local/cloud instance separation; realm export is not a full database backup. No backup destination, retention, recovery objective, key custody or restore drill is approved or available. |
| SR-001 proposal | [Security proposal SEC-S13](security-review-proposal.md#sec-s13--backup-encryption-and-compromise-response) proposes encrypted instance-specific backups; separate backup access and encryption-key custody from routine service credentials; integrity verification; restore only into a quarantined matching instance before validation; and a compromise response covering containment, evidence preservation, exposure assessment, secret rotation, appropriate session invalidation and communication of possible data loss. |
| Technical recommendation | Preserve the SEC-S13 controls. Do not treat realm export as a complete backup or restore across identity domains. Select destination, retention and recovery objectives only through Product Owner/Security/DBA/Operations review. |
| Evidence considered | SEC-S13 in the SR-001 security proposal and the accepted database/instance separation constraints. No backup system, encryption/key-custody process, integrity validation, restore drill or compromise exercise was supplied or executed for this review. |
| Risks / unresolved questions | Backup access or key compromise can expose or alter identity state. No backup destination, retention, recovery objective or key custody exists; a restore can confuse issuer/identity domains if not isolated and matched. |
| Proposed acceptance criteria | Verify instance-specific backup encryption and separated access/key custody; validate integrity; restore only to a quarantined matching instance and confirm issuer/identity domain; rehearse compromise containment and response without cross-instance restoration. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Product Owner must decide local backup destination/retention where applicable; Security, DBA and Operations must approve backup/key custody, recovery objectives and restore/compromise procedures. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R14 — Threat-model coverage and residual risk

| Field | Record |
|---|---|
| Existing baseline | The [SEC-003 threat model](../threat-model.md) already contains the required threat IDs; the SR-001 proposal does not add or renumber them. No deployed controls or threat-test evidence exists. |
| SR-001 proposal | [Security proposal SEC-S14](security-review-proposal.md#sec-s14--threat-model-changes-and-residual-risk) recommends treating realm administrator, PostgreSQL host/superuser, local OS administrator, secret-store administrator and backup operator as distinct trust principals where applicable; reviewing malicious/compromised dependency updates, untrusted local restore media, provider outage during token/key refresh and emergency recovery paths; and recording residual risk per topology. |
| Technical recommendation | Preserve existing threat IDs and document topology-specific residual risks. Include the proposed trust-principal distinctions and additional scenarios in the Security Owner's review; do not imply that a separate database on one shared PostgreSQL server protects against server-superuser or host compromise. |
| Evidence considered | SEC-S14 in the SR-001 security proposal and the existing SEC-003 threat model. No selected topology, trust-boundary implementation, restore-media validation, dependency-update control or outage/recovery exercise was supplied or executed for this review. |
| Risks / unresolved questions | Local host compromise and trusted cloud/platform administrator compromise remain high impact. Several mitigations depend on implementation evidence; topology-specific residual risks and any exception authority are not yet documented. |
| Proposed acceptance criteria | Review trust principals for the selected topology; assess the proposed dependency, restore-media, provider-outage and emergency-recovery scenarios without changing existing threat IDs; record residual risk and evidence per topology. Any resulting scenarios/tests remain unexecuted until implemented. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Continue the remaining Security review items. Security must review threat coverage against the selected deployment topology and record residual risks and evidence gaps before the Security gate can be considered complete. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

### SEC-R15 — Fail-closed requirements

| Field | Record |
|---|---|
| Existing baseline | Authentication and readiness must fail closed; no anonymous, development-identity, alternate-issuer or local/cloud fallback is permitted. |
| SR-001 proposal | [Security proposal SEC-S15](security-review-proposal.md#sec-s15--fail-closed-requirements) requires denial for invalid/untrusted issuer, client, audience, signature, algorithm, `kid`, time claims, discovery or TLS; unready status for missing/invalid secrets, insecure production hostname/proxy/TLS, broad callbacks, public management/database exposure, unsupported DB pairing or failed DB initialization; and no fallback during provider, database, recovery, monitoring or backup failure. Unapproved MFA/password/recovery policy must keep deployment outside production acceptance. |
| Technical recommendation | Preserve the SEC-S15 fail-closed behavior and do not introduce bypasses. Availability objectives and exception authority must be explicitly assigned; no silent defaults or alternate identity source are proposed. |
| Evidence considered | SEC-S15 in the SR-001 security proposal and existing SEC-002 fail-closed requirements. No deployed readiness/authentication behavior, fault-injection test or exception policy was supplied or executed for this review. |
| Risks / unresolved questions | Availability objectives and exception authority remain unassigned. Fail-closed behavior may make authentication unavailable during dependency outages, but availability must not be gained through an unapproved trust fallback. |
| Proposed acceptance criteria | Exercise denial for invalid issuer/client/audience/signature/algorithm/`kid`/time claims, malformed discovery and untrusted TLS; verify unready behavior for required configuration/database failures; test provider/database/recovery/monitoring/backup outages do not enable fallback or anonymous access; verify unapproved security policy blocks production acceptance. These are unexecuted criteria, not passed tests. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Outstanding dependencies | Security, Engineering and Operations must define and test fail-closed behavior for the selected topology. Availability objectives and exception authority remain unresolved. |
| Formal approval declaration | Reviewer confirmed this item is included in the previously selected full `SEC-SEC003-01` gate approval intent. |
| Approval record outcome | `SEC-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md) until the full gate's required topics and evidence have been reviewed. This item decision does not approve implementation, deployment or production enablement. |

## Security gate evidence status

The reviewer has supplied an `ACCEPT` disposition for SEC-R01 through SEC-R15 and confirmed each item is within the previously stated full-gate approval intent. Rationale was blank for SEC-R03 through SEC-R15; no rationale has been inferred. No implementation or test evidence was produced or claimed.

The full `SEC-SEC003-01` gate remains `PENDING` in the [approval register](../approval-register.md). In particular, its required privacy review is not separately documented in the SEC-S1–SEC-S15 proposal review, and selected policy values, topology-specific evidence and applicable implementation tests remain outstanding. This owner review does not authorize implementation, deployment or production enablement.

## Review progress

| Domain | Status | Completed items | Outstanding |
|---|---|---|---|
| Security | `BLOCKED_PENDING_EVIDENCE` | SEC-R01–SEC-R15 | Separately documented privacy review; selected-value/topology evidence; required tests; final gate outcome. |
| Engineering Architecture | `BLOCKED_PENDING_EVIDENCE` | ENG-R01–ENG-R06 | Version/configuration matrix, local lifecycle, cloud topology/edge and test evidence. |
| DBA | `BLOCKED_PENDING_EVIDENCE` | DBA-R01–DBA-R05 | Version/privilege evidence, hosting and backup/restore proof. |
| Operations | `BLOCKED_PENDING_EVIDENCE` | OPS-R01–OPS-R06 | Roles, support/monitoring/patch/backup policies, recovery evidence and targets. |
| Product Owner decision closure | `OWNER_REVIEW_COMPLETE_PENDING_INDEPENDENT_APPROVAL` | DEC-SEC003-01–DEC-SEC003-07 | Remaining PO decisions are explicitly deferred or candidate-only; specialist approvals remain pending. |

## Implementation boundary

This partial review is documentation only. No Keycloak, application, database, Compose, cloud or infrastructure component was changed. No implementation task is authorized.
