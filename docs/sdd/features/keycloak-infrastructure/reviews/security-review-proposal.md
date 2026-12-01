# SEC-003 Security Review Proposal

**Document ID:** AIOS-SEC-003-SR-SECURITY  
**Status:** Prepared for Security Owner review — proposal only; not approved  
**Review date:** 2026-11-25  
**Related feature:** [SEC-003 specification](../spec.md)  
**Decision baseline:** [SEC-003 decisions](../decisions.md), [Product Owner review](../product-owner-review.md), [SEC-002 accepted decisions](../../production-identity-authorization/decisions.md)

## Purpose and decision boundary

This document proposes controls for review by the designated Security Owner. It is not a Security Owner approval, does not select production policy values, and does not authorize implementation. As of its 2026-11-25 preparation, DEC-SEC003-01 was accepted only for one AIOS realm per independent Keycloak instance and reserving `master` for administration; cloud tenancy remained deferred. A later SR-002 Product Owner response selected tenant-per-realm for cloud, pending Security/Engineering validation. The Security Owner must approve controls and residual risk separately from Product Owner policy choices.

The accepted invariants remain: self-hosted Keycloak; independent local instances; a separate cloud instance; no automatic local/cloud identity linking or synchronization; browser and desktop authentication through their associated Node.js BFFs; server-side provider tokens; separate Keycloak database and credentials; and the existing AIOS stack.

## Security proposals for review

### SEC-S1 — Realm and client boundaries

- **Proposed policy:** Use the accepted one-AIOS-realm-per-instance baseline and reserve `master` for Keycloak administration. Use a confidential OIDC client for each BFF/environment with a unique secret. Do not provision a browser or desktop client with provider tokens or a secret. Do not use a realm boundary as a substitute for application authorization or a hard infrastructure boundary.
- **Alternatives:** Cloud tenant-per-realm or deployment-wide realm remain open under DEC-SEC003-01. A public SPA/native client is not proposed because it conflicts with the accepted BFF architecture.
- **Rationale / threats:** Keeps issuer/client configuration explicit and reduces accidental cross-instance trust; addresses TH-005, TH-006, TH-007, TH-011 and SEC-002 TH-016/018.
- **UX / implementation:** Users authenticate at the issuer associated with their installation. Engineering must provision exact realm/client identifiers and prevent frontend bundles from containing provider tokens.
- **Residual risk / approval:** Cloud tenant semantics and shared-realm administrative blast radius are unresolved. Security Owner approval required; Product Owner cloud-tenancy decision remains deferred.

### SEC-S2 — OIDC issuer, audience, JWKS and redirect validation

- **Proposed policy:** Load the expected issuer from trusted, instance-specific server configuration. Fetch discovery metadata only over verified TLS and require its issuer to exactly match the configured value. Validate signature against an explicit algorithm allowlist, key ID, expiry/not-before/issued-at constraints, state, nonce, token type, client and applicable audience/authorized-party claims. Key JWKS caches by exact issuer. Register exact per-environment callback and post-logout URIs; reject wildcard production redirects and caller-controlled return URLs.
- **Alternatives:** None is acceptable that weakens issuer pinning, allows dynamic issuer selection from request headers, or falls back to another environment. Local loopback URI allocation remains an Engineering choice requiring a bounded allowlist.
- **Rationale / threats:** Prevents malicious redirect, token substitution, host-header and issuer/audience confusion; addresses TH-005, TH-006, TH-007, TH-011 and TH-013.
- **UX / implementation:** Invalid or stale configuration must produce an explicit authentication failure, not a redirect to a guessed provider. BFF tests must exercise wrong issuer, audience, client, signature, key, nonce, expiry and hostile callback.
- **Residual risk / approval:** A compromised correctly trusted issuer or operator error remains material. Security Owner and Engineering Owner approval required. The exact accepted token profiles and clock-skew tolerance are not selected here.

### SEC-S3 — Signing-key lifecycle and rotation

- **Proposed policy:** Use Keycloak-managed realm signing keys, unique to every instance/environment. Restrict key administration and protect database, volume and backup confidentiality. Rehearse a rotation with the BFF/JWKS cache; publish/observe the new verification key before retiring the old one, with overlap limited to an explicitly approved token-validity and cache window. On suspected private-key compromise, initiate incident response and forced reauthentication/revocation as supported.
- **Alternatives:** Any external/HSM-backed key custody or custom rotation automation requires separate compatibility and recovery evidence; no key export or reuse across instances is proposed.
- **Rationale / threats:** Limits forged-token impact and reduces outage risk during planned rollover; addresses TH-004, TH-007, TH-010 and TH-015.
- **UX / implementation:** Routine rotation should not require user action when overlap works; compromise may require sign-in again. Track key IDs, custody, recovery and BFF cache behavior without logging key material.
- **Residual risk / approval:** Valid tokens may remain usable until expiry or revocation takes effect. No algorithm, interval, overlap duration or recovery objective is set. Security Owner approval required.

