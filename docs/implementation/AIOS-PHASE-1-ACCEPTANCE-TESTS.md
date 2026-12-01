# AIOS Phase 1 — Acceptance Tests

The first three tables are historical evidence from the original slice.
`NOT_RUN` means no claim is made.

## Baseline checks

| ID | Requirement | Environment / versions | Preconditions and steps | Expected | Actual | Evidence | Status | Limitations |
|---|---|---|---|---|---|---|---|---|
| P1-BL-API-UNIT | Existing API unit behavior remains green. | Local Node/npm workspace; API unit selector sets `RUN_DB_INTEGRATION=false`. | Run `npm --workspace @aios/api run test:unit -- --test-concurrency=1`. | Zero failures; database-backed cases skipped by selector. | 259 tests; 252 passed, 7 skipped, 0 failed. | Command output from baseline run. | PASS | Does not verify PostgreSQL or restricted-role behavior. |
| P1-BL-WEB | Existing web tests remain green. | Local Angular/Vitest workspace. | Run `npm run web:test`. | All selected tests pass. | 2 files, 8 passed. | Command output from baseline run. | PASS | Does not prove browser integration or live API behavior. |
| P1-BL-TSC | Existing root TypeScript projects typecheck. | Local TypeScript workspace. | Run `npm run typecheck`. | Exit code 0. | Exit code 0. | Command output from baseline run. | PASS | Root command excludes Angular production build and runtime integration. |

## New acceptance cases

| ID | Requirement | Environment / versions | Preconditions and steps | Expected | Actual | Evidence | Status | Limitations |
|---|---|---|---|---|---|---|---|---|
| P1-ID-01 | Development identity cannot be enabled by default or in production. | Web/API unit tests. | Verify no header absent explicit non-production opt-in; reject invalid UUID; production cannot use dev header; identity is sent only to configured API base URL. | Fail-closed by default and production. | Four browser identity/interceptor tests pass; existing API authentication tests are included in unit suite. | `development-identity.service.spec.ts`; API authentication tests. | PASS | Does not establish production authentication. |
| P1-PROJ-01 | Project operations are owner-scoped and validated. | API service/route tests with fake repository. | Exercise list/create/get/update/archive/restore, malformed fields, and cross-owner lookup. | Correct owner isolation; no hard-delete behavior. | 7 tests pass (5 service and 2 route). | `project.service.test.ts`, `project.routes.test.ts`. | PASS | No actual database or migration test. |
| P1-PROJ-02 | Project UI handles data and errors without placeholder actions. | Angular component tests and local browser preview. | Exercise create, update, archive/restore and API error states; inspect route rendering. | Actions are explicit; no false success; accessible states. | 3 web tests pass. Browser route rendered; API requests returned 500 because API was not started and the page showed an error. | `projects.page.spec.ts`; local preview observation. | PASS | No DB-backed API operation or authenticated browser session. |
| P1-MEM-01 | Memory management uses existing user-scoped API only. | Angular component tests with mocked API and local browser preview. | Exercise list, explicit user-scope create, update, archive, and API error states. | No implicit capture; no cross-user identifiers supplied by UI. | 3 web tests pass. Browser route rendered; API requests returned 500 because API was not started and the page showed an error. | `memories.page.spec.ts`; local preview observation. | PASS | Production login is not available; API persistence not tested. |
| P1-HLT-01 | Dashboard displays live health data honestly. | Angular tests with health API stub and local browser preview. | Test ready, not-ready, unavailable, malformed 503, and not-configured dependency responses. | No fixed date or hard-coded service readiness claim. | 5 dashboard/health-service tests pass. Live preview reported unavailable when API process was not running. | `dashboard.page.spec.ts`; `health-api.service.spec.ts`. | PASS | Health readiness is not a production SLO or full observability check. |
| P1-REG-01 | All changed work preserves type safety and web build. | Local API/web build toolchain. | Run API unit tests, web tests, root typecheck, and `npm run web:build`. | All applicable checks pass; report skips accurately. | Root typecheck passed; API 266 total (259 pass, 7 skipped, 0 fail); web 23 pass; production build passed. | Final command output summarized in execution report. | PASS | No DB integration, Docker, or live-provider tests. |

## Gated tests

