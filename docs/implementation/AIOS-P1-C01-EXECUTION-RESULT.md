# AIOS P1-C01 — Execution Result

**Disposition: `PARTIAL` — P1-C01 is not complete.** The existing Assistant
workspace and supported conversation/orchestration/provider contracts were
audited and reused. Authenticated persistence and a live-provider browser reply
remain unverified and are not represented as working acceptance journeys.

## Audit findings

- **Assistant UI:** `apps/web/src/app/features/conversations/conversations.page.ts`
  is shared by `/assistant` and `/conversations`. It includes title search,
  paged history, new conversation, rename/archive, Markdown/code rendering,
  copy, feedback, retry/regenerate, disconnect cancellation, progress status,
  project context, and explicit unavailable-capability messaging.
- **Conversation API and persistence:** Express conversation routes derive the
  user from authenticated request context. The Conversation/Message services
  and repositories use owner-scoped reads, bounded history, message persistence,
  retry idempotency, archive, and feedback. No schema migration was needed or
  run for this task.
- **Orchestration:** `/api/v1/ai/orchestrate` enforces authenticated context,
  supports JSON or NDJSON progress frames (not token streaming), propagates
  disconnect cancellation, and returns a completed persisted message pair.
- **LLM adapters:** Node exposes a provider-neutral interface and routing for
  the deterministic `test`, OpenAI, and Anthropic adapters. The test adapter
  emits deterministic text and is visibly labelled as non-live output in the
  UI. Provider error normalization, timeouts, cancellation, configured
  fallback, usage metadata, and routing are covered by tests. Adapters being
  registered does not establish provider credentials or availability.
- **Python engine:** The FastAPI engine exposes separate deterministic/model
  inference contracts. It is not a conversational LLM adapter and its
  deterministic inference is not claimed as an Assistant reply.
- **Context boundaries:** Existing memory-context composition is bounded by
  orchestration. The chat composer does not invoke knowledge retrieval, agents,
  tools, task creation, or workflow execution; it presents that boundary
  explicitly. No citations or simulated tool calls were added.

## Environment and safety decision

The local environment was checked without printing secret values or connecting
to PostgreSQL. A separate test-database selector and historical isolated-test
bootstrap are documented, but current database existence/isolation and
application-role privileges were not reverified. The active application
database configuration uses a PostgreSQL administrator account, and the API
development-identity flag is disabled. An isolated Angular configuration file
exists, but it does not establish an isolated database or synthetic user.
Therefore the Node API was not started, no database was changed, and
authenticated positive-path persistence is **BLOCKED**. See the [R1 readiness
follow-up](AIOS-P1-C01-R1-EXECUTION-RESULT.md).

The configured LLM route is the deterministic test adapter. No live provider
credentials were available in the active configuration; no external provider
was activated or contacted. Live-provider output and evaluation are **NOT_RUN**
pending separate authorization.

## Completed

- Audited the existing Angular pages, conversation and orchestration routes,
  models, provider adapters, Python engine, owner checks, migrations, and test
  coverage before making changes.
- Kept and reused the pre-existing Assistant experience and API contracts; no
  replacement/mock backend was introduced.
- Added a focused UI regression assertion that the deterministic adapter is
  explicitly labelled “not a live LLM.”
- Captured guest-only Assistant screenshots at desktop and 390×844 mobile
  sizes:
  - [Desktop](phase-1-screenshots/p1-c01-assistant-guest-20261130.png)
  - [Mobile](phase-1-screenshots/p1-c01-assistant-mobile-guest-20261130.png)
- Verified desktop rendering at 1366×900 and mobile rendering with a 390×844
  viewport. Mobile document width matched the viewport client width, and the
  workspace switched to a column layout.

## Partial

- Conversation creation, message submission, persisted history, rename, and
  archive are implemented against authenticated APIs and covered at the
  component/service/route contract level. The authenticated Node-to-database
  positive path was not exercised in this environment.
