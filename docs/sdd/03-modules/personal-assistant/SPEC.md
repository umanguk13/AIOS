# Personal Assistant Specification

**Specification ID:** AIOS-SPEC-PA-001  
**Status:** Proposed; current implementation is partial  
**Purpose:** Provide a continuous assistant interaction that asks for clarification when needed and responds using authorized context.

## Scope, actors, and requirements

Primary actor is the authenticated personal user. The owner controls preferences and conversations. Out of scope until separately approved: voice, background listening, unrestricted multimodal input, or autonomous external actions.

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-PA-001 | Accept user text, validate it, and associate it with an owned conversation. | Partially implemented |
| AIOS-PA-002 | Preserve conversation continuity and support explicit clarification continuation. | Partially implemented |
| AIOS-PA-003 | Use a normalized AI request and handle provider failures without leaking provider internals. | Partially implemented |
| AIOS-PA-004 | Offer user-configurable assistant personalities with visible behavior boundaries. | Not implemented |
| AIOS-PA-005 | Support voice/multimodal interaction only when a configured adapter and explicit UX exist. | Deferred |

Functional rules: identity comes from trusted request context; conversation ownership is checked; empty input is rejected; model output is untrusted; clarification is explicit; cancellation on disconnect is propagated where supported. Non-functional requirements: bounded input/context/output, traceable request IDs, safe normalized errors, and accessible interaction (specific targets require product decision).

## Journey and workflow

1. User opens an owned conversation and submits a request.
2. API validates ownership and input, orchestrates understanding/context/provider work, persists results as designed by existing services, and returns a request-correlated response or clarification.
3. User answers a clarification or continues the conversation; failure remains explicit and retry does not silently duplicate a side effect.

```mermaid
sequenceDiagram
    actor User
    participant UI as Angular
    participant API as Node API
    participant O as Orchestrator
    participant L as LLM gateway
    User->>UI: Submit message
    UI->>API: Conversation request
    API->>O: Validated owned request
    O->>L: Normalized bounded request
    L-->>O: Untrusted model result
    O-->>API: Response or clarification
    API-->>UI: Correlated result
```

## Contracts, data, and trust

Current interfaces: `POST /api/v1/conversations`, `GET /api/v1/conversations`, `GET/PATCH /api/v1/conversations/:conversationId`, messages GET/POST, archive POST; `POST /api/v1/ai/orchestrate` for orchestration. Existing models: `Conversation`, `Message`, `Task`. Provider adapters are isolated in `services/api/src/services/llm/`; no voice or persona data model is evidenced.

Security: authenticated identity and owner scoping; validate all request fields; never expose prompts, credentials, or raw provider errors in ordinary logs. Failures include unauthorized, not found, validation, provider timeout/failure, and cancellation. Observability uses request IDs, normalized status/error, and bounded timing, not conversation bodies.

**Dependencies:** authentication, conversation service, orchestrator, LLM service, database.  
**Tests/evidence:** `services/api/src/routes/conversation.routes.test.ts`, `services/api/src/routes/orchestrator.routes.test.ts`, conversation/orchestrator service tests, `apps/web/src/app/features/conversations/`.  
**Next:** define complete personal interaction, voice/personality scope, streaming and success measures; verify user experience before claiming complete assistant.  
**Future:** voice, richer modalities, context panel, transparent memory controls, accessibility/localization targets.
