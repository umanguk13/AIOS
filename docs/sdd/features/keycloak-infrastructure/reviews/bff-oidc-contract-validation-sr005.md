# SEC-003 SR-005 — BFF/OIDC Contract and Test Plan

**Evidence ID:** AIOS-SEC-003-SR-005-BFF  
**Status:** Contract prepared; no authentication endpoint, client, or OIDC integration implemented or exercised.

## Boundary

Browser authentication is through a Node.js BFF; its confidential-client secret and provider access/refresh tokens remain server-side. The browser receives only a secure HTTP-only application session cookie. Desktop authentication uses the associated local Node.js BFF, but desktop shell, IPC/transport, local endpoint binding, session resumption, and logout details are not selected. Do not assume browser cookie protections apply identically to desktop.

The current API does not provide this flow: production authentication rejects requests; the development-only UUID header adapter is not OIDC. This contract does not authorize implementation.

## Contract requirements

| Stage | Required behavior | Failure behavior / evidence |
|---|---|---|
| Login initiation | Use configured exact issuer and client; generate cryptographically random, single-use `state` and `nonce`; create PKCE verifier/challenge using `S256`; bind transaction to pre-authentication session and exact callback. No user-controlled issuer or callback. | Reject absent/mismatched/replayed values; do not redirect to arbitrary URLs. |
| Callback | Accept only the configured callback method/path; compare and consume `state` once; bind to originating browser session; exchange code server-side with PKCE verifier and confidential client authentication. | Reject missing, expired, wrong-session, replayed state, code, or transaction; expose no code/token in URL logs or errors. |
| ID token / issuer | Pin issuer per installation/environment; validate TLS discovery metadata and exact `iss`; verify signature using issuer-bound JWKS, allowlisted algorithms and known `kid`; validate `aud`, `azp` where applicable, `exp`, `iat`, `nbf`, nonce, and expected token type/client. Cache keys by exact issuer and refresh safely on unknown `kid`. | Any invalid claim, key, signature, algorithm, issuer, audience, TLS, or discovery result denies login. Never fall back to another local/cloud issuer. |
| Principal and claims | Map immutable `(issuer, sub)` to AIOS internal ID. Do not key accounts by mutable email or duplicate business profile. Current Product Owner direction allows email only for the selected email login, with minimum account status/verification metadata; claim list must be explicit. | Missing/ambiguous mapping or unexpected claim denies access; no automatic linking by email. |
| Session and cookie | Store opaque session identifier and tokens server-side. Cookie: `Secure`, `HttpOnly`, narrow `Path`, appropriate `SameSite`, no broad `Domain`; set expiry/lifetime from an approved policy. Rotate ID after authentication/privilege change. | Missing, expired, revoked, or unavailable server session denies protected access. Never put tokens in browser storage, URL, frontend, or logs. |
| CSRF | Protect all state-changing cookie-authenticated requests using a reviewed synchronizer/double-submit design, origin checks, and same-site policy. Do not rely on `SameSite` alone. | Reject absent/invalid CSRF token and unexpected origin; safe methods must not mutate state. |
| Refresh / expiry / revocation | Refresh only on the server, serialize concurrent refreshes, validate returned token and issuer/audience, update server-side session atomically, and define logout/revocation behavior. Keep the approved absolute/idle session lifetime and clock skew explicit. | On provider error, refresh-token reuse/revocation, invalid response, expiry, or uncertain state, invalidate session and deny; do not use expired tokens or local/cloud fallback. |
| Logout / invalidation | POST logout with CSRF protection; invalidate local BFF session first; attempt provider revocation/end-session with exact redirect allowlist; clear cookie; invalidate sessions on account disablement/recovery as policy requires. | Provider outage does not restore the local session; report partial logout explicitly without leaking provider details or tokens. |
| Authorization | Derive principal only from validated server session; propagate a trusted internal identity/context to policy checks; deny when no identity or policy result is unavailable. Agents/actions do not bypass user authorization. High-impact autonomous actions require explicit approval. | Fail closed on missing identity/policy dependency; no dev-header behavior in production. |
| Audit / logging | Emit privacy-minimized login success/failure, session lifecycle, admin/security events and correlation IDs. Exclude codes, passwords, tokens, private keys, recovery codes, sensitive query values, messages/documents, and unnecessary profile fields. | Verify sinks and redaction with synthetic values; audit-write failure behavior must be explicit and approved. |

## Threat-aware contract test plan

Every test is `NOT_RUN`; a BFF/Keycloak integration does not currently exist.

| Test ID | Attack/failure case | Expected result | Status |
|---|---|---|---|
| SR005-BFF-001 | Wrong/replayed/missing state, nonce, or PKCE verifier; callback from different browser session | Reject callback; consume one-time state; no session/token created. | `NOT_RUN` |
| SR005-BFF-002 | Wrong issuer, audience, authorized party, algorithm, signature, `kid`, time claim, or TLS/discovery issuer | Reject authentication; no cross-instance or discovery fallback. | `NOT_RUN` |
| SR005-BFF-003 | JWKS rotation and unknown key ID | Refresh only configured issuer's JWKS under bounded cache rules; accept only valid current key; reject retired/foreign keys. | `NOT_RUN` |
| SR005-BFF-004 | Expired session/token, concurrent refresh, revoked refresh token, Keycloak outage | Invalidate or deny access; do not accept stale tokens; surface a controlled failure. | `NOT_RUN` |
| SR005-BFF-005 | CSRF request, hostile Origin, weak redirect, post-logout redirect injection | Reject request/redirect; state-changing operation is not performed. | `NOT_RUN` |
| SR005-BFF-006 | Session fixation, logout, account disablement, local session invalidation | Rotate session at authentication; clear cookie and invalidate server-side session; no replay. | `NOT_RUN` |
| SR005-BFF-007 | Unexpected profile claim or same email across independent issuers | Exclude unexpected attributes and do not auto-link; subject mapping is issuer-qualified. | `NOT_RUN` |
| SR005-BFF-008 | Token/authorization code/secret/sensitive query in logs or browser bundle | Synthetic markers are absent from logs, errors, URLs, frontend artifacts, and diagnostics. | `NOT_RUN` |
| SR005-BFF-009 | Policy service unavailable or agent attempts to bypass authorization/approval | Protected action denied; high-impact action awaits explicit approval. | `NOT_RUN` |

## Unresolved design decisions

Select and review the OIDC library, browser callback/cookie/CSRF scheme, claims and email verification/recovery behavior, token/session lifetimes, logout/revocation semantics, audit policy, and test harness. Desktop channel/session design is a separate open decision. No values are inferred from this contract.
