# Approval Register — Production Identity and Trusted Authorization

**Register ID:** AIOS-APPROVAL-SEC-002  
**Related specification:** [AIOS-SPEC-SEC-002](spec.md)  
**Decision date:** 2026-11-24  
**Status:** Product Owner decisions recorded; specialist approvals pending

## Product Owner decisions

| Decision | Recorded decision | Status / boundary |
|---|---|---|
| Identity provider and hosting | Keycloak, self-hosted, is the primary AIOS identity provider. | Accepted by Product Owner on 2026-11-24. This is not Security, Engineering, or Operations approval of a deployment. |
| Local deployment topology | Every local AIOS installation has its own independent Keycloak instance. | Accepted by Product Owner on 2026-11-24. |
| Cloud deployment topology | Cloud AIOS uses a separate Keycloak instance. | Accepted by Product Owner on 2026-11-24. |
| Account boundaries | No automatic account linking or identity synchronization between local installations and cloud. | Accepted by Product Owner on 2026-11-24. Optional external identity federation may be considered later; it is not approved or in current scope. |
| Browser authentication | Node.js BFF, secure HTTP-only cookies, server-managed sessions, server-side provider-token handling, and CSRF protection. | Accepted by Product Owner on 2026-11-24. Concrete cookie, CSRF, session, logout and token policies require Security/Engineering approval. |
| Desktop authentication | Desktop clients authenticate through their associated local Node.js BFF; it is the authentication and application-session boundary. Keycloak tokens remain server-side and are not exposed to desktop application code. | Accepted as DEC-SEC002-16 on 2026-11-24. Security/Engineering validation of the desktop channel, local endpoint, request/origin/CSRF controls, session lifecycle and recovery remains pending. |

These are the confirmed Product Owner decisions supplied for this documentation update. They do not constitute a security assessment, implementation authorization, operational readiness approval, or production launch approval.

## Remaining Product Owner decisions

| Approval ID | Decision needed | Blocking effect |
|---|---|---|
| PO-SEC002-01 | Desktop shell/platform and user-facing sign-in/resume experience. | Does not reopen the accepted local-BFF boundary; exact shell and user/session UX remain undecided. |
| PO-SEC002-02 | Account recovery, local administrator/bootstrap lifecycle, and local instance ownership UX. | No user-facing production account lifecycle completion. |
| PO-SEC002-03 | Whether local/cloud application data is ever synchronized (identity synchronization remains prohibited unless separately reconsidered and approved). | No local/cloud data sync implementation. |
| PO-SEC002-04 | User-visible session duration/re-authentication policy and approval UX scope. | Exact session UX and approval behavior remain unfinalized. |

## Specialist approval gates

| Approval ID | Approver role | Required review and evidence | Status |
|---|---|---|---|
| SEC-SEC002-01 | Security Owner | Keycloak threat model, OIDC client/realm separation, issuer/audience/signature validation, key rotation, account recovery, brute-force/MFA policy, admin hardening, incident response, and provider outage/fail-closed behavior. | PENDING |
| SEC-SEC002-02 | Security Owner | BFF threat review: cookie `Secure`/`HttpOnly`/`SameSite`/path/domain, CSRF pattern and origin checks, session fixation/rotation, XSS impact, logout/revocation, token storage, and browser error behavior. | PENDING |
| SEC-SEC002-03 | Security Owner | Desktop BFF threat review: unauthorized local processes, malicious website access, loopback binding/Host validation/DNS rebinding, native request authentication and anti-replay, session theft, token secrecy, restart/recovery, logout/revocation, and local/cloud isolation. Confirm browser cookie assumptions are not applied blindly to desktop channels. | PENDING |
| ENG-SEC002-01 | Engineering Owner | Node BFF integration design, Angular route/callback handling, issuer-specific principal namespace, local/cloud endpoint selection, reverse proxy and cookie scope, session-store reliability, and provider upgrade compatibility. | PENDING |
| ENG-SEC002-02 | Engineering Owner | Keycloak OIDC client definitions, separate redirect URI allowlists for each deployment, configuration/version pinning, startup/readiness behavior and test strategy. | PENDING |
| ENG-SEC002-03 | Engineering Owner | Select and document a desktop shell-independent design, then validate the selected shell's authenticated local IPC/transport, per-install pairing, endpoint binding, origin/CSRF behavior, BFF session establishment/resume, secure storage, and logout/recovery. Record the desktop shell technology as an open Product Owner/Engineering choice until approved. | PENDING |
| DBA-SEC002-01 | DBA | Separate Keycloak database/schema and restricted Keycloak DB role; backup privileges; separation from AIOS application roles; retention and restore test evidence. | PENDING |
| DBA-SEC002-02 | DBA | AIOS runtime/migration/test role separation and restricted-role PostgreSQL integration tests. Current restricted `aios` role remains unverified; administrator-role test results are not a substitute. | PENDING |
| OPS-SEC002-01 | Operations | Local and cloud deployment/runbooks, TLS/hostname/proxy, secret delivery, image/version pinning, patch cadence, monitoring/alerts, capacity and availability objectives, and incident response. | PENDING |
| OPS-SEC002-02 | Operations | Encrypted off-host backups for each independent Keycloak instance, configuration/key-material inventory, restore drills, and approved RPO/RTO. Local and cloud backups must remain separate absent an approved change. | PENDING |
| OPS-SEC002-03 | Operations + Security Owner | Production enablement gates for protected routes, policy/grant provisioning, approvals, audit, database roles, service identity, agents and adapters. | PENDING |

## Approval rules

- Approval is role-specific. Product Owner decisions cannot stand in for Security, Engineering, DBA or Operations approval.
- Record approver identity/role, date, scope, evidence links, exceptions and residual risks before changing a `PENDING` status.
- Do not infer approval from this register's existence or from a successful local development test.
- Implementation planning remains gated by Product Owner review of this updated documentation and closure of required specialist design approvals.
- Production protected routes and agent/external-action execution remain disabled until all applicable acceptance tests and release gates pass.

## Unresolved risks and dependencies

- **Security:** Keycloak realm/client topology, supported release stream, administrator protection, MFA/brute-force/account recovery posture, key rotation, OIDC claim validation, browser BFF cookie scope, desktop-origin/request-auth controls, CSRF, local endpoint exposure, session theft/revocation, logout behavior and incident runbooks need review.
- **Engineering:** Node BFF callback/state/nonce/PKCE handling, server-side token/session store, browser and desktop session rotation/expiry, refresh/revocation, Angular callback behavior, desktop shell, authenticated IPC/transport, per-install pairing, endpoint binding, secure restart/recovery, reverse-proxy headers, local/cloud issuer allowlists and local instance bootstrap must be designed and tested.
- **DBA:** Keycloak requires its own least-privilege database boundary; it must not reuse AIOS API credentials. AIOS `aios` runtime and migration-role verification remains outstanding; prior integration runs as `postgres` do not prove least privilege.
- **Operations:** Every independent local Keycloak instance adds separate patching, secret management, health monitoring, backup, restore and recovery duties. Cloud availability/HA, per-instance RPO/RTO, key/config backup and restore drills are not approved or verified.
- **Product Owner:** Desktop-to-local-BFF architecture is accepted; desktop shell/platform and sign-in/resume UX remain open. Account recovery and local instance ownership UX require decisions. No automatic account linking or identity sync is approved; broader application-data sync/locality remains separate. External federation is future optional scope.
- **Testing:** Existing repository tests do not exercise Keycloak, BFF cookies, CSRF, instance isolation or provider-token secrecy. Required Keycloak test instances and database roles must be provisioned by authorized owners; none were provisioned by this documentation change.
