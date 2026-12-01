# Desktop & Web Experience Specification

**Specification ID:** AIOS-SPEC-UX-001  
**Status:** Proposed; web foundation exists; desktop target is not implemented

## Scope and requirements

Provide a coherent, accessible web workspace and a separately reviewed desktop companion, with shared user-controlled conversation/task continuity. Out of scope: asserting a desktop application exists based only on an `apps/desktop` directory.

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-UX-001 | Present a responsive web command center and navigation for supported capabilities. | Partial; project and memory workflows added, production sign-in remains unavailable |
| AIOS-UX-002 | Distinguish live behavior, empty state, unavailable features, and limitations. | Partial; dashboard reports API dependency readiness and pages expose loading/error/empty states |
| AIOS-UX-003 | Provide user-visible task progress, notifications, reminders, and approval review. | Partial/not implemented |
| AIOS-UX-004 | Keep conversation/task continuity across supported clients without exposing credentials. | Not implemented across desktop |
| AIOS-UX-005 | Meet approved accessibility, localization, and responsive-use criteria. | Requires review |

Actor is the authenticated owner. Existing Angular app includes dashboard, conversations, projects, memory management, settings, not-found, shell, typed API services, request/error handling, and theme. Project operations are owner-scoped; the memory page exposes only explicit user-scope memory actions. Readiness is fetched from the API. A development-only identity header bridge is opt-in in the web environment and API, remains disabled by default, and cannot authenticate production. No desktop framework/runtime or voice interface was found.

## Journey and constraints

```mermaid
flowchart LR
    Owner --> Web[Angular web workspace]
    Owner -. future .-> Desktop[Desktop companion]
    Web --> API[Authenticated API]
    Desktop -. future .-> API
    API --> State[Owner-scoped conversations and tasks]
```

Security: no secrets in browser storage/bundles; all data requests pass through typed API services and ownership controls; approval UI presents action/resource/effect, not ambiguous generic consent. Failures provide safe notification, retry/cancel where meaningful, and preserve request correlation.

**Tests/evidence:** `apps/web/src/app/app.component.spec.ts`, dashboard/project/memory/conversation page specs, `apps/web/src/app/core/`; `docs/frontend/FRONTEND-ARCHITECTURE.md`, and the [Phase 1 result](../../../implementation/AIOS-PHASE-1-RESULT.md).  
**Dependencies:** API contracts, production authentication, approval workflow, product definition of desktop platform and sync.  
**Acceptance:** clear behavior states, owner-specific data, accessible approval flow, and consistent retry/error behavior.  
**Future:** desktop, voice, notifications/reminders, multimodal UI after requirements and platform choice.
