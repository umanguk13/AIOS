# Technical Plan — Production Identity and Trusted Authorization

**Plan ID:** AIOS-PLAN-SEC-002  
**Status:** Draft; pending Product Owner and Security Owner approval  
**Related specification:** [AIOS-SPEC-SEC-002](spec.md)

## Design and boundaries

### Current architecture

```mermaid
flowchart LR
  Client -->|development header only when explicitly enabled| DevAuth[DevelopmentHeaderAuthenticationService]
  Client -->|all other cases| RejectAuth[RejectingAuthenticationService]
  DevAuth --> Middleware[Express authentication middleware]
  Middleware --> Context[Request user context]
  Middleware --> Registry[Opaque trusted auth-context registry]
  Registry --> Principal[Active User principal resolver]
  Principal --> Policy[Internal trusted authorization composition]
  Policy --> DB[(PostgreSQL policy/grant/approval/audit)]
  API[Node API] -->|shared bearer token; configuration-dependent for inference| Python[Python AI engine]
  API -.->|no production identity/policy wiring| Agent[Internal agent/execution services]
```

The current diagram describes repository evidence, not a deployment guarantee. Authentication middleware is mounted globally, but route/resource enforcement remains route- and service-specific. Authorization composition is exposed internally through application locals and is not the production route/agent authorization layer. The Python service currently authenticates selected service requests with a shared bearer token; user IDs in request data do not establish principal identity.

## Desktop-to-local-BFF session sequence (proposed)

The sequence specifies required trust properties, not a selected desktop shell, IPC library, port, or credential-storage technology. Those choices require Engineering and Security approval.

```mermaid
sequenceDiagram
  actor U as User
  participant D as Desktop client
  participant L as OS-protected local channel (mechanism TBD)
  participant B as Associated local Node BFF
  participant A as Approved sign-in surface (TBD)
  participant K as This installation's Keycloak
  participant S as Local server session store
  D->>L: Connect using approved per-install client proof
  L->>B: Authenticated local request
  B->>B: Verify local endpoint, installation binding, request proof and replay state
  alt Existing resumable session
    B->>S: Validate server session and installation binding
    S-->>B: Active session or reject
    B-->>L: Session status; no provider token
    L-->>D: Minimal session status
  else New or expired session
    D->>B: Start approved sign-in flow over authenticated channel
    B-->>D: One-time sign-in challenge; no provider token
    D->>A: Continue approved interactive identity flow
    A->>K: Authenticate against this local instance
    K-->>A: One-time authentication result
    A->>B: Return result through approved callback binding
    B->>K: Validate/exchange result server-to-server
    K-->>B: Verified issuer-bound identity and provider tokens
    B->>B: Validate identity and resolve this installation's principal
    B->>S: Create/rotate server-managed application session
    B-->>L: Session established; no provider token
    L-->>D: Minimal success or typed failure
  end
  D->>B: Protected request with authenticated channel/session proof
  B->>B: Validate request authentication, expiry, anti-replay and authorization
  B-->>D: Protected response or explicit denial
  D->>B: Logout over authenticated channel
  B->>S: Revoke BFF session and provider credentials where supported
  B-->>D: Logout result; client clears local session handle
  Note over D,B: Exact session handle and restart-resume storage remain open
  Note over B,K: Provider tokens never enter desktop application code
```

### Proposed architecture

```mermaid
flowchart LR
  subgraph Local["Each independent local AIOS installation"]
    BrowserLocal[Angular browser] -->|Opaque Secure HttpOnly cookie| BffLocal[Node.js BFF]
    DesktopLocal[Desktop client] -->|Authenticated per-install local channel; mechanism pending| BffLocal
    BffLocal <-->|OIDC code exchange; tokens server-side| KeycloakLocal[Local Keycloak instance]
    BffLocal --> SessionLocal[Local server session store]
    SessionLocal --> PrincipalLocal[Local canonical principal]
  end
  subgraph Cloud["Cloud AIOS deployment"]
    BrowserCloud[Angular browser] -->|Opaque Secure HttpOnly cookie| BffCloud[Node.js BFF]
    BffCloud <-->|OIDC code exchange; tokens server-side| KeycloakCloud[Separate cloud Keycloak instance]
    BffCloud --> SessionCloud[Cloud server session store]
    SessionCloud --> PrincipalCloud[Cloud canonical principal]
  end
  PrincipalLocal --> Resource[Trusted resource and owner resolver]
  PrincipalCloud --> Resource
  Resource --> Policy[Policy and grant evaluator]
  Policy --> Approval[Separate approval service]
  Policy --> Audit[Append-only audit sink]
  Approval --> Audit
  Policy -->|fresh allow only| SideEffect[Protected route or execution boundary]
  Approval -->|exact approved use; revalidate| SideEffect
  BffLocal -->|workload identity, audience-bound envelope| Python[Python AI engine]
  BffCloud -->|workload identity, audience-bound envelope| Python
  Ops[Authorized administrators] -->|separate admin authority| Policy
  DBA[Migration operator] -->|DDL role, controlled run| DB[(PostgreSQL)]
  Runtime[Runtime role] -->|approved DML only| DB
  Policy --> DB
  Approval --> DB
  Audit --> DB
```

