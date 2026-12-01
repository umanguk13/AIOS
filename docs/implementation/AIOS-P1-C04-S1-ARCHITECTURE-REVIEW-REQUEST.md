# AIOS P1-C04 S1 — Architecture Review Request

**Approval ID:** AP-P1C04-ARCH-01  
**Prepared:** 2026-12-01  
**Review owner:** Architecture (reviewer identity not supplied)  
**Decision status:** PENDING_REVIEW  
**Scope authority:** [DEC-P1C04-01](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01) and the [S1 implementation sequence](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md#71-s1--p1c04-impl-01--manual-task-detail-backend-read)

## 1. Review purpose and scope

Request Architecture review of the proposed S1 additive read endpoint:

`GET /api/v1/tasks/:id`

S1 retrieves one `workspace_manual` task belonging to the authenticated user
and returns the existing six-field task DTO. Review is limited to the API
service/router design and its current Sequelize/PostgreSQL boundary. No
application change is included in this request.

S1 excludes task metadata editing (S2), Angular work (S3), agents/tools/
workflows/schedulers, AI/LLM/provider integration, Knowledge/RAG/embeddings/
pgvector, migrations/schema changes, identity/session/Keycloak/BFF changes,
Docker/deployment/infrastructure, external or paid API calls and unrelated
refactoring. It does not alter the status-only PATCH, list, or create
contracts.

## 2. Current architecture and implementation findings

The current source was inspected on 2026-12-01; it was not run or modified.

| Component | Current verified state | S1 implication |
|---|---|---|
| [ManualTaskService](../../services/api/src/services/tasks/manual-task.service.ts) | `list`, `create`, `finish`; `type = 'workspace_manual'`; six-field `attributes` and `toDTO`; no detail method. `finish` validates UUIDs and scopes database operations by user, type and ID. | Add a read method to this existing service; reuse its type, projection and DTO boundary. |
| [Task router](../../services/api/src/routes/task.routes.ts) | GET `/tasks`, POST `/tasks`, status-only PATCH `/tasks/:id`; `owner()` requires a UUID from `request.context.userId` and returns 401 otherwise. | Add GET `/tasks/:id` on the existing router, retaining the existing owner guard and envelope. |
| [Route composition](../../services/api/src/routes/index.ts) | Mounts the task router under `/api/v1` with `ManualTaskService`. | No registration or new backend is required. |
| [Task model](../../services/api/src/database/models/task.model.ts) | `title`, nullable `description`, status, execution payloads, and project/conversation links share one model/table. | Query only the manual type and project only the approved response fields. |
| [Validation helpers](../../services/api/src/validation/basic.validation.ts) | `isUuid` accepts the repository's UUID v1–8 pattern; `allowOnlyFields` is available. | Reuse existing ID validation; query-string policy remains subject to OI-C04-03. |
| [Error middleware](../../services/api/src/middleware/error.middleware.ts) | Normalizes errors to the standard API envelope; logs request ID, method, path, status and error name, not body content. | Reuse existing `AppError` and normalized error handling; do not add content logging. |
| [Route contract test](../../services/api/src/routes/task.routes.test.ts) | One in-process fake-model HTTP test exercises the real service/router and currently covers list/create/status PATCH. | Extend the existing test rather than creating duplicate test infrastructure. This is not database isolation evidence. |

The task table is shared with internal authorization foundations, as recorded
in D-08 of the [source audit](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md#4-discrepancies-and-open-implementation-items).
S1 proposes no schema change and no mutation.

## 3. Proposed request flow

1. Existing authentication middleware establishes the trusted
   `request.context.userId`. S1 does not change authentication.
2. The route calls the existing `owner()` guard. Missing or malformed trusted
   identity returns 401 before the task lookup.
3. The service validates `:id` using `isUuid`; authenticated malformed IDs
   return 400, consistent with `ManualTaskService.finish`.
4. The service performs one scoped Sequelize lookup, conceptually:
   `Task.findOne({ where: { userId, type: 'workspace_manual', id }, attributes })`.
5. A row is converted through the existing `toDTO`; the response contains
   only `id`, `title`, `description`, `status`, `createdAt`, and `updatedAt`.
6. No match returns the standard `NOT_FOUND` response with a fixed message.
   The route preserves `{ success, data, requestId }` for success and the
   existing central error envelope for failures.

This is a proposed design for review, not implemented behavior.

## 4. Expected files and components

Expected source changes, only after review conditions are resolved and the
authorized S1 task begins:

- `services/api/src/services/tasks/manual-task.service.ts`
- `services/api/src/routes/task.routes.ts`
- `services/api/src/routes/task.routes.test.ts`

No new files, route registration changes, model changes, migration, shared
types, dependency, configuration, client, or persistence abstraction is
proposed.

## 5. Compatibility with existing task APIs

- Existing GET `/api/v1/tasks`, POST `/api/v1/tasks`, and status-only
  PATCH `/api/v1/tasks/:id` remain unchanged.
- GET `/tasks/:id` is a distinct route from GET `/tasks`.
- The existing status PATCH remains the only route for complete/cancel.
- The six-field DTO is reused; execution payloads, owner/type fields,
  project/conversation links and terminal timestamps are not returned.
- Do not change pagination, creation, finish/idempotency behavior, or route
  registration.

## 6. Query and lookup policy — OI-C04-03 unresolved

OI-C04-03 asks whether the detail endpoint must reject all query parameters.
The sequence's proposed default is to reject any query field with 400 using
`allowOnlyFields(query, [])`, consistent with strict validation. This is a
recommendation, not an accepted decision. Please decide:

- Reject all query parameters (recommended), or
- Ignore them, or
- Allow a specifically enumerated set (state the allowed fields and reason).

Also confirm the exact lookup and projection: owner + manual-task type + ID
must constrain the same query; use the existing six-field attribute
projection. No unscoped primary-key lookup is proposed.

## 7. Data access and persistence

This endpoint is read-only and uses the existing Sequelize `Task` model and
PostgreSQL application persistence boundary. The source migration defines the
existing task columns, but deployed schema state is not verified. No
connection, query, migration, schema change, new store or role verification
was performed or authorized here.

The route test fake can verify arguments passed to `findOne`, not actual SQL,
database isolation, deployed schema or restricted-role behavior. Those are
not S1 offline claims; no database-backed acceptance is included.

## 8. Error handling and not-found semantics

- Missing/invalid trusted identity: 401 `UNAUTHORIZED` from the existing
  route guard.
- Authenticated malformed task ID: proposed 400 `VALIDATION_ERROR`, following
  the existing `finish` service.
- Absent, foreign-owner, or non-manual task: proposed identical 404
  `NOT_FOUND` response. A service lookup filtered by owner and type avoids
  distinguishing those cases.
- Unexpected errors: existing central middleware normalizes the response;
  no raw database details or task content should be returned.

The detail path has no current not-found precedent of its own. Architecture
and Security should confirm the proposed 404 behavior against existing API
conventions and the approved scope.

## 9. Architectural risks and mitigations

| Risk | Proposed mitigation / review point |
|---|---|
| A future handler accidentally queries by ID only | Require owner, `workspace_manual` type and ID together in `where`; assert all three in the existing fake-model test. |
| Shared table contains internal/executable task types | Restrict the query by the manual type and reuse the allowlisted projection. |
| New endpoint leaks additional model fields | Reuse `attributes` and `toDTO`; test exact response keys and sentinel fields. |
| Query parameters acquire accidental semantics | Resolve OI-C04-03; enforce the selected policy explicitly. |
| New implementation duplicates task plumbing | Extend the current service, router and route test; no repository/client/store is added. |
| Static evidence is mistaken for persistence verification | Keep fake-model contract evidence separate from database-backed evidence; none is part of this S1 review request. |

## 10. Explicit exclusions

No S2 metadata editing; no S3 Angular changes; no agent, tool, workflow,
scheduler, AI, LLM or provider work; no Knowledge/RAG/embedding/pgvector work;
no migration/schema change; no identity/session/Keycloak/BFF change; no Docker,
deployment, infrastructure, external/paid API, or unrelated refactoring.

## 11. Questions requiring Architecture decisions

1. Does this design fit the existing modular architecture and reuse its
   service, router, model and response envelope appropriately?
2. Are service-level owner and task-type restrictions, coupled with the route
   `owner()` guard, sufficient and correctly placed?
3. What query-string policy resolves OI-C04-03? Is reject-all the required
   behavior?
4. Is the six-field DTO appropriately bounded for the stated detail use case?
5. Can S1 proceed without migration, new dependency, route-composition change
   or additional persistence abstraction?
6. Are the proposed 400/404 semantics compatible with existing conventions?
7. Are there additional architectural conditions or evidence requirements
   before implementation?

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
