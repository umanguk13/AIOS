# AIOS P1-C04 S1 — Security Review Request

**Approval ID:** AP-P1C04-SEC-01  
**Prepared:** 2026-12-01  
**Review owner:** Security (reviewer identity not supplied)  
**Decision status:** PENDING_REVIEW  
**Scope authority:** [DEC-P1C04-01](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01) and the [S1 implementation sequence](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md#71-s1--p1c04-impl-01--manual-task-detail-backend-read)

## 1. Review purpose and scope

Request Security review of the proposed read-only endpoint
`GET /api/v1/tasks/:id`, which returns one authenticated owner's
`workspace_manual` task using the existing six-field DTO.

S1 does not include metadata editing (S2), Angular changes (S3), execution
capabilities, agent/tool/workflow/scheduler behavior, AI/LLM/provider
integration, Knowledge/RAG/embeddings/pgvector, schema/migration changes,
identity/session/Keycloak/BFF changes, infrastructure/Docker/deployment,
external/paid API calls or unrelated refactoring.

## 2. Authentication assumptions and authorization boundary

The existing authentication middleware sets `request.context.userId` from a
trusted `AuthenticatedIdentity`; the task route's `owner()` rejects missing
or non-UUID context with 401. The development-header identity implementation
is disabled in production and is not production identity. S1 introduces no
identity configuration, header, session, Keycloak, BFF or authorization
architecture change.

The endpoint must use only the trusted request context for owner identity.
Neither path, query nor body may select or override the owner.

## 3. Owner enforcement and manual-task type isolation

The service defines `type = 'workspace_manual'`; existing list and finish
operations scope their lookups/updates using `userId` and `type`. Proposed
detail lookup must constrain all of:

- `userId` from authenticated request context;
- `type: 'workspace_manual'`;
- validated task `id`.

The [Task model](../../services/api/src/database/models/task.model.ts) is
shared with internal authorization foundations and contains execution fields
and other task types. S1 must not use a primary-key-only lookup or expose
internal task rows. Review whether the proposed same-query scoping is
sufficient and whether shared-table use raises additional requirements.

## 4. IDOR, cross-owner access, and information inference

The primary risks are insecure direct object reference (IDOR), cross-owner
disclosure, and probing for internal/non-manual task IDs. Proposed mitigation:

- Scope every detail lookup by trusted owner, manual type, and ID.
- Return the same 404 `NOT_FOUND` error object for absent, foreign-owner and
  non-manual IDs; do not first perform an unscoped lookup.
- Avoid returning ownership/type fields that distinguish accessible records.
- Include negative tests for another owner, non-manual row, absent row and
  malformed IDs; compare the response bodies for all not-found cases.

These are design requirements for review, not evidence that the endpoint
already exists or that cross-owner database isolation has been verified.

## 5. ID validation and malformed input

The existing `isUuid` helper enforces the repository's UUID v1–8 format, and
`ManualTaskService.finish` returns 400 for malformed IDs. Proposed behavior:
the existing route guard returns 401 if trusted identity is absent/invalid;
with valid identity, malformed `:id` returns 400 before any model lookup.

OI-C04-03 leaves query-string behavior unresolved. The current proposed
default is reject all query keys with 400, but Architecture and Security
review must decide whether to reject, ignore, or enumerate allowed keys.
The eventual route must not allow query input to change owner/type scope.

## 6. Not-found behavior and disclosure

Proposed absent, foreign-owner and non-manual responses are indistinguishable:
HTTP 404 with the same normalized error code/message/details shape. This
avoids confirming whether another user's or subsystem's task exists.
Authenticated malformed UUID remains a distinct 400, and missing trusted
identity remains 401. Security should confirm these distinctions do not
reveal inappropriate information.

Unexpected database errors pass through existing error normalization. The
route must not echo raw SQL, database errors, task text or execution data.

## 7. Response DTO minimization

The proposed response has exactly:

`id`, `title`, `description`, `status`, `createdAt`, `updatedAt`.

The service already holds a six-field `attributes` allowlist and a `toDTO`
projection. Reusing both should exclude `userId`, `type`, `input`, `output`,
`error`, `startedAt`, `completedAt`, `projectId`, `conversationId` and
unrecognized future model fields. Please assess the sufficiency of this
allowlist and whether title/description or status need additional controls.

## 8. Logging and sensitive data exposure

The current error middleware logs request ID, method, path, status code and
error name; request bodies are not logged. Request logging includes the URL,
which contains the task UUID, consistent with the existing task PATCH route.
The proposed endpoint must add no task-content logging or telemetry. Fixed
validation/not-found messages must not echo IDs, titles or descriptions.
Normal API responses necessarily return the owner's requested task text.

## 9. Security test requirements and negative scenarios

The existing task route test uses a fake model and in-process development
identity; extend that test, do not treat it as database isolation evidence.
Subject to separate test authorization, require cases demonstrating:

1. No authenticated context returns 401; the service is not queried.
2. Authenticated malformed UUID returns 400 before a query.
3. Owned manual task returns 200 with exactly the six approved fields.
4. Absent, foreign-owner and non-manual IDs produce identical 404 error
   objects; no unscoped lookup occurs.
5. Every lookup receives exactly the owner, manual type and ID constraints
   and the six-field attribute projection.
6. Sentinels in task execution payloads, owner/type fields, terminal
   timestamps and project/conversation links are absent from the response.
7. The selected OI-C04-03 query policy is enforced.
8. Existing list/create/status-PATCH contracts and authorization behavior
   remain unchanged.

Fake-model checks cannot prove generated SQL, database isolation, deployed
schema behavior, restricted-role privileges or runtime identity. Those
remain outside S1 offline evidence.

## 10. Explicit exclusions

No task write or metadata editing; no frontend changes; no agent/tool/
workflow/scheduler execution; no AI/LLM/provider calls; no Knowledge/RAG/
embedding/pgvector; no migration/schema changes; no identity/session/
Keycloak/BFF changes; no Docker/infrastructure/deployment; no external or
paid provider calls; no unrelated refactoring.

## 11. Questions requiring Security decisions

1. Is every proposed retrieval sufficiently constrained by the trusted
   authenticated owner, manual type and task ID in one lookup?
2. Can another user's or non-manual task be retrieved or inferred through
   response shape, timing, logs, or errors?
3. Are the six response fields and proposed not-found/validation errors
   appropriately minimized?
4. Are existing authentication middleware, route guard and service boundary
   sufficient for S1, without identity or authorization architecture changes?
5. Are fake-model HTTP negative cases sufficient for offline S1, with the
   database/runtime limitations clearly recorded?
6. What query policy resolves OI-C04-03?
7. What security findings, conditions, remediation or additional tests are
   required before S1 implementation may proceed?

## 12. Approval outcome — reviewer to complete

Select one: **APPROVED** / **APPROVED_WITH_CONDITIONS** / **REJECTED** /
**MORE_INFORMATION_REQUIRED** / **NOT_APPLICABLE_WITH_JUSTIFICATION**

| Field | Reviewer entry |
|---|---|
| Reviewer name or role | |
| Review date | |
| Decision | |
| Findings | |
| Required conditions or remediation | |
| Evidence or references | |
| Reviewer comments | |
| Final approval confirmation | |

No identity, date, decision, finding, signature or approval has been supplied
or pre-filled. Return the completed decision to the [review summary](AIOS-P1-C04-S1-REVIEW-DECISIONS-SUMMARY.md).