There is deliberately no account-linking or identity-synchronization edge between local and cloud Keycloak instances. `iss` plus `sub` must remain distinct namespaces. Shared application components shown above are logical boundaries; actual local/cloud service and database placement requires Operations approval.

The desktop-to-local-BFF architecture is accepted by the Product Owner, but the desktop shell and exact IPC/transport are not selected. Browser and native-client request paths must have distinct, explicit trust controls; do not model browser cookie attributes or Origin checks as sufficient authentication for the desktop channel.

### Trust-boundary rules

1. Keycloak proves an external identity; the Node BFF performs the authorization-code exchange and maps it to an active internal principal. No request-body owner or arbitrary header is an identity source.
2. The principal is not the resource owner by assumption. Resolve each resource from authoritative storage and validate lifecycle and parent ownership.
3. Authorization requires current policy plus a matching grant. The permission requested by an agent/tool is untrusted input.
4. Approval grants no permission. Check current authorization and exact approval immediately before side effects.
5. Audit failure blocks actions whose acceptance policy requires audit.
6. Python and each external adapter authenticate as services, not users; service identity alone conveys only its service scope.
7. Database credentials are separated by runtime, migration, ownership and isolated test-administration responsibilities.
8. The browser receives only an opaque secure session cookie; Keycloak tokens stay server-side. State-changing browser requests pass the approved CSRF and origin checks.
9. Each local install and the cloud deployment has an independent Keycloak instance and principal namespace. No implicit linking, merge or identity sync is permitted.
10. A desktop client authenticates only to its associated local BFF over a reviewed, authenticated per-install channel. Loopback reachability is not client authentication; the BFF validates endpoint/Host boundaries and browser origins separately, and does not accept desktop Origin as proof.
11. Desktop session recovery uses only a Security/Engineering-approved OS-protected resume mechanism or renewed authentication. Provider tokens remain server-side; logout, expiry and revocation invalidate the BFF session and desktop-side handles.

## Identity and session sequence

```mermaid
sequenceDiagram
  actor U as User
  participant B as Angular browser
  participant N as Node BFF
  participant K as Deployment's Keycloak
  participant S as Server session store
  participant P as Principal resolver
  U->>B: Start sign-in
  B->>N: Begin login
  N->>S: Create state, nonce and PKCE verifier
  N-->>B: Redirect to Keycloak; bind state in server session
  B->>K: Authorization Code request
  K->>U: Authenticate user
  K-->>B: Redirect with one-time authorization code
  B->>N: Callback with code and state
  N->>S: Validate state and retrieve PKCE verifier
  N->>K: Exchange code server-to-server
  K-->>N: Tokens and issuer-bound identity
  N->>N: Validate issuer, audience, signature, time and nonce
  N->>P: Resolve issuer + subject in this instance namespace
  P-->>N: Active canonical principal or deny
  N->>S: Store provider tokens; create/rotate opaque app session
  N-->>B: Set Secure, HttpOnly session cookie; no provider token
  B->>N: API request with cookie
  N->>S: Validate session; check CSRF/origin on state-changing request
  S-->>N: Active session or reject
  Note over N,K: Provider tokens are never exposed to browser JavaScript
  Note over N,S: Invalid callback, unavailable Keycloak, disabled user or ambiguous mapping fails closed
```

## Trusted principal resolution sequence