| ID | Requirement | Status | Why not run |
|---|---|---|---|
| P1-DB-01 | Restricted `aios` role connects with least privilege and passes DB-backed tests. | BLOCKED | Prior evidence used `postgres` administrator; restricted-role verification remains outstanding. |
| P1-RAG-01 | PostgreSQL vector retrieval works with approved pgvector version. | BLOCKED | PROMPT-027R V2 reports native pgvector absent; no extension installation or DB change is authorized. |
| P1-KC-01 | Isolated Keycloak/PostgreSQL startup and persistence. | BLOCKED | SR-005-R1.1 resource-capacity blocker and separate explicit experiment authorization remain unresolved. |
| P1-OIDC-01 | Production browser BFF/OIDC end-to-end authentication. | NOT_RUN | SEC-003 approvals and implementation authorization have not been granted. |
| P1-LIVE-01 | Live provider quality/cost/latency evaluation. | NOT_RUN | Provider activation and spend authorization absent; PROMPT-034 live evaluation is default-off. |
| P1-AGENT-01 | Public agent/tool execution and high-impact approval behavior. | NOT_RUN | No public execution authorization; PROMPT-042 is internal-only. |

## Continuation browser acceptance

Prerequisites: web and API running together; record direct and same-origin API
status, browser console and failed requests. For owner data, additionally require
an authorized isolated DB, existing synthetic owner and explicitly enabled
non-production identity. Never activate a paid provider to satisfy a test.
Capture screenshots of actual rendered pages, not fixture data.

| ID | Browser action | Pass condition (successful paths, not only rendering) |
|---|---|---|
| B01 | Open dashboard on desktop and narrow viewport. | Usable layout and keyboard controls; dependency and activity cards match actual responses, no false online/zero claims. |
| B02 | Visit each of 13 primary destinations and Projects, including direct URLs. | Distinct accessible headings, no wildcard fallback/broken links; unavailable capabilities have an explicit reason. |
| B03 | Start a conversation. | API creates a conversation owned by the active synthetic identity. |
| B04 | Send a message; inspect response, error/retry and stop behavior. | A real backend response appears if configured. A visible auth/provider failure tests the error path only. |
| B05 | Reopen conversation history; rename/archive where supported. | Reload retrieves the persisted conversation/messages and shows the recorded state. |
| B06 | Create/edit/archive/restore a synthetic project. | Reload and verify values and archived/active state. |
| B07 | Create/search/inspect/edit/archive a synthetic memory. | Reload confirms user-requested changes; no automatic capture or destructive delete. |
| B08 | Create a collection/source; upload a supported document, process and inspect it. | IDs/status/details come from the API. Check rejection of unsupported input; metadata search is not a semantic result. |
| B09 | Inspect Agents and Skills & Tools; view details and permissions where available. | Distinguish real catalog records, empty/error and unavailable operations; no unrestricted execution. |
| B10 | Create/inspect a task; try supported state changes. | Owner-scoped task survives reload; recorded status is not represented as automated work. |
| B11 | Open Workflows and Browser & Computer. | Verify any supported authoring/action independently; blocked execution has reason, with no active control or fake history. |
| B12 | Open Integrations, Settings and Security & Privacy. | Configured and reachable are distinguished; no token/secret exposed, no paid activation, preferences persist as advertised. |

For each case, report observed route/action, response or error, scope and
`PASS`, `FAIL`, `BLOCKED` or `NOT_RUN` in the [execution report](AIOS-PHASE-1-EXECUTION-RESULT.md).
Passing a negative-path assertion does not pass the corresponding success path.

### Observed browser outcomes

Guest Chrome against running Angular, Node and Python. Nine expected protected
401s; no transport failures, browser exceptions or 5xx. An authenticated
positive-path run was not authorized against a verified isolated test owner.

