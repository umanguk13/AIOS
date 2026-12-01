# Agent Workforce Specification

**Specification ID:** AIOS-SPEC-AGENT-001  
**Status:** Proposed; bounded internal foundations exist, not production-wired

## Scope and requirements

The supervisor may propose a bounded plan; specialists declare versioned capabilities; authorization and policy resolve actual rights; invocation and execution revalidate every step. Out of scope: autonomous open-ended loops, implicit permission grants, unrestricted adapters, and public agent management until separately approved.

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-AGENT-001 | Validate agent contracts, schemas, versions, dependencies, limits, and lifecycle. | Implemented with limitations |
| AIOS-AGENT-002 | Resolve eligible specialists from trusted owner-scoped catalog. | Implemented with limitations |
| AIOS-AGENT-003 | Produce deterministic/bounded plans without granting execution authority. | Implemented with limitations |
| AIOS-AGENT-004 | Require current authorization and approval immediately before side effects. | Internal foundation; production composition unresolved |
| AIOS-AGENT-005 | Execute sequentially with explicit handoffs, budgets, cancellation, audit, and recovery. | Internal foundation; no production wiring |

Actors: owner/user, trusted supervisor service, specialist capability, authorizer, separate human approver. Model-generated plans and agent outputs remain untrusted. A READY plan is only a validated proposal. An approval does not grant standing permission.

## Boundaries and acceptance

```mermaid
flowchart LR
    Request --> Plan[Supervisor planning]
    Plan --> Resolve[Catalog/version validation]
    Resolve --> Auth[Trusted authorization]
    Auth -->|allow, current check| Invoke[Invocation service]
    Auth -->|approval required| Human[Human review]
    Invoke --> Engine[Bounded execution]
    Engine --> Verify[Validate output and record result]
```

Current internal services: `services/api/src/services/agents/`, `supervisor-planning/`, `agent-invocation/`, `agent-execution/`, `multi-agent-execution/`, `authorization/`. Catalog uses PostgreSQL. Only the deterministic test adapter is evidenced. PROMPT-042's sequential executor is not in `createApp` or public routes. Paused parent approval cannot safely resume; recovery does not replay uncertain work.

Errors: missing principal/ownership, stale catalog, deny/approval/indeterminate, budget exhaustion, malformed output, cancellation, and recovery interruption. Audit must omit payloads and keep fixed codes/references.

**Tests/evidence:** agent contract/registry, authorization tests, supervisor-planning tests, catalog integration tests, PROMPT-035–042 reports. Current source inventory does not include a dedicated multi-agent PostgreSQL integration test file; the milestone report's integration results remain historical.  
**Dependencies:** production authentication, trusted identity/resource resolvers, policy/grant provisioning, audit sink, least-privilege DB role, reviewed adapters, production app composition.  
**Acceptance:** fail-closed authorization, exact agent/version/capability binding, explicit approval, privacy-safe persistence, idempotency conflict, stop-on-failure and no unsafe replay.