```mermaid
sequenceDiagram
  participant C as Angular browser
  participant M as Node BFF
  participant I as Keycloak/session adapter
  participant P as Principal/account resolver
  participant R as Resource resolver
  participant A as Authorization evaluator
  C->>M: Protected request + opaque session cookie
  M->>M: Validate CSRF/origin for state-changing requests
  M->>I: Validate server session and refresh provider token if needed
  I-->>M: Active server session and provider identity, or error
  M->>P: Resolve trusted identity context
  P-->>M: Canonical active principal
  M->>R: Resolve requested canonical resource
  R-->>M: Owner/scope/lifecycle/version, or unknown
  M->>A: Evaluate using server-held context and resource snapshot
  A-->>M: ALLOW / DENY / REQUIRES_APPROVAL / INDETERMINATE
  M-->>C: Continue only on ALLOW; otherwise safe denial/challenge
```

## Authorization decision flow

```mermaid
flowchart TD
  Start[Protected access or action] --> Auth{Verified session and active principal?}
  Auth -->|No / uncertain| Deny[DENY or INDETERMINATE; no protected access]
  Auth -->|Yes| Resolve{Resource exists, owner/scope/lifecycle resolved?}
  Resolve -->|No / uncertain| Deny
  Resolve -->|Yes| Inputs{Policy, grants and required audit available?}
  Inputs -->|No / timeout| Indeterminate[INDETERMINATE; alert as configured]
  Inputs -->|Yes| ExplicitDeny{Matching explicit DENY?}
  ExplicitDeny -->|Yes| Deny
  ExplicitDeny -->|No| Policy{Matching active ALLOW policy?}
  Policy -->|No| Deny
  Policy -->|Yes| Grant{Matching unexpired, unrevoked grant?}
  Grant -->|No| Deny
  Grant -->|Yes| Approval{Policy requires approval?}
  Approval -->|Yes| Required[REQUIRES_APPROVAL; no execution]
  Approval -->|No| Audit{Decision audit persisted?}
  Audit -->|No| Indeterminate
  Audit -->|Yes| Allow[ALLOW for this exact evaluated request only]
```

## Approval lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING: authorized action requires approval
  PENDING --> APPROVED: eligible independent approver, exact binding
  PENDING --> REJECTED: eligible independent approver
  PENDING --> CANCELLED: requester or authorized administrator
  PENDING --> EXPIRED: expiry reached
  APPROVED --> REVOKED: authorized revocation or invalidating change
  APPROVED --> USED: one intended action after fresh revalidation
  APPROVED --> EXPIRED: expiry reached before use
  REJECTED --> [*]
  CANCELLED --> [*]
  EXPIRED --> [*]
  REVOKED --> [*]
  USED --> [*]
  note right of APPROVED
    Approval does not create a grant.
    Any action/resource/version mismatch
    or current-policy failure denies use.
  end note
```

The current schema uses PENDING/APPROVED/REJECTED/EXPIRED/CANCELLED and agent-execution linkage. `REVOKED`/`USED` are proposed lifecycle concepts; whether they require state or separate use/revocation records must be decided during implementation design and migration review. Do not silently modify existing models.

## Database role architecture

```mermaid
flowchart TB
  Provisioner[Authorized DBA / infrastructure provisioning] -->|creates roles, DB, schema grants| Owner[aios_schema_owner NOLOGIN candidate]
  Provisioner -->|separate DB and restricted role per Keycloak instance| KDB[(Keycloak PostgreSQL)]
  Keycloak[Keycloak instance] -->|its own DB role only| KDB
  Owner -->|owns schema/objects; no app login| Schema[(AIOS schema)]
  Migrator[aios_migrator candidate] -->|controlled migration DDL or SET ROLE, approved only| Schema
  Runtime[aios runtime candidate] -->|minimum required SELECT/INSERT/UPDATE/DELETE and sequence use| Schema
  TestAdmin[Isolated test DB administrator] -->|creates disposable DB/schema; never production runtime| TestDB[(aios_test)]
  CI[Integration tests] -->|runtime privilege checks| Runtime
  CI -->|migration privilege tests| Migrator