| Case | Result | What was actually observed |
|---|---|---|
| B01 | PASS (observed shell/readiness) | Desktop and 390×844 mobile dashboard showed Ready; no horizontal overflow on mobile. |
| B02 | PASS (navigation) | All 14 destinations showed their headings; keyboard command palette navigated to Privacy, mobile menu to Skills. Exhaustive direct-link and accessibility audits not run. |
| B03 | BLOCKED | From dashboard prompt to Assistant, Send showed the guest error; no owner conversation created. |
| B04 | BLOCKED (send/receive); PASS (draft handoff) | Chrome verified explicitly selected UTF-8 TXT/Markdown text insertion into the editable draft. No binary upload, persisted attachment, persisted message or provider chat reply. The separate Node→Python deterministic smoke is not a chat reply. |
| B05 | BLOCKED | Conversations rendered its guest error; authorized history, rename and archive not exercised in Chrome. |
| B06 | BLOCKED | Projects page showed protected-list error; create/edit/archive/restore and reload not run. |
| B07 | BLOCKED | Memory page showed protected-list error; authenticated CRUD/filtering and reload not run. |
| B08 | BLOCKED | Knowledge browse and attempted source creation showed guest errors. No authorized upload/process or semantic retrieval. |
| B09 | PASS (capability guides only) | Agents and Skills pages rendered; no operational catalog, permission changes or execution history was exposed. |
| B10 | BLOCKED | Task page and attempted create showed guest errors. No persisted task, state transition or worker execution. |
| B11 | PASS (tab-local scope) | Composed a manual sequential text workflow; input `line` followed by a whitespace-padded duplicate produced one `line`; Completed history shown. Browser & Computer guide rendered. No scheduler, server execution or host control. |
| B12 | PASS (guest/local scope) | Provider inspection required an authorized session; profile changed dashboard greeting, light/dark theme switched, and Privacy guide rendered. No authenticated adapter lookup, credential change or paid call in Chrome. |