### SEC-S4 — MFA and passkey policy

- **Proposed policy:** Require MFA for every human Keycloak administrator. Prefer phishing-resistant WebAuthn/passkeys where the managed device and recovery path support them; permit a reviewed second factor as a bounded fallback, not an unreviewed permanent bypass. For end users, require a Product Owner decision between mandatory MFA for all accounts, risk-based/step-up MFA for sensitive operations, or optional enrollment. The proposal favors step-up protection for sensitive account/security changes while gathering evidence for any universal requirement.
- **Alternatives:** Passkey-only administration; passkey plus a separate approved fallback; or mandatory MFA using an approved authenticator for all users. Do not treat email access alone as a second factor.
- **Rationale / threats:** Admin compromise can change clients, redirects and authentication policy; stronger admin assurance reduces impact (TH-001, TH-011, TH-014). User-wide requirements affect access, support and recovery and need Product Owner input.
- **UX / implementation:** Explain enrollment, device replacement, backup factors and recovery before rollout. Test the actual selected Keycloak release and supported authenticators. Do not activate a production flow until recovery is proven.
- **Residual risk / approval:** Passkey device availability, authenticator compatibility and recovery UX have not been tested. Security Owner must propose assurance and approved fallback; Product Owner must decide user-facing requirements. No MFA requirement or factor is approved by this proposal.

### SEC-S5 — Password policy

- **Proposed policy:** Prefer passkeys where feasible. If passwords remain enabled, use Keycloak-supported password controls selected by the Security Owner, review password reuse/compromised-password screening capability for the selected release, and avoid inventing numeric length, composition or rotation values in this document. Reset only through an approved recovery flow.
- **Alternatives:** Password plus approved MFA; passkey-first with password fallback; or passwordless for accounts whose recovery and device lifecycle are explicitly supported.
- **Rationale / threats:** Reduces reliance on a single memorized secret while avoiding unreviewed friction or recovery weakness; addresses TH-001, TH-014 and TH-008.
- **UX / implementation:** The login and recovery experience must clearly distinguish password reset from account takeover recovery. Password validation and error messages must not disclose account existence.
- **Residual risk / approval:** No approved values, password screening service, account recovery proofing or user research is available. Security Owner proposes controls; Product Owner decides acceptable user policy.

### SEC-S6 — Brute-force defense and lockout

- **Proposed policy:** Enable and test Keycloak's supported brute-force protections, combine them with edge-level request controls where available, alert on repeated failures, and use a temporary/recoverable lockout design that does not create an indefinite unaudited denial-of-service mechanism. Set thresholds, durations and reset behavior only after Security/Operations review.
- **Alternatives:** Temporary lockout, progressive delay/lockout, or challenge/rate-limit-based controls; compare them using abuse testing and legitimate-user recovery needs.
- **Rationale / threats:** Reduces credential guessing and abuse while limiting intentional lockout attacks; addresses TH-001, TH-009 and TH-014.
- **UX / implementation:** Provide a safe recovery route and privacy-minimized error. Ensure monitoring distinguishes attack signals without leaking credentials.
- **Residual risk / approval:** No numeric thresholds, challenge provider, rate limit or recovery target has evidence. Security Owner approval required; Operations owns alerting and response.

### SEC-S7 — Session, token and logout policy

- **Proposed policy:** Use the Node.js BFF as the browser session boundary and associated local BFF as the desktop session boundary. Keep access/refresh tokens server-side; issue only opaque, secure server-managed session handles. Invalidate the BFF session on logout, expiry or detected compromise and invoke the supported Keycloak logout/revocation behavior. No local/cloud fallback.
- **Alternatives:** Session idle/maximum durations, reauthentication frequency and provider-session lifetime are policy choices; do not copy undocumented defaults into a production commitment.
- **Rationale / threats:** Limits token exposure and stale-session use; addresses TH-004, TH-006, TH-009 and SEC-002 TH-017, TH-019, TH-023/024.
- **UX / implementation:** Logout and expiry must be predictable on browser and desktop. Browser CSRF protection and desktop per-install anti-replay request proof remain distinct requirements.
- **Residual risk / approval:** Exact lifetime, revocation latency, cookie scope/SameSite, CSRF design and desktop resume mechanism remain unapproved. Security and Engineering approval required.