```

Role names are proposed placeholders, not actual configured or verified accounts. Keycloak must use an isolated database/role boundary, separate from the AIOS API runtime and migration roles; exact database/schema placement is pending DBA approval. PostgreSQL object ownership/`SET ROLE` design, default privileges, schema search path, extension privileges, migration runner behavior and database-owner model require DBA review. Current recorded `aios_test` checks used `postgres` via an explicit test-only override; the `aios` role remains unverified.

## Node API to Python trust boundary

```mermaid
sequenceDiagram
  participant N as Node API
  participant W as Workload identity / credential verifier
  participant P as Python AI engine
  participant E as Inference operation
  N->>N: Authorize caller and select minimum required context
  N->>W: Obtain/attach audience-bound service proof
  N->>P: Signed envelope + request ID + payload digest + deadline
  P->>W: Validate issuer, audience, operation, expiry, signature and replay
  W-->>P: Authenticated Node service identity or reject
  P->>P: Treat body identity as data; validate signed principal context only if required
  P->>E: Execute only the permitted inference operation
  E-->>N: Typed result/error with correlation ID
```

Current implementation uses a configured shared bearer token on selected paths, not this signed/workload-identity contract. Avoid adding end-user identity to Python if the operation does not require it. If required, use a minimum-claim, short-lived, authenticated assertion and test replay and audience restrictions.

## Production execution authorization flow

```mermaid
sequenceDiagram
  actor U as User
  participant N as Node API
  participant P as Principal/resource resolvers
  participant A as Authorization
  participant H as Approval service
  participant X as Agent/execution boundary
  participant T as Tool/action adapter
  participant L as Audit sink
  U->>N: Request a specific agent/action
  N->>P: Resolve authenticated requester, agent and every resource
  P-->>N: Canonical ownership/scope snapshot
  N->>A: Evaluate current policy + grant for exact action
  A->>L: Persist decision
  alt Denied, indeterminate or dependency failure
    A-->>N: No authorization
    N-->>U: Safe denial; do not invoke
  else Approval required
    A-->>N: REQUIRES_APPROVAL
    N->>H: Create exact action/resource-bound request
    H-->>U: Show approval UX; pause execution
    Note over H,X: No execution until approval and current authorization are both revalidated
  else Allowed
    A-->>N: ALLOW for exact request
    N->>X: Invoke bounded execution
    X->>P: Re-resolve current principal/resources
    X->>A: Re-evaluate immediately before each side effect
    A->>L: Persist fresh decision
    A-->>X: Proceed only on fresh ALLOW
    X->>T: Execute constrained action
    T-->>X: Outcome / uncertain state
    X->>L: Record result reference and outcome code
  end