The [current execution report](AIOS-PHASE-1-EXECUTION-RESULT.md#current-release-evidence)
links the browser runner, captured screens, startup commands and regression totals.

## P1-C01 observed outcomes — 2026-11-30

This run used the Angular development server only. The Node API was not started:
a distinct test database selector and historical isolated-test setup exist,
but current database existence/isolation and application-role privileges were
not reverified. The active application database configuration uses an
administrator account and development identity is disabled. No database
connection, user provisioning, migration, or protected write was attempted.

| ID | Check | Actual observation | Result |
|---|---|---|---|
| C01-B01 | Open `/assistant` at desktop size. | AIOS Assistant heading, history/search panel, composer, starter prompts, and navigation rendered in the guest UI. | PASS — UI only |
| C01-B02 | Responsive Assistant at 390×844. | Composer remained visible, layout switched to a column, and document scroll width equaled viewport client width (376 CSS px after scrollbar). | PASS — UI only |
| C01-B03 | Create a conversation. | Not attempted: no approved isolated synthetic identity/database and API intentionally not started. | BLOCKED |
| C01-B04 | Send a message and receive a response in-browser. | Not attempted for the same protected-persistence boundary. Deterministic generation and same-key recovery are covered by API service tests, not claimed as a browser reply. | BLOCKED |
| C01-B05 | Reopen history, rename, or archive. | Not attempted against a database. Conversation route/service ownership and mutation contracts are unit-tested. | BLOCKED |
| C01-B06 | Error, retry, regenerate, and cancellation behavior. | Angular and API tests passed; the browser did not exercise these API-dependent paths in this run. | PASS — automated tests; browser NOT_RUN |
| C01-B07 | Provider/model availability. | Configuration and adapter tests passed. No provider credentials/live call were used; browser did not request protected options. | PARTIAL |
| C01-B08 | Ownership boundary. | API tests passed for identity derived from request context, missing/production identity rejection, and owner-scoped service behavior. Database-backed cross-owner persistence was not run. | PASS — unit tests; DB NOT_RUN |

Captured guest screenshots: [desktop Assistant](phase-1-screenshots/p1-c01-assistant-guest-20261130.png)
and [mobile Assistant](phase-1-screenshots/p1-c01-assistant-mobile-guest-20261130.png).
They document rendering only, not a persisted conversation or model response.

## P1-C01-R1 environment and test outcomes — 2026-11-30

Read-only discovery found a separate test-database selector and historical
documentation of an isolated test database. It did not establish current
database existence, the active restricted-role privileges, or an existing
synthetic user. The active API development identity is disabled. The resulting
readiness classification is **NOT_READY**; conditional authenticated browser
steps 1–11 were not attempted.

| Check | Actual observation | Result |
|---|---|---|
| API unit tests | 276 tests: 269 passed, 7 skipped, 0 failed. The selector explicitly disables database integration. | PASS |
| Angular tests | 42 tests across 10 files passed; 0 failed. | PASS |
| Database integration | Not run. The integration selector targets a database and its conversation test creates/cleans user rows; this environment was not verified safe for those operations. | NOT_RUN |
| Authenticated browser acceptance | No API/database operation was attempted. Existing C01 guest screenshots are rendering evidence only. | BLOCKED |
| Live-provider response | No provider activation or call. | NOT_RUN |

The full prerequisite evidence and remaining gaps are recorded in
[AIOS-P1-C01-R1-EXECUTION-RESULT.md](AIOS-P1-C01-R1-EXECUTION-RESULT.md).

## P1-C01-LIVE-01 OpenAI integration outcomes — 2026-11-30

The existing OpenAI Responses adapter was reused. The installed SDK is
`openai@7.25.0` on Node `v26.13.1`. The adapter's existing `responses.create`
contract, request timeout/cancellation propagation, normalized response
handling, and `store: false` behavior were covered by the mocked API unit
suite. Backend configuration now prefers `OPENAI_MODEL`, falling back to
`OPENAI_DEFAULT_MODEL`; setting the model does not change the default
deterministic `test` provider route. The `.env.example` leaves
`OPENAI_API_KEY` blank and documents `gpt-6-luna` as the preferred model.

The Product Owner's final code-only decision explicitly prohibits live
OpenAI/Anthropic requests, provider credential testing, paid calls, and
spending. No live request or credential test was attempted.

| ID | Check | Actual observation | Result |
|---|---|---|---|
| LIVE-01-A01 | SDK and adapter | Existing SDK version resolved as `openai@7.25.0`; typecheck and mocked adapter calls to the Responses API contract passed. | PASS — automated |
| LIVE-01-A02 | Model configuration | `OPENAI_MODEL` precedence, legacy fallback, and empty default passed configuration tests. | PASS — automated |
| LIVE-01-A03 | Provider request storage | Mocked Responses request asserted `store: false`. | PASS — automated |
| LIVE-01-A04 | Provider credential boundary | API provider metadata test passed without returning credentials; no credential was added to Angular configuration. | PASS — automated |
| LIVE-01-A05 | Mocked provider/routing/error/timeout/cancellation tests | Focused API suite: 73 passed, 0 failed, 0 skipped; included both provider adapters, routing/fallback, normalized failures, timeout propagation, cancellation, and API metadata boundary. DB integration disabled. | PASS |
| LIVE-01-A06 | Full API unit suite | `npm.cmd --workspace @aios/api run test:unit -- --test-concurrency=1`: 277 total, 270 passed, 7 skipped, 0 failed; DB integration disabled. | PASS |
| LIVE-01-A07 | Angular tests and root TypeScript check | `npm.cmd run web:test`: 42 tests passed; `npm.cmd run typecheck` completed successfully. | PASS |
| LIVE-01-A08 | Live OpenAI/Anthropic requests and credential testing | Explicitly prohibited by Product Owner. No provider request, credential test, paid call, or spending was attempted. No live model response or compatibility claim. | NOT_AUTHORIZED |
| LIVE-01-A09 | Authenticated persisted chat | R1 readiness remains `NOT_READY`; no API/database startup or authenticated browser journey was attempted. | BLOCKED |

No live-provider response, paid-provider compatibility, or persisted
authenticated conversation is claimed. See the
[LIVE-01 execution result](AIOS-P1-C01-LIVE-01-EXECUTION-RESULT.md).

## P1-C02 observed outcomes — 2026-11-30

The UI check used the Angular development server only. The Node API was not
started because R1 readiness remains `NOT_READY`; the visible API errors are
environment errors, not successful CRUD or persistence evidence. No database,
migration, provider, or identity configuration was accessed or changed.

| ID | Requirement | Actual observation | Result |
|---|---|---|---|
| C02-MEM-01 | Memory overview, filters, exact-key search, pagination, details, create/edit/archive/restore contracts. | Seven focused page tests passed with mocked APIs. Create sends `USER_EXPLICIT`; edit fetches the latest record and preserves structured JSON; archive requires confirmation. | PASS — mocked UI tests |
| C02-MEM-02 | Owner-scoped overview and restore API behavior. | Memory service and route tests passed with repository/service fakes, including authenticated request context, missing authentication, empty-body validation, restore idempotency, and conflicts. | PASS — unit tests only |
| C02-CTX-01 | Compose separate user/project/conversation memories and project context with provenance and bounded output. | Context-composition and orchestrator tests passed. Prompt serialization excludes internal IDs; oversized memory/project data is omitted within limits; unavailable sources are labelled; chat continues on optional-source failures. | PASS — unit tests |
| C02-CTX-02 | Do not imply semantic knowledge retrieval or automatic memory capture. | The page says capture is explicit and exact-key search is not semantic; context composition reports knowledge retrieval unavailable. No citations or tool calls were added. | PASS — source and rendered UI |
| C02-BR-01 | Render Memory and fit narrow mobile view. | `/memories` rendered in the local Angular preview. At 390×844, document width was 376 CSS px and horizontal overflow was false. Overview/list API calls returned errors because Node API was not running. | PARTIAL — rendering only |
| C02-PERSIST-01 | Authenticated memory lifecycle persists and reloads for an isolated synthetic owner. | Not attempted; no isolated database/identity was positively verified. | BLOCKED |
| C02-RAG-01 | Retrieve semantically relevant knowledge with real citations. | No retrieval strategy or approved vector environment is wired for this path; no semantic result is claimed. | BLOCKED |
| C02-REG-01 | Regression verification. | `npm --workspace @aios/api run test:unit`: 289 total, 282 passed, 7 DB/integration tests skipped, 0 failed (`RUN_DB_INTEGRATION=false`). `npm --workspace @aios/web run test`: 46 passed across 10 files. `npm run typecheck` and `npm --workspace @aios/web run build` passed. | PASS — offline/unit scope |

P1-C02 remains **PARTIAL** because authenticated persistence and positive-path
browser acceptance were not verified. These results do not alter P1-C01 or
R1's `NOT_READY` disposition.

## P1-C03 outcomes 2026-12-01

No API server, database, migration, container, or live AI provider was used.
The browser check used the Angular development server alone; API-dependent
requests were expected to fail without the protected backend.

| ID | Requirement | Actual observation | Result |
|---|---|---|---|
| C03-AUDIT-01 | Audit current Knowledge, RAG, embedding, UI and Assistant-context architecture before implementation. | Confirmed reusable source/document ingestion, owner-scoped listing, four UTF-8 text processors, deterministic chunking, embedding/RAG contracts, and P1-C02's distinct unavailable knowledge source. No collection model exists. | PASS — source/documentation audit |
| C03-LIFECYCLE-01 | Update/archive sources and apply owner-scoped document metadata filters. | Service and route tests passed; title/status/content-type filters are bounded and apply only within an active owned source. | PASS — offline unit tests |
| C03-DETAIL-01 | Inspect a current document and extracted content safely. | Owner-scoped detail returns metadata and a preview limited to five saved chunks and 4,000 characters; cross-owner lookup is not found. Raw files/paths are not returned. | PASS — mocked service/route tests |
| C03-PROCESS-01 | Preserve supported extraction, versioning and deterministic chunking behavior. | Reused existing TXT, Markdown, JSON, CSV processors, immutable versions and deterministic chunker; API unit suite passed. No DB persistence was exercised. | PASS — offline unit tests; DB acceptance NOT_RUN |
| C03-SEARCH-01 | Distinguish metadata search from exact-text/semantic retrieval. | UI labels title/status/type filtering as metadata-only and states semantic retrieval/citations are unavailable. No chunk-text or vector search was added. | PASS — UI and API contract |
| C03-ASSISTANT-01 | Preserve separate context sources and avoid invented citations. | P1-C02 continues to mark knowledge unavailable. No retrieved content or citations are passed to Assistant. | PASS — existing context contract preserved |
| C03-UI-01 | Render Knowledge Studio at desktop and mobile widths. | Desktop/mobile screenshots were captured in-session; page rendered at 390×844 with document/client width both 376 CSS px. API call failed because API was stopped; no positive CRUD journey was attempted. | PARTIAL — browser rendering only |
| C03-REG-01 | Run safe API, Angular, type and build checks. | API: 293 tests, 286 passed, 7 database/integration tests skipped, 0 failed. Angular: 50 passed. Root typecheck and Angular production build passed. | PASS — offline/unit scope |
| C03-COLLECTION-01 | Manage persisted first-class collections. | No collection model exists and schema/migrations are outside authorization. Existing sources remain accurately named and are not represented as collections. | BLOCKED |
| C03-RAG-01 | Verify native pgvector retrieval and real citations. | No retrieval strategy/vector store is wired; PROMPT-027R V2 documents the pgvector blocker. No DB connection or similarity simulation was used. | BLOCKED |
| C03-PERSIST-01 | Verify authenticated persistence and cross-owner isolation after reload. | Not attempted: no approved isolated database/synthetic-user browser setup was verified. | BLOCKED |

P1-C03 remains **PARTIAL**. The seven API integration skips were not run,
browser rendering is not authenticated acceptance, and no semantic retrieval
or production-readiness claim is made. Stop at P1-C03 pending Product Owner
review.