### SEC-S8 — Administrator access and privilege separation

- **Proposed policy:** Keep `master` for administration; use individually attributable administrator identities, least privilege and MFA. Restrict admin UI/API and management interfaces to an approved private management path. Do not rely on a separate admin hostname alone: enforce admin API path restrictions at the proxy/network boundary. Remove temporary bootstrap accounts after permanent administrative access is verified; record and alert on administrative/configuration changes.
- **Alternatives:** Private VPN/network access or a controlled administrative gateway; select only after platform and operator review. No shared administrator account.
- **Rationale / threats:** Reduces the attack surface and increases accountability; addresses TH-001, TH-005, TH-011 and TH-013.
- **UX / implementation:** Administrative access may require a separate network/session and step-up authentication. Maintain a rehearsed, auditable recovery route that is not an always-on backdoor.
- **Residual risk / approval:** Local management is inherently exposed to the local host owner; cloud management service/operator design is not selected. Security, Engineering and Operations approval required.

### SEC-S9 — Account recovery and lifecycle

- **Proposed policy:** Recovery must verify control/ownership through an approved, auditable process; it must not auto-link local and cloud identities or use matching email as proof. Separate user credential recovery from administrator bootstrap recovery. Require explicit owner policy for local ownership transfer, loss of local recovery material, disablement and deletion.
- **Alternatives:** Self-service recovery with an approved verification channel; local owner-mediated recovery; or a temporary, operator-assisted recovery process. Product Owner selects user and local-installation experience after threat review.
- **Rationale / threats:** Prevents recovery from becoming a weaker authentication path and preserves identity isolation; addresses TH-001, TH-007 and TH-014.
- **UX / implementation:** Document what data/authority is restored, whether other sessions are revoked, and the expected user consequence. A temporary admin created for recovery must be removed after use.
- **Residual risk / approval:** The account recovery, local bootstrap and ownership UX remain deferred under DEC-SEC003-07 and SEC-002 PO-SEC002-02. Security Owner and Product Owner review required.

### SEC-S10 — BFF security boundaries

- **Proposed policy:** Browser and desktop applications never receive provider tokens. The BFF uses Authorization Code flow, state/nonce checks and PKCE where supported by the selected library/client configuration, validates callbacks, maintains server-side sessions and applies browser CSRF controls. Desktop-to-BFF uses a separately authenticated installation-bound channel; browser cookies and Origin checks alone are not native-client authentication.
- **Alternatives:** No direct SPA/native-to-Keycloak flow is proposed because it would reopen accepted SEC-002 decisions.
- **Rationale / threats:** Keeps provider credentials and session policy on the server and blocks confused-provider/session boundaries; addresses TH-005/006/008 and SEC-002 TH-017/019–025.
- **UX / implementation:** Browser login redirects to the configured issuer; desktop sign-in is mediated by its local BFF. Keycloak callbacks and desktop channel implementation are not part of this proposal task.
- **Residual risk / approval:** No OIDC callback, BFF session, CSRF or desktop channel is implemented. Security and Engineering approval required before any protected route is enabled.

### SEC-S11 — TLS, proxy and network security

- **Proposed policy:** Require HTTPS for cloud public endpoints and verified TLS on cloud BFF/database backchannels. Prefer proxy-to-Keycloak re-encryption when supported by the chosen platform; the proxy must overwrite forwarded headers, and network policy must prevent clients bypassing the proxy. Use a fixed public hostname/issuer. Keep admin, management and database paths private; permit only required OIDC/login paths at public ingress.
- **Alternatives:** TLS passthrough may be evaluated where its operational requirements are met. Edge termination with plaintext backend needs explicit Security approval and documented compensating controls. An internal second proxy for private BFF access requires additional trust-path analysis.
- **Rationale / threats:** Official Keycloak guidance warns that proxy-header trust and direct backend access affect security; fixed hostnames avoid host-derived URLs. Addresses TH-005, TH-006 and TH-013.
- **UX / implementation:** Users see one stable HTTPS issuer. Admin access uses a separate restricted path, not an assumed separate hostname-only boundary.
- **Residual risk / approval:** Cloud platform, certificate service, network and backchannel route are unresolved. Security, Engineering and Operations approval required.

### SEC-S12 — Secrets and signing-key custody

