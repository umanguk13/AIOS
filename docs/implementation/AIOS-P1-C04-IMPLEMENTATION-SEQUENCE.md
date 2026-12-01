# AIOS P1-C04 — Implementation Sequence and Slice Breakdown

**Document ID:** AIOS-P1-C04-SEQ-001  
**Date:** 2026-12-01  
**Milestone:** P1-C04 — Manual Task Inspection and Correction (candidate v1)  
**Scope authority:** [DEC-P1C04-01 Product Owner decision](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01)  
**Status:** Planning only. No slice is authorized or started. Every slice is BLOCKED.  
**Approval readiness:** [specialist approval-readiness matrix](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#7-specialist-approval-readiness-matrix-2026-12-01)

## 1. Purpose and authority boundary

This document turns the approved P1-C04 scope into small, independently
reviewable implementation slices. It names the exact source targets, which
were checked against current source. It also records discrepancies and states
the approvals and verification boundary each slice needs.

The planning request authorized repository inspection, documentation,
sequencing, approval analysis and naming the first candidate slice. It did
**not** authorize application code changes, test runs, builds, database or
infrastructure operations, or identity or provider operations. No slice below
has been implemented. Every expected change is a proposal, and each slice needs
its own explicit implementation authorization.

This plan does not cover continuation item C4, OJ-A1 or OJ-A4.

## 2. Approved scope (summary)

Approved by the Product Owner on 2026-12-01 as **P1-C04: Manual Task Inspection
and Correction — Candidate v1**. The full record is in the
[decision register](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01).

- Inspect the latest saved manual-task details.
- Edit title and description only while the task is pending.
- Save or discard edits.
- Show completed and cancelled tasks read-only.
- Keep existing list, create, complete, cancel and pagination behavior.
- Reuse `TasksPage`, `TaskApiService`, the Express task router,
  `ManualTaskService`, the Sequelize `Task` model and the PostgreSQL boundary.
- Rules:
  - Trim the title; it must contain 1-300 characters.
  - The description is nullable, up to 4,000 characters.
  - Pending-only updates are atomic.
  - Concurrent same-owner metadata edits use last-write-wins, with no
    optimistic-version guarantee.
  - The existing status-only PATCH stays compatible.
- Requirements: [P1C04-PROP-01 through P1C04-PROP-07](AIOS-P1-C04-SPEC.md#93-candidate-requirements-all-proposed).
  They keep their original IDs for traceability and are now approved.
- Excluded:
  - Agents, tools, workflows, scheduler and background execution.
  - AI, LLM or provider work, and OJ-A1 or OJ-A4 work.
  - Knowledge/RAG, collections, embeddings and pgvector.
  - New lifecycle, archive, delete or reopen behavior.
  - Schema migrations, new databases, alternative persistence and production
    mock fallbacks.
  - Changes to identity, session, Keycloak, BFF or the authorization
    architecture.
  - Docker, infrastructure, deployment, and live or paid provider calls.

## 3. Repository audit — verified targets

Each target was read on 2026-12-01. "Verified" means it was inspected in
source only. No target was executed.

| Target | Evidence | Verified fact relevant to P1-C04 |
|---|---|---|
| Manual-task service | [manual-task.service.ts](../../services/api/src/services/tasks/manual-task.service.ts#L11) | `ManualTaskService(models: Pick<ModelRegistry, 'Task' or 'User'>)`. It has `list`, `create` and `finish` methods. It has no `get` or metadata-update method. The `type = 'workspace_manual'` discriminator (line 8) and the six-field `attributes` allowlist (line 9) are module constants. `finish` (line 37) runs the atomic `Task.update(..., { where: { userId, type, id, status: 'pending' }, returning: true })`. On no match, it reads the record again and returns 404, the current record (same status) or 409. `toDTO` (line 55) emits ISO timestamps for the six fields. |
| Task router | [task.routes.ts](../../services/api/src/routes/task.routes.ts#L6) | `createTaskRouter(service)` registers GET `/tasks`, POST `/tasks` and the status-only PATCH `/tasks/:id` (line 20). `owner()` (line 29) returns 401 unless `request.context.userId` is a UUID. Responses use `{ success, data, requestId }`. |
| Route registration | [routes/index.ts](../../services/api/src/routes/index.ts#L62) | The router is mounted under `/api/v1` with `new ManualTaskService(getDatabaseModels())`. Registration does not need to change for new paths on the same router. |
| Task model | [task.model.ts](../../services/api/src/database/models/task.model.ts#L63) | `title` is `STRING(300)` and `notEmpty`; `description` is `TEXT` and nullable (line 68). `TaskStatus` also includes `running` and `failed` (line 11). Execution fields (`input`, `output`, `error`, `startedAt`, `completedAt`) and links (`projectId`, `conversationId`) are on the same model. |
| Schema history | [core schema migration](../../services/api/src/database/migrations/20260929000001-core-schema.ts#L210) | The `tasks` table already has `title VARCHAR(300) NOT NULL` and nullable `description TEXT`. No schema change is needed. The deployed schema is **not** verified. |
| Validation helpers | [basic.validation.ts](../../services/api/src/validation/basic.validation.ts#L3) | `requireObject`, `allowOnlyFields`, `isUuid` (UUID v1-8 pattern), `parseIdPage` and `idPage` can be reused. |
| Error handling | [error.middleware.ts](../../services/api/src/middleware/error.middleware.ts#L26) | Errors are normalized to `{ success: false, error: { code, message, details }, requestId }`. The log fields are request ID, method, path, status code and error *name*. Request bodies are not logged. `AppErrorCode` already includes `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT` and `UNAUTHORIZED`, so no new code is needed. |
| Request logging | [logging.middleware.ts](../../services/api/src/middleware/logging.middleware.ts#L5) | Logs method, `originalUrl`, status and duration. The path includes the task UUID, as it already does for the existing PATCH. No body is logged. |
| Identity in tests | [authentication.service.ts](../../services/api/src/services/authentication/authentication.service.ts#L11) | `DevelopmentHeaderAuthenticationService` is disabled in production and only accepts a UUID header. Route tests use it inside an in-process server. This is not production identity. |
| Route contract test | [task.routes.test.ts](../../services/api/src/routes/task.routes.test.ts#L14) | One fake-model HTTP test runs the real `ManualTaskService` through the router. Its fake `update` asserts `type` and `status: 'pending'` on every update. Extend it; do not duplicate it. It is not database evidence. |
| Angular page | [tasks.page.ts](../../apps/web/src/app/features/tasks/tasks.page.ts#L29) | Standalone component using signals, `FormsModule` and `DatePipe`. It loads, creates (line 43), paginates and finishes tasks through one shared `run()` busy guard (line 52). It already has `role="alert"` and `role="status"` regions. Text is rendered by interpolation. It has no selection, detail or edit state. |
| Angular API client | [task-api.service.ts](../../apps/web/src/app/core/services/task-api.service.ts#L12) | Methods: `list`, `create`, `finish`. `ManualTask` (line 7) has six fields, with status `pending`, `completed` or `cancelled`. `unwrap()` rejects unsuccessful envelopes. There is no `get` or metadata method. |
| Frontend tests | [projects.page.spec.ts](../../apps/web/src/app/features/projects/projects.page.spec.ts), [knowledge-api.service.spec.ts](../../apps/web/src/app/core/services/knowledge-api.service.spec.ts) | Vitest patterns exist: injector with a mocked API, template parse check, and failure-not-success assertions. **No `tasks.page.spec.ts` or `task-api.service.spec.ts` exists.** |
| Test scripts (read, not run) | `package.json` files | Root: `typecheck` (shared-types, config and API projects; it does not include Angular), `web:test`, `web:build`. API `test:unit` (the same command as API `test`) runs `tsx --test src/**/*.test.ts` with `RUN_DB_INTEGRATION=false` and placeholder DB variables. Before that, it builds `@aios/shared-types` and points `DOTENV_CONFIG_PATH` at the root `.env`. Web `test` runs `vitest run`; Angular type-checking happens through `web:build`. `test:integration` and all `db:*` scripts are prohibited under current gates. |

## 4. Discrepancies and open implementation items

None of these items changes the approved scope. Each is recorded so it is not
silently resolved during implementation.

### 4.1 Discrepancies between approved scope, documents and current source

| ID | Discrepancy | Evidence | Handling |
|---|---|---|---|
| D-01 | There is no service method or route for task detail. | `ManualTaskService` has only `list`, `create` and `finish`; the router has GET/POST `/tasks` and PATCH `/tasks/:id`. | Expected gap. Slice S1 closes it. |
| D-02 | There is no metadata-correction method or route. | Same evidence. | Expected gap. Slice S2 closes it. |
| D-03 | There are no frontend tests for the task board or its API client, so existing UI behavior has no automated regression baseline. | The `**/*task*` glob under `apps/web/src` finds only `tasks.page.ts` and `task-api.service.ts`. | S3 must first add characterization tests for list, create, more, complete and cancel, then add the new behavior. The tests are new files. |
| D-04 | The existing create flow trims the description on the client and sends `''` when it is blank. The approved correction rule keeps the description text as entered. | [tasks.page.ts](../../apps/web/src/app/features/tasks/tasks.page.ts#L43); approved P1C04-PROP-02. | Do not change create (it is out of scope). Do not reuse create's normalization for edits. See OI-C04-01. |
| D-05 | Project-service update patterns differ from the approved task rules. Project descriptions are trimmed and converted to `null`, and an invalid project ID returns 401. | [project.service.ts](../../services/api/src/services/projects/project.service.ts#L113) | Do not copy them. Follow `ManualTaskService.finish`: a malformed task ID returns 400 and the approved description rule applies. |
| D-06 | The API baseline omits the existing manual-task routes. | [API-SPECIFICATION.md](../sdd/04-data-api/API-SPECIFICATION.md) has no `/api/v1/tasks` rows. | Do not treat the omission as proof the routes are absent. S4 reconciles the documentation once the routes are verified. |
| D-07 | The model's status union (`running`, `failed`) is wider than the Angular `ManualTask` status type. | [task.model.ts](../../services/api/src/database/models/task.model.ts#L11) and [task-api.service.ts](../../apps/web/src/app/core/services/task-api.service.ts#L7). | The service edits only `pending` rows. The UI must treat **any** status other than `pending` as read-only. The DTO is unchanged. |
| D-08 | The `tasks` table is shared with internal authorization foundations. The trusted-authorization TASK resolver reads `id`, `userId` and `status` by primary key without a type filter, and `authorization_approvals.task_id` references `tasks`. | [trusted-authorization.composition.ts](../../services/api/src/services/authorization/trusted-authorization.composition.ts#L574), [trusted-authorization migration](../../services/api/src/database/migrations/20261115000001-trusted-authorization.ts#L114) | P1-C04 changes only `title` and `description` (plus the normal `updatedAt`). It never changes ID, owner, type or status semantics and never deletes rows. Security reviewers should note the shared table; no change is proposed. |
| D-09 | Fake-model tests cannot prove that the SQL predicate is atomic, that `returning` works, or that `updatedAt` advances. | The route test fake replaces `Task.update`. | Offline slices can assert only the predicate and values passed to `update`. Database confirmation belongs to S5, which is BLOCKED. |
| D-10 | The offline API test script uses the root `.env` path and builds shared types first. | The API `package.json` `test:unit` and `pretest:unit` scripts. | A future authorization must cover the generated build output. No environment value may be printed. `RUN_DB_INTEGRATION=false` must stay in force, and skipped DB suites are reported as skipped. |

### 4.2 Open implementation items (not scope changes)

| ID | Item | Recommended default for review | Decision owner | Needed before |
|---|---|---|---|---|
| OI-C04-01 | How the edit form represents a cleared description. | When the user empties the field, send `null`. Otherwise send the exact, untrimmed text. The server accepts `null` or any string up to 4,000 characters, so S1/S2 do not depend on this choice. | Product Owner with Architecture | S3 |
| OI-C04-02 | How "characters" are counted. | Use the JavaScript string length (UTF-16 code units). It matches existing create validation and browser `maxlength`, and it never exceeds `VARCHAR(300)`. | Architecture | S2 |
| OI-C04-03 | Query-string policy for the detail endpoint. | Reject any query parameter with 400 using `allowOnlyFields(query, [])`, consistent with the strict list contract. | Architecture with Security | S1 |
| OI-C04-04 | UX for a 409 conflict when the task stopped being pending during an edit. | Show the conflict message, keep the draft visible but read-only, disable save, and offer "Reload details", which discards the draft after a fresh GET. | Product Owner | S3 |
| OI-C04-05 | Edits that submit unchanged values. | The server applies them (last-write-wins, no change detection) and `updatedAt` advances. The UI sends only changed fields and disables Save when nothing has changed. | Architecture | S2/S3 |

## 5. Sequencing rationale

The request proposed five steps. Repository evidence supports keeping five
slices, with the first two reorganized from a **layer** split
(service, then routes) into a **capability** split (read, then write):

1. The existing contract test already exercises the real `ManualTaskService`
   through the router with fake models. A service-only slice would need a new
   test harness or would leave service methods unreachable until the routes
   exist.
2. Read and write have different risks. Detail retrieval is read-only and
   carries ownership and minimization risk. Metadata correction adds input
   validation, mass-assignment and terminal-race risk. Splitting by capability
   lets Security review each risk separately.
3. Each backend slice is a complete, testable API increment (service, route
   and HTTP contract tests), and each slice touches at most three existing
   files.

| Proposed step | Planned slice |
|---|---|
| 1. Backend service and validation contract for detail and pending-only metadata correction | Split across S1 (detail) and S2 (metadata correction) |
| 2. HTTP route integration, trusted identity checks, safe DTOs and error behavior | Included in S1 and S2 |
| 3. Angular detail and edit experience | S3 |
| 4. Regression, accessibility, responsive and offline verification | S4 (also reconciles the API documentation) |
| 5. Persisted and authenticated acceptance after environment authorization | S5 (BLOCKED by environment gates) |

S3 can be split into a read-only detail panel (depends on S1) and an edit
workflow (depends on S2) if reviewers prefer smaller UI changes. The split
would not change the approvals or tests.

## 6. Slice overview

| Slice / task ID | Objective | Depends on | Required approvals and gates | Verification environment once authorized | Status |
|---|---|---|---|---|---|
| S1 / P1C04-IMPL-01 | Owner- and type-scoped manual-task detail (backend read) | DEC-P1C04-01 | AP-P1C04-ARCH-01, AP-P1C04-SEC-01, AP-P1C04-PRIV-01; separate Product Owner implementation authorization | Local offline: fake-model API tests and root typecheck | BLOCKED |
| S2 / P1C04-IMPL-02 | Pending-only title/description correction (backend write) | S1 (shared fixtures and not-found semantics) | Same reviews; Product Owner implementation authorization; OI-C04-02 and OI-C04-05 resolved | Local offline: fake-model API tests and root typecheck | BLOCKED |
| S3 / P1C04-IMPL-03 | Angular detail, edit, save, discard and read-only experience | S1, S2 | Same reviews; Product Owner implementation authorization; OI-C04-01 and OI-C04-04 resolved | Local offline: Vitest and Angular build | BLOCKED |
| S4 / P1C04-IMPL-04 | Integrated offline regression, accessibility and responsive checks; API documentation reconciliation | S1, S2, S3 | Product Owner authorization to run the test and build commands, plus separate explicit authorization for the required T-S4-08 local UI/browser check | Local offline suites plus required UI-only keyboard and narrow-viewport evidence against test doubles; no execution until authorized | BLOCKED |
| S5 / P1C04-IMPL-05 | Persisted, authenticated and cross-owner acceptance | S4; environment prerequisites | AP-P1C04-DBA-01, AP-P1C04-OPS-01; P1-DBROLE evidence; R1 prerequisites; explicit database/runtime authorization; P1-INFRA if provisioning needs infrastructure action | Authorized isolated non-production database and API under the restricted `aios` role with approved synthetic identities | BLOCKED |

No slice is `NOT_STARTED`-eligible: each one already has a pending review or
gate. Statuses are tracked in the
[task register](AIOS-P1-C04-TASKS.md#8-implementation-task-register-2026-12-01).

## 7. Slice details

### 7.1 S1 / P1C04-IMPL-01 — Manual-task detail (backend read)

| Field | Content |
|---|---|
| Objective | Let the authenticated owner fetch the current saved state of one of their manual tasks. |
| User-visible behavior | None in the UI. This slice adds an authenticated API capability that S3 consumes. |
| Expected source changes | `services/api/src/services/tasks/manual-task.service.ts`: add `get(userId: string, id: string)`. `services/api/src/routes/task.routes.ts`: add `GET /tasks/:id`, using the existing `owner()` guard and response envelope. `services/api/src/routes/task.routes.test.ts`: extend the fake and add cases. **No new files.** No change to `routes/index.ts`, the model, migrations, shared types or configuration. |
| Contracts and services to reuse | `type`, `attributes` and `toDTO` in `ManualTaskService`; `isUuid`, `allowOnlyFields` (if OI-C04-03 is accepted), `AppError.validation` and `AppError.notFound`; the router's `owner()`, `{ success, data, requestId }` envelope and central error middleware. |
| API impact | Add `GET /api/v1/tasks/:id`. 200 returns exactly `id`, `title`, `description`, `status`, `createdAt`, `updatedAt`. Errors: 401 `UNAUTHORIZED` without identity; 400 `VALIDATION_ERROR` for a malformed ID (and for query parameters, if OI-C04-03 is accepted); 404 `NOT_FOUND` with the same body for absent, foreign-owner and non-manual records. |
| Service impact | `get` first checks `isUuid(id)`, then calls `Task.findOne({ where: { userId, type, id }, attributes })`. If no row is found it throws `AppError.notFound('Task not found.')`; otherwise it returns `toDTO(row)`. It makes no `User` lookup, matching the `finish` precedent. |
| UI impact | None. |
| Persistence impact | Read-only `SELECT` through the existing Sequelize model and columns. No schema change. Offline verification never runs it against PostgreSQL. |
| Validation and authorization | The owner comes only from trusted `request.context.userId`; nothing is taken from the body or query. The identity check runs before ID validation. Every lookup filters on owner, `workspace_manual` and ID. The `attributes` projection and `toDTO` keep execution and link fields out. Not-found cases cannot be told apart. Completed and cancelled tasks are readable; S2 enforces read-only. |
| Acceptance criteria | [AC-C04-PROP-01](AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md#6-phase-0-candidate-acceptance-2026-12-01); the read part of AC-C04-PROP-04; the read regression part of AC-C04-PROP-07. |
| Test cases | **T-S1-01:** An owned pending task returns 200 with exactly six keys, matching values and ISO timestamps. **T-S1-02:** Owned completed and cancelled tasks return 200. **T-S1-03:** A request without identity returns 401, even with a malformed ID. **T-S1-04:** A malformed ID with identity returns 400. **T-S1-05:** Absent, foreign-owner and non-manual records all return 404 with identical `error` objects. **T-S1-06:** The fake asserts that every `findOne` filters on `userId`, `type: 'workspace_manual'` and `id` and uses the six-attribute projection. Sentinel values in `input`, `output`, `error`, `userId`, `type`, `completedAt`, `projectId` and `conversationId` never appear in the response. **T-S1-07:** Existing list, create and status-PATCH assertions pass unchanged. |
| Regression risks and compatibility | `GET /tasks/:id` must not shadow `GET /tasks`; they are distinct paths, and T-S1-07 checks this. Extend the shared fake without weakening its existing assertions. `toDTO` and `attributes` stay unchanged. |
| Security and privacy | The endpoint returns only the owner's own text. Indistinguishable not-found responses prevent probing for other owners' or non-manual IDs. The projection excludes execution fields. Logging, telemetry and retention are unchanged; the only logged reference is the existing request path, which contains the task UUID. |
| Approvals and gates | AP-P1C04-ARCH-01 (route, DTO and service reuse), AP-P1C04-SEC-01 (identity, scoping and not-found behavior) and AP-P1C04-PRIV-01 (new endpoint that returns task text) are all PENDING. A separate Product Owner implementation authorization is also needed. P1-DBROLE, P1-RAG, P1-PRODAUTH, P1-INFRA, P1-LIVEAI, P1-AGENT-PUBLIC and SEC-003 are **not** prerequisites for offline S1, and S1 changes none of them. |
| Verification environment | Once authorized, local and offline only. Run `npm --workspace @aios/api run test:unit` (`RUN_DB_INTEGRATION=false`; DB-backed suites are reported as skipped) or an equivalent focused `tsx --test` of `src/routes/task.routes.test.ts`, plus `npm run typecheck`. Use fake models, the in-process development-header identity and an ephemeral loopback port. No database, Docker, browser or provider. |
| Rollback | Revert the three-file change. The endpoint is additive and has no client until S3. There is no data or schema state to roll back. |
| Out of scope | UI, metadata updates, changes to list, create or finish, new error codes, API documentation (S4), and any database execution. |

### 7.2 S2 / P1C04-IMPL-02 — Pending-only metadata correction (backend write)

| Field | Content |
|---|---|
| Objective | Let the owner correct the title and/or description of a pending manual task in a single atomic, predicated update. |
| User-visible behavior | None in the UI. This slice adds an authenticated API capability that S3 consumes. |
| Expected source changes | `manual-task.service.ts`: add `updateMetadata(userId: string, id: string, body: unknown)` with local parsing for title and description. `task.routes.ts`: add `PATCH /tasks/:id/metadata`. `task.routes.test.ts`: extend it. **No new files.** The existing `create` and `finish` code paths stay unchanged. Any shared title/description validation must keep create's current messages and behavior. |
| Contracts and services to reuse | `requireObject`, `allowOnlyFields(input, ['title', 'description'])`, `isUuid`, `AppError`, the existing 409 `CONFLICT` code, the `type` constant, the `attributes` projection, `toDTO`, the router's `owner()` and the envelope. |
| API impact | Add `PATCH /api/v1/tasks/:id/metadata`. The body is a nonempty object containing `title`, `description` or both. 200 returns the six-field DTO. Errors: 401; 400 for a malformed ID, a non-object or empty body, unsupported fields, wrong types or values out of range; 404 (indistinguishable); 409 `CONFLICT` when the task is not pending. The existing `PATCH /api/v1/tasks/:id` stays status-only. |
| Service impact | Input is validated **before** any database call. When present, `title` must be a string whose trimmed length is 1-300. When present, `description` must be `null` or a string of at most 4,000 characters (per OI-C04-02) and is stored exactly as given. Then `Task.update(changes, { where: { userId, type, id, status: 'pending' }, returning: true })` runs, where `changes` contains only the provided `title` and/or `description`. One affected row returns `toDTO(rows[0])`. Zero rows triggers `findOne({ where: { userId, type, id }, attributes })`: no row returns 404, and an existing row returns 409. The service never writes `status`, `completedAt`, `userId`, `type`, `projectId`, `conversationId`, `input`, `output`, `error` or `startedAt`. |
| UI impact | None. |
| Persistence impact | One predicated `UPDATE` of the existing `title`/`description` columns, plus the normal `updatedAt`, through Sequelize. No schema or new column; no version column. Offline verification never runs it against PostgreSQL. A correction overwrites the value in place, and the application keeps no edit history. |
| Validation and authorization | Same identity and scoping as S1, plus `status: 'pending'` in the single update predicate, not a read-then-write check. Concurrent same-owner edits follow last-write-wins with no optimistic-version or `If-Match` guarantee. A metadata edit committed **before** completion or cancellation remains on the terminal record, as expected. Either terminal transition committed first makes the edit fail with 409; both outcomes require evidence. |
| Acceptance criteria | AC-C04-PROP-02, AC-C04-PROP-03, the edit part of AC-C04-PROP-04, the fake-model part of AC-C04-PROP-05, and AC-C04-PROP-07. |
| Test cases | **T-S2-01:** A title-only patch on a pending task returns 200 with the trimmed title saved and the description unchanged. **T-S2-02:** A description-only string is saved exactly, including leading and trailing whitespace. **T-S2-03:** `description: null` clears the description; omitting it keeps it. **T-S2-04:** Trimmed titles of 1 and 300 characters are accepted; `''`, whitespace-only and 301-character titles are rejected. Descriptions of 0 and 4,000 characters are accepted; 4,001 characters are rejected. **T-S2-05:** Wrong types (title as number, `null`, array or object; description as number, boolean, array or object) return 400. **T-S2-06:** Bodies that are an array, string, `null` or `{}`, and unsupported fields (`status`, `id`, `userId`, `type`, `completedAt`, `startedAt`, `input`, `output`, `error`, `projectId`, `conversationId`), return 400, and the fake proves `update` was never called. **T-S2-07:** A completed or cancelled record returns 409, and its title, description, status and `completedAt` are unchanged. **T-S2-08:** Two required race subcases, reported separately: completion-wins (`completed`) and cancellation-wins (`cancelled`). Starting from a pending task, the fake commits the selected terminal transition during the metadata request, before its update predicate runs. Each metadata response is 409; title, description, status, `completedAt` and `updatedAt` match the snapshot immediately after that terminal transition, with no metadata write. Both subcases must pass; a pre-existing terminal fixture (T-S2-07) is not race evidence. **T-S2-09:** Identity, malformed-ID, absent, foreign-owner and non-manual cases return 401, 400 or 404 with no write. **T-S2-10:** The fake asserts the update `where` equals `{ userId, type: 'workspace_manual', id, status: 'pending' }` and its value keys are a subset of `{ title, description }`. **T-S2-11:** Two consecutive edits on a pending record: the second values persist and no version error occurs. **T-S2-12:** The status-only regression holds: `PATCH /tasks/:id` with `{ title }` returns 400; with `{ status: 'completed' }` it returns 200, a repeat returns 200, and a conflicting status returns 409. The metadata route rejects `{ status }`. |
| Regression risks and compatibility | Accidental behavior change in `finish` or `create` if validation is refactored; T-S2-12 and the existing assertions guard this. `/tasks/:id/metadata` cannot match `/tasks/:id`, because Express `:id` matches a single path segment, and T-S2-12 checks this. `returning: true` is PostgreSQL-specific (D-09). |
| Security and privacy | The field allowlist prevents mass assignment. The atomic predicate closes the check-then-write race. Error messages are fixed and never echo submitted text. Nothing new is logged or emitted as telemetry, and there is no retention or secondary-use change. Whether earlier values survive in database backups or write-ahead logs falls under existing, unreviewed operational policy, which this slice does not change. |
| Approvals and gates | Same three PENDING reviews as S1, focused on the write path, plus Product Owner implementation authorization and recorded answers to OI-C04-02 and OI-C04-05. None of the existing blocked gates is a prerequisite for offline S2. |
| Verification environment | Same as S1: offline only. |
| Rollback | Revert the change. Offline slices create no data. If S5 later writes synthetic data, the S5 protocol handles cleanup; a code rollback does not revert user data. |
| Out of scope | Status changes through the metadata route, reopening, terminal edits, optimistic versioning, edit history or audit of content, notifications, and project or conversation reassignment. |

### 7.3 S3 / P1C04-IMPL-03 — Angular detail and correction experience

| Field | Content |
|---|---|
| Objective | On the existing `/tasks` page, the user can select a task to fetch fresh details. A pending task's title and description can be edited, then saved or discarded. Other statuses are shown read-only. |
| User-visible behavior | Each card has a native "View details" button. Selecting it opens a detail region inside `TasksPage` showing the fresh title, description, status and timestamps. For a pending task, Edit opens labelled title and description fields with Save and Discard. Loading, saving, success, error and read-only states are announced through the existing `role="status"` and `role="alert"` regions. Completed and cancelled tasks show a read-only explanation. |
| Expected source changes | `apps/web/src/app/core/services/task-api.service.ts`: add `get(id)` and `updateMetadata(id, changes)`. `apps/web/src/app/features/tasks/tasks.page.ts`: add selection, detail, draft and edit state plus template additions. **New test files:** `apps/web/src/app/features/tasks/tasks.page.spec.ts` and `apps/web/src/app/core/services/task-api.service.spec.ts` (D-03). No new route, navigation entry, store, design token, dependency or global style. |
| Contracts and services to reuse | The `run()` busy guard and error mapping, signals, `FormsModule`, `DatePipe`, the `ManualTask` type, `unwrap()`, `AppConfigService.apiBaseUrl`, `encodeURIComponent` for IDs, and existing classes (`studio-card`, `stack`, `action-row`, `button`). |
| API impact | Consumes the S1 and S2 endpoints only. The client sends only changed fields. |
| Service impact | None on the server. |
| UI impact | Selection always issues a fresh GET; the cached list row is never treated as authoritative, and a successful GET updates that row. Edit controls appear only when `status === 'pending'`. Client validation mirrors the server: the title is trimmed to 1-300 characters, and the description has `maxlength` 4,000 and is **not** trimmed. Save is disabled while busy, invalid or unchanged. Discard restores the last fetched values without an API call. On success, the response updates both the detail and the list row and shows "Task details saved." On failure, the draft is kept, an alert is shown, and no success notice appears. A 409 follows OI-C04-04. Completing or cancelling the selected task from its card updates the open detail to read-only. Drafts live in memory only; nothing goes to `localStorage` or `sessionStorage`. |
| Persistence impact | None in the client. Server persistence is as in S1 and S2. |
| Validation and authorization | No identity handling changes. The existing HTTP interceptor and identity adapter are reused unchanged. The UI makes no authorization decisions; the server is authoritative. |
| Acceptance criteria | AC-C04-PROP-06 and the UI regression part of AC-C04-PROP-07. |
| Test cases | **T-S3-01:** The template parses; labelled inputs, the `role` regions and native buttons are present; there is no `innerHTML` binding. **T-S3-02:** Characterization tests, written **first**: load, create, More (cursor), complete and cancel behave as before. **T-S3-03:** Selecting calls `get(id)`; the detail and list row show the fresh values. **T-S3-04:** Saving a pending task calls `updateMetadata` with only the changed fields (title trimmed, description untrimmed); the detail and list update and the success notice shows. **T-S3-05:** Discard restores the values with no API call. **T-S3-06:** Completed and cancelled details have no edit controls and show the read-only explanation. **T-S3-07:** For 400, 404, 409 and network errors, the draft is kept, an alert shows, no notice appears and `busy` resets. **T-S3-08:** A second save while busy is ignored. **T-S3-09:** The API client calls `GET {base}/v1/tasks/{id}` and `PATCH {base}/v1/tasks/{id}/metadata` with the exact body and encoded IDs; an unsuccessful envelope raises an error. |
| Regression risks and compatibility | All operations share one `busy` guard. The detail work must not block or reorder existing actions, and T-S3-02 guards existing behavior. The create flow's trimming stays unchanged (D-04). |
| Security and privacy | Text is rendered only through Angular interpolation, which escapes it. No new client storage, analytics, logging or telemetry. Server error messages are shown as plain text. |
| Approvals and gates | AP-P1C04-ARCH-01 (UI placement, with no new route or store), AP-P1C04-SEC-01 (rendering and no identity change) and AP-P1C04-PRIV-01 (owner-only display and no client persistence) are PENDING. Product Owner implementation authorization and recorded answers to OI-C04-01 and OI-C04-04 are also needed. |
| Verification environment | Once authorized, local and offline: `npm --workspace @aios/web run test` (Vitest with a mocked `TaskApiService` or `HttpClient`) and `npm run web:build`. No dev server. |
| Rollback | Revert the page and client changes and delete the two new spec files. The S1 and S2 endpoints can stay unused or be reverted with them. |
| Out of scope | A `/tasks/:id` deep-link route, new navigation, search or filters, priority or due dates, project linking, auto-refresh or polling, draft persistence, version or conflict-merge UI. |

### 7.4 S4 / P1C04-IMPL-04 — Integrated offline verification and documentation reconciliation

| Field | Content |
|---|---|
| Objective | Produce bounded **offline** evidence that S1-S3 work together without regressions, and reconcile the documentation. |
| User-visible behavior | None new. |
| Expected source changes | Tests only, and only if a gap is found; for example, a capturing logger in the route test to prove task-text sentinels never reach logs. Documentation: add the three existing task routes and the two new ones to [API-SPECIFICATION.md](../sdd/04-data-api/API-SPECIFICATION.md) with their evidence boundary (D-06), plus updates to the P1-C04 tracker, traceability, report and inventory. |
| Contracts and services to reuse | Existing test runners and the patterns established in S1-S3. |
| API, service, UI and persistence impact | None; this slice verifies and documents. |
| Validation and authorization | Reviews that the diff contains no schema, migration, dependency, lockfile, configuration, identity or OJ change. Statically confirms there is no `innerHTML` and no new logging of task content. |
| Acceptance criteria | The offline part of AC-C04-PROP-06, including required keyboard and narrow-viewport evidence T-S4-08; AC-C04-PROP-07; AC-C04-PROP-08. If T-S4-08 is unauthorized, skipped or unrun, S4 cannot be VERIFIED and AC-C04-PROP-06 remains incomplete. The best possible outcome is **VERIFIED (offline evidence boundary)**, never ACCEPTED. |
| Test cases | **T-S4-01:** The full API unit suite passes, with skipped DB suites counted and reported. **T-S4-02:** Root `npm run typecheck` passes. **T-S4-03:** The web Vitest suite passes. **T-S4-04:** `npm run web:build` passes. **T-S4-05:** In route tests, task-text sentinels in titles and descriptions are absent from captured logger calls on success and error paths. **T-S4-06:** Diff review finds no prohibited file categories. **T-S4-07:** Accessibility checks (labels, roles, native buttons, focus order and keyboard operation) pass in component tests. **T-S4-08:** Required keyboard and narrow-viewport check, executable only after separate authorization. Render the actual TasksPage in a local browser at 320 CSS pixels wide, using synthetic stubbed API responses with no database or provider connection. Exercise detail loading, pending edit, save, discard, failure and completed/cancelled read-only states. Labels, fields, status/error messages and controls must remain readable and reachable without clipping, overlap or horizontal page scrolling; long task text must wrap. Tab/Shift+Tab must show visible focus in a logical order, and native controls must operate by keyboard without a focus trap. Record viewport dimensions, exercised states and pass/fail evidence. Component/template tests alone cannot satisfy this check. It is required UI-only evidence for AC-C04-PROP-06, not persisted/authenticated or full milestone acceptance. |
| Regression risks and compatibility | Compare suite totals only as context with the latest recorded totals in the [P1-C03 report](AIOS-P1-C03-EXECUTION-RESULT.md): API 293 tests (286 passed, 7 skipped) and 50 Angular tests passed. Those figures are historical and were not rerun for this plan. New totals are reported as new runs. |
| Security and privacy | Confirms the S1-S3 claims statically and by test. It is not a penetration test or specialist sign-off. |
| Approvals and gates | Product Owner authorization to run the listed tests and builds. Separate explicit authorization is needed for the local UI server/browser used by required T-S4-08; it is NOT GRANTED. Lack of authorization blocks the check rather than waiving it. Specialist reviews must remain valid for the implemented change set. |
| Verification environment | Local and offline suites, plus an explicitly authorized UI-only browser against stubbed APIs for T-S4-08. No database, Docker, provider or authenticated browser. |
| Rollback | Revert the documentation and test changes. No runtime state. |
| Out of scope | Database-backed, authenticated or cross-owner acceptance (S5), release or deployment decisions. |

### 7.5 S5 / P1C04-IMPL-05 — Persisted and authenticated acceptance

| Field | Content |
|---|---|
| Objective | Run the database-backed and authenticated cases (AC-C04-PROP-09, AC-C04-PROP-10, and the database part of AC-C04-PROP-05) in an authorized isolated environment. |
| User-visible behavior | None new; this slice validates real behavior. |
| Expected source changes | Possibly a new gated integration test, `services/api/src/services/tasks/manual-task.postgres.integration.test.ts`, following the existing `*.postgres.integration.test.ts` pattern and run only with `RUN_DB_INTEGRATION=true` under authorization. Optionally a browser acceptance script. No schema or migration. |
| Contracts and services to reuse | Existing integration-test conventions, the development identity adapter in a **non-production** API only, and existing Sequelize composition. |
| API, service and UI impact | None. |
| Persistence impact | Real reads and writes **only** in the authorized isolated test database, under the restricted `aios` role, using approved synthetic data and an approved cleanup protocol. Results under `postgres` or any administrator role are **not** accepted as evidence. |
| Validation and authorization | Proves owner, type and pending scoping in real SQL; verifies cross-owner denial with two approved synthetic identities. |
| Acceptance criteria | AC-C04-PROP-09, AC-C04-PROP-10, and the database part of AC-C04-PROP-05. |
| Test cases | **T-S5-01:** An edited pending task reloads with the persisted values. **T-S5-02:** A terminal record rejects the edit with 409 and is unchanged in the database. **T-S5-03:** Two required controlled races on separate database connections, reported separately: completion-wins (`completed`) and cancellation-wins (`cancelled`). Start each with a pending task and coordinate the competing requests so the terminal transition commits before the metadata update is evaluated. In each subcase the metadata response is 409; a fresh database read must match the post-transition snapshot for title, description, status, `completedAt` and `updatedAt`. Both subcases must pass under the restricted `aios` role; the fake-model result is not SQL atomicity evidence. **T-S5-04:** `updatedAt` advances; `status` and `completedAt` are unchanged by the edit. **T-S5-05:** A second owner gets 404 on read and edit, and the row is proven unchanged. **T-S5-06:** A non-manual row is inaccessible. **T-S5-07:** The authenticated browser journey (select, edit, save, reload) passes in a non-production environment. **T-S5-08:** Cross-owner denial is confirmed in the browser. |
| Regression risks and compatibility | The run must not touch development or production data. The isolation evidence must be current, not historical. |
| Security and privacy | Synthetic, non-personal content only. No credentials are printed. Least-privilege evidence is required. |
| Approvals and gates | **BLOCKED.** Requires AP-P1C04-DBA-01 and AP-P1C04-OPS-01, P1-DBROLE evidence for the restricted role, all five R1 readiness items (currently [NOT_READY](AIOS-P1-C01-R1-EXECUTION-RESULT.md#environment-readiness-evidence)), explicit Product Owner database/runtime authorization, and P1-INFRA if provisioning needs Docker or infrastructure action. P1-PRODAUTH and SEC-003 are needed for any production release but **not** for non-production acceptance. |
| Verification environment | Only an authorized, isolated, non-production PostgreSQL database and API, with an explicitly enabled non-production development identity and approved synthetic identities. |
| Rollback | Clean up the synthetic data and tear down the isolated environment under the approved Operations/DBA protocol. No production data is involved. |
| Out of scope | Production deployment, Keycloak/OIDC/BFF, load or performance testing, backup and retention policy changes. |

## 8. Cross-slice compatibility requirements

- `GET /api/v1/tasks`, `POST /api/v1/tasks` and the status-only
  `PATCH /api/v1/tasks/:id` keep their request and response contracts,
  status codes, idempotency and conflict semantics.
- The six-field DTO is the only task representation returned by every manual
  task endpoint.
- Do not add a new repository abstraction, task service, store, API client,
  route registration or backend.
- No `AppErrorCode` additions are required.
- No dependency, lockfile, configuration, migration, model or shared-types
  change is planned. If one turns out to be necessary, stop and request a
  decision.
- Offline evidence never closes AC-C04-PROP-09 or AC-C04-PROP-10.
- P1-C04 can be **ACCEPTED** only after S1-S4 are VERIFIED, S5 passes under
  authorized prerequisites, and the Product Owner makes an explicit acceptance
  decision. Without S5, the furthest honest disposition is PARTIAL.

## 9. First-slice readiness assessment

**First candidate slice:** S1 / P1C04-IMPL-01, owner- and type-scoped
manual-task detail (backend read).

Why S1 goes first:

- It is the lowest-risk change: read-only, with no write or race behavior.
- It establishes the ownership and not-found semantics that S2 and S3 reuse.
- It touches three existing files and needs no new file, dependency or
  configuration.
- Its API/service contract can be verified offline against fake models;
  persisted ownership and runtime behavior still require S5 evidence.

| Readiness criterion | Evidence | Result |
|---|---|---|
| Product Owner scope decision | [DEC-P1C04-01](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01), recorded 2026-12-01 | SATISFIED |
| Requirements traced to the slice | P1C04-PROP-01, plus P1C04-PROP-05/06/07 boundaries; [traceability](AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md#7-approved-scope-slice-traceability-2026-12-01) | SATISFIED |
| Targets exist and match the plan | Section 3 source audit | SATISFIED (source inspection only) |
| No schema, dependency or configuration change needed | Section 3; model and migration columns exist | SATISFIED (static) |
| Architecture review AP-P1C04-ARCH-01 | No reviewer evidence | **PENDING — blocking** |
| Security review AP-P1C04-SEC-01 | No reviewer evidence | **PENDING — blocking** |
| Privacy review AP-P1C04-PRIV-01 | No reviewer evidence. It applies because S1 adds an endpoint that returns task text. If the Privacy reviewer decides review is unnecessary for S1, that decision must itself be recorded as reviewer evidence. | **PENDING — blocking** |
| OI-C04-03 query policy | Recommended default only | OPEN; resolve with ARCH-01/SEC-01 |
| Separate Product Owner implementation authorization | This request explicitly prohibits source changes | **NOT GRANTED — blocking** |
| Authorization to run offline tests and typecheck | This request explicitly prohibits test runs and builds | **NOT GRANTED — blocking verification** |
| DBA, Operations and environment gates | Not used by offline S1 | NOT REQUIRED for S1 |
| P1-DBROLE, P1-RAG, P1-PRODAUTH, P1-INFRA, P1-LIVEAI, P1-AGENT-PUBLIC, SEC-003 | Not touched by S1 | NOT REQUIRED for S1; unchanged |

**Eligibility: NOT ELIGIBLE TO START — S1 is BLOCKED** pending
AP-P1C04-ARCH-01, AP-P1C04-SEC-01 and AP-P1C04-PRIV-01. A separate Product
Owner implementation authorization is also required. It should name S1, the
permitted offline verification commands and the stop point.

To unblock S1, record each reviewer's role, date, decision and conditions in
the approval register, then issue an explicit S1 implementation instruction.
A Product Owner decision cannot stand in for these reviews.

### 11. S1 review-package status update (2026-12-01)

This addendum preserves the earlier planning status above. The Product Owner
has since authorized S1 implementation **conditionally**, subject to all
applicable specialist decisions and their conditions. The authorization is
recorded in [approval register section 8](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#8-s1-specialist-review-requests-and-conditional-authorization-2026-12-01).
The Architecture, Security and Privacy requests are prepared; all three
remain `PENDING_REVIEW`. S1 is therefore still **BLOCKED and not eligible to
start**. OI-C04-03 remains unresolved.

Authorization to run the S1 offline API tests or root typecheck is separate
and remains **NOT GRANTED**. No test, build, typecheck or implementation is
authorized by the review-package preparation request.

## 10. Stop boundary

The planning work is complete when this sequence, the
[decision record](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01),
the [task register](AIOS-P1-C04-TASKS.md#8-implementation-task-register-2026-12-01),
the [traceability](AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md#7-approved-scope-slice-traceability-2026-12-01)
and the [planning result](AIOS-P1-C04-PLANNING-RESULT.md) are recorded.
**Stop. No application code may change until the specialist reviews are
recorded and the Product Owner separately authorizes implementation.**
