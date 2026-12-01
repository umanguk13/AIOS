# API Specification Baseline

**Document ID:** AIOS-API-001  
**Status:** Current route inventory; proposed endpoints are not included as implemented APIs

## Common contract

The Express application mounts health routes at `/health` and `/api/health`, and application routes under `/api/v1`. Responses generally use `{ success, data, requestId }`; errors pass through central error middleware and `AppError` mapping. Request IDs are added by middleware. Routes validate bodies/queries and domain services perform ownership checks.

Authentication middleware is installed globally, but route requirements vary. Conversation, memory, knowledge, and orchestration routes explicitly require `request.context.userId` and return 401 if absent. Health routes do not require a user. The test inference route accepts an optional user context. Do not describe this as a production identity integration without verifying the configured `AuthenticationService`.

No general rate limiter or documented API version negotiation policy was found in the route inventory. Orchestration accepts an optional `Idempotency-Key`; other endpoint idempotency is service-specific. Do not infer rate limits or blanket idempotency.

## Current endpoints

| Method | Path | Auth/authorization boundary | Contract summary |
|---|---|---|---|
| GET | `/health` | No user requirement | Basic service health envelope. |
| GET | `/health/live` | No user requirement | Liveness. |
| GET | `/health/ready` | No user requirement; checks configured dependencies | Readiness. |
| GET | `/api/health` | No user requirement | Basic service health envelope; alias for frontend same-origin API routing. |
| GET | `/api/health/live` | No user requirement | Liveness alias for frontend same-origin API routing. |
| GET | `/api/health/ready` | No user requirement; checks configured dependencies | Readiness alias used by the Angular dashboard. |
| POST | `/api/v1/ai/test-inference` | User context optional | JSON `numbers`: nonempty finite numeric array, max 1000; deterministic test inference. |
| GET | `/api/v1/projects` | Authenticated owner | List at most 100 owner projects; optional active/archived status filter. |
| POST | `/api/v1/projects` | Authenticated owner | Create project from validated name and optional description; owner comes from request context. |
| GET | `/api/v1/projects/:projectId` | Authenticated owner | Read owner project. |
| PATCH | `/api/v1/projects/:projectId` | Authenticated owner | Update active project name/description; archived projects cannot be edited. |
| POST | `/api/v1/projects/:projectId/archive` | Authenticated owner | Empty body; non-destructively archive project. |
| POST | `/api/v1/projects/:projectId/restore` | Authenticated owner | Empty body; restore an archived project. |
| POST | `/api/v1/conversations` | Authenticated user | Optional projectId/title/metadata; creates owner conversation. |
| GET | `/api/v1/conversations` | Authenticated user | List with optional status, projectId, limit, cursor. |
| GET | `/api/v1/conversations/:conversationId` | Authenticated owner | Read conversation. |
| PATCH | `/api/v1/conversations/:conversationId` | Authenticated owner | Update title/metadata. |
| GET | `/api/v1/conversations/:conversationId/messages` | Authenticated owner | Paginated message listing. |
| POST | `/api/v1/conversations/:conversationId/messages` | Authenticated owner | Send string content. |
| POST | `/api/v1/conversations/:conversationId/archive` | Authenticated owner | Empty body; archives conversation. |
| POST | `/api/v1/memories` | Authenticated owner | Create validated owner-scoped memory. |
| GET | `/api/v1/memories` | Authenticated owner | List with bounded validated query. |
| GET | `/api/v1/memories/:memoryId` | Authenticated owner | Read owner memory. |
| PATCH | `/api/v1/memories/:memoryId` | Authenticated owner | Update validated memory. |
| POST | `/api/v1/memories/:memoryId/archive` | Authenticated owner | Empty body; archive memory. |
| GET | `/api/v1/knowledge/sources` | Authenticated owner | List active upload sources with bounded cursor pagination. |
| POST | `/api/v1/knowledge/sources` | Authenticated owner; project/conversation owner scope checked | Register UPLOAD source. |
| PATCH | `/api/v1/knowledge/sources/:sourceId` | Authenticated owner; source scope checked | Update source name, description, or safe metadata. |
| POST | `/api/v1/knowledge/sources/:sourceId/archive` | Authenticated owner; empty body | Archive an active source. |
| GET | `/api/v1/knowledge/documents` | Authenticated owner; active owned source required | List current document metadata with bounded pagination and title/status/content-type filters. |
| GET | `/api/v1/knowledge/documents/:documentId` | Authenticated owner; active source and current version required | Read safe document metadata and a bounded preview from persisted extracted chunks; no raw blob download. |
| POST | `/api/v1/knowledge/documents` | Authenticated owner and source scope | Raw bytes; content type and knowledge source/filename headers; optional document ID for versioning. |
| POST | `/api/v1/knowledge/documents/:documentId/process` | Authenticated owner/current version | JSON `documentVersionId`; explicitly process supported source. |
| GET | `/api/v1/ai/assistant-options` | Authenticated user | Lists server-authorized explicit local reply choices and progress/cancellation capabilities without invoking providers. |
| POST | `/api/v1/ai/orchestrate` | Authenticated user and owned conversation | JSON conversationId/content/optional clarificationId and choice; optional Idempotency-Key; cancellation on disconnect. Defaults to JSON; opt-in NDJSON emits real stages and the final result, never generated text deltas. See [Assistant gateway OpenAPI](../../api/assistant-gateway.openapi.yaml). |

Knowledge title/status/type filters are metadata filters only; they do not search chunk text or perform semantic retrieval. No collection entity, vector store, or knowledge citation route is available. Detailed schemas and error codes are maintained in route/service contracts and [conversation](../../api/CONVERSATION-API.md), [AI internal API](../../api/AI-INTERNAL-API.md), [knowledge ingestion](../../architecture/KNOWLEDGE-INGESTION.md), and [prompt contract](../../api/PROMPT-CONTRACT.md). Projects and memory remain inaccessible without an accepted authenticated user context; the development identity adapter is separately opt-in and not production authentication.

## Internal and future boundaries

Supervisor planning, agent catalog, invocation, single-agent execution, multi-agent execution, authorization administration, prompt management, and workflow operations are not registered public routes in `services/api/src/routes/index.ts`. They must not be documented as callable public APIs.

Future endpoints for voice, knowledge search/citations, agent management/execution, approvals, desktop sync, connectors, workflows, memory export/delete, and platform administration remain proposed. Each requires explicit request/response schema, auth scope, idempotency, pagination, rate/resource limits, normalized errors, versioning, and tests before release.

## Error, security, and validation rules

Routes reject unsupported body fields in sensitive contracts, use authenticated identity rather than client-supplied owner IDs, and rely on central normalized errors. Exact HTTP status/error mappings are defined in route tests and `services/api/src/errors/`. There is no blanket claim that all routes are independently rate-limited. Endpoint-specific security and limits must be traced in the source.