- **Proposed policy:** Use an approved instance/environment-scoped secret facility; give each service access only to required secret references. Store no credentials in source, images, frontend bundles, command lines or logs. Protect DB, BFF, bootstrap, TLS, signing-key and backup-encryption material; rotate each through a rehearsed per-instance procedure.
- **Alternatives:** Local protected file-based secret injection may be evaluated for single-user installs; cloud must use a reviewed runtime secret facility. Do not assume Docker Compose file secrets are encrypted secret-management storage.
- **Rationale / threats:** Limits exposure and blast radius; addresses TH-002, TH-004, TH-008 and TH-010.
- **UX / implementation:** Local secret setup and backup key recovery must be usable without silently uploading identity material. Audit access without logging values.
- **Residual risk / approval:** Local OS ACLs, cloud secret product, key custody and recovery have not been assessed. Security and Operations approval required.

### SEC-S13 — Backup encryption and compromise response

- **Proposed policy:** Encrypt instance-specific backups, separate backup access and encryption-key custody from routine service credentials, verify integrity, and restore only into a quarantined matching instance before validation. Treat realm export as supplementary, not a full database backup. On compromise, contain access, preserve evidence, assess DB/client/admin/signing-key exposure, rotate impacted secrets, invalidate affected sessions as appropriate, and communicate possible data loss.
- **Alternatives:** Local owner-controlled backup destination; separately approved cloud backup/PITR; or no remote local backup. Retention and destinations require Product Owner decision.
- **Rationale / threats:** Limits disclosure/tampering and prevents cross-instance restoration; addresses TH-002, TH-004, TH-007 and TH-010/015.
- **UX / implementation:** Recovery must preserve the correct issuer and identity domain and must not silently transfer local accounts to cloud.
- **Residual risk / approval:** No backup system, retention, recovery objective, key custody or restore drill exists. Security, DBA and Operations approval required.

### SEC-S14 — Threat-model changes and residual risk

The existing [SEC-003 threat model](../threat-model.md) already identifies the required compromise, redirect, issuer, instance-separation, secret, outage, backup, configuration and patch risks. This proposal does not add or renumber threat IDs. Proposed review refinements are:

- Treat a realm administrator, a PostgreSQL host/superuser, a local OS administrator, a secret-store administrator and a backup operator as distinct trust principals where the deployment permits.
- Include malicious or compromised dependency updates, untrusted local restore media, provider outage during token/key refresh, and emergency recovery paths in the Security Owner's review.
- Record residual risk per chosen topology; a separate database on one shared PostgreSQL server does not protect against its server superuser or host compromise.

**Residual risk:** Local host compromise and trusted cloud/platform administrator compromise remain high impact. Several mitigations depend on implementation evidence not currently available. All Security approvals remain pending.

### SEC-S15 — Fail-closed requirements

- Unknown/wrong issuer, client, audience, signature, algorithm, `kid`, invalid time claims, malformed discovery, untrusted TLS, or unavailable required metadata must deny authentication.
- Missing/invalid secrets, insecure production hostname/proxy/TLS, broad callback, public management/database exposure, unsupported DB pairing, or failed DB initialization must keep the instance unready.
- Provider, DB, recovery, monitoring or backup failure must not trigger anonymous access, a development identity, a different issuer, or local/cloud fallback.
- An unapproved MFA/password/recovery policy must keep the deployment outside production acceptance; do not silently substitute a default.

**Rationale / threats:** Addresses TH-005–013 and the SEC-002 fail-closed requirements.  
**User/implementation impact:** Login may be unavailable during a dependency outage; return a safe error and an operational signal.  
**Residual risk / approval:** Availability objectives and exception authority are unassigned. Security Owner must explicitly approve any exception; no bypass is proposed.

## Evidence and references

Repository sources are the authoritative project constraints: [SEC-003 specification](../spec.md), [plan](../plan.md), [threat model](../threat-model.md), [acceptance tests](../acceptance-tests.md), [approval register](../approval-register.md), and [SEC-002 decisions](../../production-identity-authorization/decisions.md).

Official references accessed 2026-11-25. Keycloak documentation is rolling/current; verify against the exact release before implementation:

- [Keycloak production configuration](https://www.keycloak.org/server/configuration-production)
- [Keycloak OIDC endpoints and discovery](https://www.keycloak.org/securing-apps/oidc-layers)
- [Keycloak hostname configuration](https://www.keycloak.org/server/hostname)
- [Keycloak reverse proxy](https://www.keycloak.org/server/reverseproxy)
- [Keycloak bootstrap and admin recovery](https://www.keycloak.org/server/bootstrap-admin-recovery)
- [Keycloak admin guide](https://www.keycloak.org/docs/latest/server_admin/)
- [Docker Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/)

## Required Security Owner response

Review each SEC-S1 through SEC-S15; identify accepted controls, required changes, evidence/tests, residual risks, and any values needing Product Owner choice. Record approval only in the existing [approval register](../approval-register.md) after the responsible Security Owner explicitly approves. This proposal itself changes no approval status.