- Deterministic response generation and idempotent retry are covered by API
  service tests. No end-to-end browser chat reply was observed.
- Provider routing and local `test` availability are implemented; no live
  provider response was evaluated.
- Browser validation covered Assistant rendering only. Protected mutations and
  provider-option requests were not sent from the browser.

## Blocked

- Authenticated persisted conversation journeys and browser ownership checks:
  no verified approved isolated synthetic-user database was available.
- Cross-owner database integration: no DB integration test was run.
- Do not enable the development identity profile against the current database,
  use the configured administrator as an application account, or provision a
  user to clear this blocker.

## Not run

- Node API and Python engine were not started together with the web client;
  starting the API would use the unverified database configuration.
- Browser create/send/reopen/rename/archive, browser error/retry, and browser
  response receipt were not run.
- Live OpenAI/Anthropic calls, paid-provider evaluation, DB integration,
  migrations, and production OIDC/Keycloak changes were not run.

## Verification

| Check | Result |
|---|---|
| `npm.cmd --workspace @aios/api run test:unit -- --test-concurrency=1` | PASS — 276 tests; 269 passed, 7 skipped, 0 failed. Includes conversation API/service, orchestration, provider, and authorization tests. Database integration remained skipped. |
| `npm.cmd run web:test` | PASS — 42 tests across 10 files, including Assistant component tests. |
| `npm.cmd run typecheck` | PASS — root TypeScript projects. |
| `npm.cmd run web:build` | PASS — Angular production build; initial bundle 331.90 kB raw. |
| `py -3.14 -m pytest services\\ai-engine\\tests` | PASS — 21 tests. Python 3.14 emitted dependency deprecation/field warnings. |
| Browser Assistant | PASS — desktop/mobile rendering only; screenshots above. Protected success paths blocked. |
| Database-backed API / authenticated browser journey | BLOCKED — no verified isolated synthetic-user environment. |
| Live-provider response | NOT_RUN — no separate activation/evaluation authorization. |

## Release decision

Do **not** mark P1-C01 complete: authenticated persistence and browser
positive-path evidence are still required when an approved isolated synthetic
environment is available. The Assistant UI and tested deterministic backend
contracts are not evidence of a live LLM response or a persisted authenticated
conversation. Stop here and wait for review before P1-C02.

## R1 readiness follow-up — 2026-11-30

The R1 read-only discovery classified the environment **NOT_READY**. The test
database name is separately configured and prior documentation records a
test-database bootstrap, but current isolation and least-privilege access were
not established. The active application connection configuration is
administrator-class; no current synthetic account was identified. The API
development-identity flag is off. No database connection, API startup, or
conditional browser test was attempted.

R1 reran the API unit suite (276 total; 269 passed, 7 skipped, 0 failed) and
Angular tests (42 passed, 0 failed). Database integration remained unrun.
P1-C01 remains **PARTIAL**. See the [R1 execution result](AIOS-P1-C01-R1-EXECUTION-RESULT.md).

## LIVE-01 follow-up — 2026-11-30

The existing OpenAI Responses adapter was retained. `OPENAI_MODEL` is now the
preferred backend model setting, with `OPENAI_DEFAULT_MODEL` as a compatible
fallback; default routing remains on the deterministic test provider. Mocked
API tests, the Angular suite, and root TypeScript check passed. The installed
`openai@7.25.0` SDK and Node `v26.13.1` were verified locally.

The Product Owner's final decision marks live connectivity and credential
testing **NOT_AUTHORIZED**; no provider request, credential test, paid call, or
spending was attempted. The focused mocked provider/routing/error/timeout/
cancellation suite passed (73/73). No database/API startup or authenticated
browser test was attempted because the R1 environment remains `NOT_READY`.
P1-C01 remains **PARTIAL**. See the
[LIVE-01 execution result](AIOS-P1-C01-LIVE-01-EXECUTION-RESULT.md).
