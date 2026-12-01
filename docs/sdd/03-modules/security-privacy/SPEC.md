# Security & Privacy Specification

**Specification ID:** AIOS-SPEC-SEC-001  
**Status:** Proposed; foundational controls exist; production posture unresolved

## Scope and requirements

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-SEC-001 | Authenticate and resolve a trusted principal; reject spoofed identity. | Partial |
| AIOS-SEC-002 | Enforce owner/resource authorization at each access and immediately before side effects. | Partial |
| AIOS-SEC-003 | Keep secrets, prompts, memory, knowledge, and outputs out of unapproved logs/storage. | Partial; controls vary by subsystem |
| AIOS-SEC-004 | Require action-bound approval for high-impact actions; no self-approval. | Internal approval foundation |
| AIOS-SEC-005 | Enforce retention, deletion, backup, recovery, and user control. | Partial/requires decisions |

Actors: user, trusted identity/resource resolvers, policy/grant provider, independent approver, service operator. Out of scope: claim of certification or production readiness absent evidence.

## Policy and workflow

High-impact categories proposed for explicit approval: external communication; financial or purchase action; irreversible deletion; changing security/account settings; sharing personal data externally; executing code or altering system state; access to sensitive records. Always block or require explicit policy review when owner/resource/scope is unknown. Approvals are exact-use, time-bounded, separate from grants, and never agent-issued for its own request.

```mermaid
sequenceDiagram
    participant Agent
    participant Auth as Authorization
    participant Owner as User/Approver
    participant Exec as Execution boundary
    Agent->>Auth: Request action on canonical resource
    Auth-->>Agent: Deny, indeterminate, or approval-required
    Agent->>Owner: Present exact action/resource and impact
    Owner-->>Auth: Trusted approval decision
    Auth-->>Exec: Re-evaluate current policy and grant
    Exec-->>Agent: Execute only if current decision allows
```

Current source includes authentication middleware, an internal trusted authorization composition, policy/grant/approval/audit models, safe request logging, and per-domain ownership checks. Production identity provider, policy/grant provisioning, universal route-level policy integration, restricted database role verification, backup security, and retention decisions remain open.

**Evidence/tests:** `services/api/src/middleware/`, `services/api/src/services/authentication/`, `services/api/src/services/authorization/`, authorization tests, `docs/architecture/AUTHORIZATION-AND-POLICY-ENGINE.md`, `docs/security/SECRETS-MANAGEMENT.md`.  
**Failure scenarios:** absent principal, unknown owner, stale grant, expired approval, audit failure, role misconfiguration, data leak, injection, and unavailable policy store. All fail closed for protected actions and surface safe errors.  
**Acceptance:** per-route/resource isolation, current reauthorization, audit privacy/failure behavior, secret scans, retention/deletion tests, least-privilege role verification, and approval binding.  
**Dependencies:** identity/provider decision, trusted resolvers, DB role verification, audit operations, backup/retention policy.
