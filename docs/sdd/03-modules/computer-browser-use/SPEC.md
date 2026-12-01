# Computer & Browser Use Specification

**Specification ID:** AIOS-SPEC-COMP-001  
**Status:** Proposed; not implemented

## Scope and requirements

Provide narrowly scoped, user-visible interaction with browser and selected desktop applications through reviewed adapters. Shell, file, and application access must be individually granted and bounded. This specification does not authorize implementation of unrestricted computer control.

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-COMP-001 | Expose only explicit, schema-validated actions through reviewed adapters. | Not implemented |
| AIOS-COMP-002 | Separate observation from action and require confirmation for high-impact actions. | Not implemented |
| AIOS-COMP-003 | Bound domains, files, duration, retries, and action count; support stop/cancel. | Not implemented |
| AIOS-COMP-004 | Capture privacy-safe provenance and verify visible postconditions. | Not implemented |
| AIOS-COMP-005 | Recover from navigation, permission, and UI errors without unsafe replay. | Not implemented |

Actors: owner, computer-use orchestrator, permissioned browser/desktop adapter, optional human approver. Out of scope: covert monitoring, credential extraction, bypassing access controls, or unapproved purchases/messages/deletions.

## Proposed workflow

```mermaid
flowchart LR
    Intent --> Plan[Bounded action proposal]
    Plan --> Review[User confirms scope]
    Review --> Auth[Authorize exact action]
    Auth --> Adapter[Isolated adapter]
    Adapter --> Verify[Check postcondition]
    Verify --> Report[Report result and evidence]
```

No current routes, data models, or adapter code identified. Existing agent/test adapter is deterministic and does not provide computer access. Future data must be minimized; credentials must not be copied into prompts/logs. Failure/uncertainty must stop execution and ask for user intervention where safe.

**Tests/evidence:** none identified.  
**Dependencies:** product decision for OS/browser targets; production identity/authorization; approval UI; isolated adapter architecture; desktop application; security review and red-team test plan.  
**Acceptance:** permissions are least privilege, every external mutation is explicit, cancellation is reliable or marked uncertain, and postconditions are independently verified.  
**Next:** specification and threat model only; implementation remains deferred.
