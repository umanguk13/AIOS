# Task Execution Engine Specification

**Specification ID:** AIOS-SPEC-EXEC-001  
**Status:** Proposed; internal bounded agent execution exists with production limitations

## Scope and requirements

Represent an approved bounded task lifecycle with progress, budgets, cancellation, approvals, retries where safe, recovery, audit, and verified output. Out of scope: generic background jobs or exactly-once claims without an appropriate worker and side-effect protocol.

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-EXEC-001 | Validate requests, plans, budgets, deadlines, and execution transitions. | Internal foundation |
| AIOS-EXEC-002 | Reauthorize exact action/resource before adapter invocation. | Internal foundation; production provider unresolved |
| AIOS-EXEC-003 | Persist privacy-minimized state and immutable events, with idempotency conflict handling. | Internal foundation |
| AIOS-EXEC-004 | Support cancellation and distinguish confirmed cancellation from uncertain outcome. | Internal foundation |
| AIOS-EXEC-005 | Recover interrupted work without unsafe replay and verify output against contracts. | Internal foundation; no background worker |

Actors: authenticated requester, task/execution service, trusted authorizer, adapter, human approver. Rules: no execution from a plan alone; approval bound to intended use; failures stop downstream steps; uncertain operations are not replayed.

## Workflow and contracts

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> RUNNING
    RUNNING --> WAITING_FOR_APPROVAL
    WAITING_FOR_APPROVAL --> RUNNING
    RUNNING --> COMPLETED
    RUNNING --> FAILED
    RUNNING --> CANCELLED
    RUNNING --> INTERRUPTED
```

The diagram shows representative states; actual legal transitions are defined by the service contracts. Existing `Task` is a general persistence model; agent execution and multi-agent run models hold separate bounded internal lifecycles. No public execution endpoint exists.

Data is owner-bound and payload-minimized; persisted request fingerprints do not store request content. Failures include denied/indeterminate policy, approval, timeout, budget, adapter error, cancellation uncertainty, and restart interruption. Logs use references/state/error codes only.

**Tests/evidence:** `services/api/src/services/agent-execution/`, `multi-agent-execution/`, models/migrations `20261116000001` and `20261118000001`; PROMPT-038/042 reports.  
**Dependencies:** identity, authorization, catalog, approval store, reviewed adapters, runtime composition, operational worker/recovery.  
**Acceptance:** transition invariants, owner isolation, idempotent same request, conflict changed request, per-step reauthorization, safe stop/recovery, and no payload leakage.