```

Approval failure, policy outage, audit outage, stale grant, resource change, uncertain service identity, cancellation, timeout, or unknown side-effect outcome stops further work and surfaces an explicit safe status. No blind replay of a non-idempotent side effect.

## Contracts and data

Use the proposed contract table in `spec.md` as the contract baseline. Implementation design must add versioned schemas, maximum lengths, enum values, idempotency scope, response/error mapping, transaction boundaries and ownership rules before code is approved.

Data mapping proposal:

- External identity mapping: unique Keycloak issuer + subject to immutable internal user principal. Instance-specific issuer is part of the namespace; no automatic linking/sync and no mutable personal attribute as key.
- Browser session: opaque random cookie value mapped to a server-side session record; cookie is secure and HTTP-only; session contains principal reference, issuance/expiry, revocation/version and minimal assurance metadata. Keycloak tokens remain in server-side storage only. Exact cookie policy and session backing store are pending review.
- CSRF context: session-bound token and origin validation for state-changing requests using the Security-approved pattern. No state-changing cookie-authenticated route may skip the guard.
- Desktop session/credentials: the associated local BFF is the accepted authentication/session boundary. Use an authenticated per-install IPC/transport and server-managed session; exact shell, transport, local proof, endpoint, and OS-protected resume mechanism require Security/Engineering approval. Do not rely on loopback alone, reuse browser cookie assumptions, persist provider tokens, or place long-lived session secrets in ordinary application storage.
- Policy: append-only versions with status/effect/scope/action/resource/permission/conditions and author/reviewer references.
- Grant: exact principal/permission/resource/scope/issuer/expiry/revocation lifecycle.
- Approval: immutable exact-use request and independent decision history; revalidation references the original request.
- Audit: append-only security events; payload is reference-only and schema-versioned.
- Database service identities: environment-specific secrets/workload identity; no secret values in config files, logs, tests, or reports.

No model or migration change is part of this plan-writing task. Any approved implementation migration must have reviewed UP/DOWN behavior, backfill/compatibility plan, lock/availability assessment, and runtime/migration-role validation.

## Failure and operations

| Failure | Required behavior |
|---|---|
| IdP metadata/JWKS outage or invalid token | Deny protected requests; public health only if explicitly approved; alarm without raw credential. |
| Deployment's Keycloak instance unavailable | Deny new logins and protected operations requiring refresh/reauthentication; do not route local users to cloud Keycloak or cross-instance fallback. |
| BFF session store or cookie validation unavailable | Deny protected request; do not accept provider tokens directly from browser as fallback. |
| Desktop local channel is unauthenticated, replayed, or bound to another installation | Reject before session lookup or mutation; do not treat loopback access or an Origin header as proof of desktop identity. |
| Malicious website targets a local BFF endpoint | Reject disallowed Host/Origin and unsafe preflight/CORS requests; state-changing browser requests require CSRF proof; native requests require their independent authenticated channel. |
| Local BFF is reachable through a non-loopback interface or DNS-rebinding host | Refuse unsafe binding/Host and fail closed; no LAN/public listener unless separately reviewed and approved. |
| Desktop restart cannot securely resume a session | Require renewed authentication; never recover from a plaintext persistent secret or fall back to another local/cloud identity instance. |
| Desktop logout, expiry, or revocation fails | Invalidate local BFF session and client handle; deny further use and surface an explicit failure; do not retain a success-shaped session. |
| Missing/invalid CSRF proof or untrusted origin | Reject state-changing request before mutation and record a privacy-safe security event. |
| Local/cloud issuer or subject collision | Treat as distinct principals because the issuer namespace differs; never auto-link by email or username. |
| Session store/account resolver unavailable | Indeterminate/deny; no stale unbounded identity fallback. |
| Principal/resource owner mismatch | Non-enumerating deny; no alternate ID lookup under caller authority. |
| Policy/grant store timeout or malformed row | Indeterminate/deny; emit operational signal. |
| Stale/revoked grant or policy version | Deny at next evaluation; invalidate relevant cache. |
| Approval mismatch/expiry/revocation | Stop before execution; present renewal/new-request path only after fresh authorization. |
| Audit persistence failure | Deny any action requiring audit; alert operators; never silently drop and allow. |
| Python service credential mismatch/replay | Reject service call; no execution; rotate/revoke compromised credential and alert. |
| DB runtime role lacks privilege | Fail readiness/startup or the affected operation explicitly; no admin fallback. |
| Non-idempotent adapter timeout with unknown result | Mark outcome uncertain; stop retries pending reconciliation/compensation policy. |

Operations must include key rotation, credential revocation, provider outage runbook, policy rollback, approval cancellation, audit storage/backup restore, database role review, rate limits and incident response. SLOs and alert thresholds require Operations/Security approval.

## Alternatives and decisions

The Product Owner selected self-hosted Keycloak, independent local/cloud instances without automatic identity linking/synchronization, browser Node.js BFF authentication, and desktop authentication through the associated local Node.js BFF on 2026-11-24. See [decisions.md](decisions.md) and [approval-register.md](approval-register.md). Desktop shell, IPC/transport and session-resumption details require Security/Engineering validation; no shell technology is selected. Managed cloud identity is not primary; external federation remains future optional scope.

## Verification plan

Execute the matrix in [acceptance-tests.md](acceptance-tests.md). In addition:

- Unit tests: identity parsing, principal mapping, decision precedence, expiry, approval binding, denial shape and privacy filters; runnable locally.
- PostgreSQL integration tests: migration UP/DOWN, ownership constraints, append-only audit, restricted runtime/migration role; require an isolated PostgreSQL instance and authorized role provisioning.
- Service-boundary tests: Node service credential audience, expiry, replay, operation scope and rejection of spoofed body/header principal; local fake verifier plus staging workload identity.
- Provider tests: issuer/audience/key rotation/expiry/revocation and outage behavior; sandbox provider locally or in approved staging.
- Desktop security tests: unauthorized local process, malicious website/origin/CORS access, loopback and DNS-rebinding boundary, request authentication/anti-replay, CSRF, session and token theft, restart/resume, logout/revocation, multiple local installations and local/cloud namespace separation. Use the actual selected shell/transport when approved; do not count browser-cookie tests as desktop evidence.
- Security/operations checks: provider configuration, secret delivery/rotation, database grants, retention and backups, alerting, route inventory and production enablement; require Security/Operations approval.

Exit gate: all required tests pass or are explicitly blocked with named approver and no production enablement; unresolved high-impact decisions keep the feature Draft.
