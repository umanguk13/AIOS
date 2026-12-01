# AIOS P1-C04 / OJ-A1 / OJ-A4 — Traceability and Acceptance Plan

**Suite ID:** AIOS-P1-C04-TRACE-001  
**Status:** Proposed verification plan; no tests executed for this specification preparation  
**Prepared:** 2026-12-01

## 1. Requirement-to-design-to-task traceability

| Requirement | Design section | Implementation task (proposed) | Acceptance cases |
|---|---|---|---|
| P1C04-SCOPE-001 | [P1-C04 scope control](AIOS-P1-C04-SPEC.md#1-purpose-and-scope-finding) | P1C04-IMPL-00 (blocked) | AC-SCOPE-01 |
| OJA1-REQ-01, OJA1-REQ-14 | [P1-C04 design boundaries](AIOS-P1-C04-ARCHITECTURE-DESIGN.md#3-contract-placement) | OJA1-IMPL-01 | AC-A1-01, AC-A1-15 |
| OJA1-REQ-02, OJA1-REQ-03, OJA1-REQ-04 | OJ-A1 [streaming requirements](../sdd/features/oj-a1-inference-provider/spec.md#2-requirements); [lifecycle design](AIOS-P1-C04-ARCHITECTURE-DESIGN.md#4-proposed-oj-a1-request-lifecycle) | OJA1-IMPL-02 | AC-A1-02..04 |
| OJA1-REQ-05, OJA1-REQ-06, OJA1-REQ-07, OJA1-REQ-12 | OJ-A1 [health/model/config requirements](../sdd/features/oj-a1-inference-provider/spec.md#2-requirements) | OJA1-IMPL-01 | AC-A1-05..07 |
| OJA1-REQ-08, OJA1-REQ-09, OJA1-REQ-10 | OJ-A1 [locality/fallback/error requirements](../sdd/features/oj-a1-inference-provider/spec.md#2-requirements) | OJA1-IMPL-03 | AC-A1-08..10 |
| OJA1-REQ-11, OJA1-REQ-13 | OJ-A1 [cancellation/observability requirements](../sdd/features/oj-a1-inference-provider/spec.md#2-requirements); OJ-A4 | OJA1-IMPL-02, OJA1-IMPL-04 | AC-A1-11..13 |
| OJA4-REQ-01, OJA4-REQ-02, OJA4-REQ-03, OJA4-REQ-04 | OJ-A4 [taxonomy and content policy](../sdd/features/oj-a4-trace-privacy/spec.md#2-policy-requirements), §3–4 | OJA4-IMPL-02 | AC-A4-01..04 |
| OJA4-REQ-05, OJA4-REQ-06, OJA4-REQ-07, OJA4-REQ-08 | OJ-A4 [identity/access/storage/retention](../sdd/features/oj-a4-trace-privacy/spec.md#2-policy-requirements), §5 | OJA4-IMPL-01, OJA4-IMPL-04 | AC-A4-05..08 |
| OJA4-REQ-09, OJA4-REQ-10, OJA4-REQ-11, OJA4-REQ-12, OJA4-REQ-13, OJA4-REQ-14 | OJ-A4 [redaction/delivery/metrics](../sdd/features/oj-a4-trace-privacy/spec.md#2-policy-requirements), §6 | OJA4-IMPL-02, OJA4-IMPL-03 | AC-A4-09..14 |

## 2. P1-C04 scope acceptance

| Test ID | Requirement | Given / When / Then | Level | Test path / command | Required result |
|---|---|---|---|---|---|
| AC-SCOPE-01 | P1C04-SCOPE-001 | Given the repository task list contains a continuation row C4 and the C03 report has a stop-before-C04 instruction, when scope is reviewed, then C4 is not treated as P1-C04 and no unapproved feature is assigned to P1-C04. | Documentation review | Compare `AIOS-PHASE-1-TASKS.md`, C03 report, roadmap and this package. | P1-C04 functional scope stays unresolved until explicit PO decision. |
| AC-SCOPE-02 | P1C04-SCOPE-001 | Given no PO scope decision, when proposed tasks are reviewed, then only scope clarification and separate OJ-A1/OJ-A4 documentation/review tasks are present; no P1-C04 source implementation is authorized. | Governance review | Decision register and task register. | No unauthorized implementation scope. |

## 3. OJ-A1 implementation acceptance cases (not run)

| Test ID | Requirement | Given / When / Then | Level | Evidence target | Required result |
|---|---|---|---|---|---|
| AC-A1-01 | OJA1-REQ-01, OJA1-REQ-14 | Given a provider adapter returns vendor-specific data, when the LLM service responds, then only normalized AIOS types cross the service boundary and no Python/application persistence boundary changes. | Unit / architecture | Existing `services/api/src/services/llm/*test.ts`; Node-Python contract review. | No vendor SDK object/credential escapes; Python remains separate. |
| AC-A1-02 | OJA1-REQ-02 | Given a non-streaming provider, when used through existing `generate`, then behavior remains compatible and streaming is not advertised. | Unit / compatibility | `services/api/src/services/llm/` tests. | Existing generation contract remains green; capability is truthful. |
| AC-A1-03 | OJA1-REQ-03 | Given valid stream events, when consumed, then order is STARTED, zero or more DELTA, and exactly one terminal event; final usage/finish reason are preserved when supplied. | Unit / API contract | New focused LLM stream tests; route tests only after transport approved. | No duplicate terminal or raw provider event. |
| AC-A1-04 | OJA1-REQ-04 | Given an eligible error before the first delta versus after a delta, when fallback is configured, then pre-delta retry follows approved policy, while post-delta failure terminates without a second provider call. | Unit / security | LLM router/stream tests with fake providers. | Bounded attempt count; no silent stream restart. |
| AC-A1-05 | OJA1-REQ-05 | Given a provider is configured but not probed, when metadata is listed, then health is `CONFIGURED_UNCHECKED` (or approved equivalent), not a false reachable/ready result. | Unit | Provider metadata tests. | No hidden network request or credential leak. |
| AC-A1-06 | OJA1-REQ-06, OJA1-REQ-12 | Given duplicate, unknown, over-claimed or malformed provider/model metadata, when configuration is composed, then startup/composition rejects it before any provider call. | Unit | Routing configuration and registry tests. | Fail-closed validation; secrets absent from diagnostics. |
| AC-A1-07 | OJA1-REQ-07 | Given an unknown model or unsupported capability, when routing is attempted, then the candidate is rejected; no auto-discovery or default-true `canServe` assumption is used. | Unit / security | Routing tests. | No provider dispatch. |
| AC-A1-08 | OJA1-REQ-08 | Given trusted endpoint locality differs from request-supplied metadata, when routing evaluates, then only configured locality is used; unknown locality is not treated as local. | Unit / security | Routing policy tests. | Client cannot relabel egress. |
| AC-A1-09 | OJA1-REQ-09 | Given a local primary and cloud fallback with no explicit crossing authorization, when the primary is transiently unavailable, then no cloud request occurs. | Unit / security | Router tests using call counters. | Zero cross-class calls by default. |
| AC-A1-10 | OJA1-REQ-10 | Given a typed context-limit failure, when the router handles it, then it does not use ordinary transient fallback; any approved larger-context route remains within policy/locality. | Unit | Error-mapping and router tests. | Correct typed error and zero unauthorized fallback attempts. |
| AC-A1-11 | OJA1-REQ-11 | Given cancellation before and during generation/stream, when abort propagates, then the request ends as `LLM_CANCELLED` and no additional provider attempt occurs. | Unit / API integration | Mock adapter signal tests; API tests if streaming route approved. | Upstream cancellation observed; no success-shaped response. |
| AC-A1-12 | OJA1-REQ-11 | Given an expired deadline or timeout, when generation/stream runs, then it returns the normalized timeout outcome and stops consuming upstream work where supported. | Unit | Mock timeout tests. | Bounded duration and no retry outside policy. |
| AC-A1-13 | OJA1-REQ-13 | Given prompt/response/error sentinels, when logs and telemetry are captured, then none appear; only allowlisted metadata and stable error codes remain. | Security / privacy | Logger/telemetry tests. | No content, credential or raw-error leakage. |
| AC-A1-14 | OJA1-REQ-06 | Given an unconfigured discovered model or a model entry with over-claimed capabilities, when the configured catalog is listed/validated, then the entry is not activated and no secret-bearing fields are returned. | Unit / security | Catalog, configuration and serializer tests. | Only configured, allowlisted model metadata is exposed. |
| AC-A1-15 | OJA1-REQ-01, OJA1-REQ-14 | Given design review, when component ownership is checked, then Node remains LLM gateway, Angular remains provider-credential-free, Sequelize/PostgreSQL remain persistence stack and Python boundary remains unchanged. | Architecture review | Architecture docs and future change set. | No duplicated runtime/backend or ORM. |

## 4. OJ-A4 implementation acceptance cases (not run)

| Test ID | Requirement | Given / When / Then | Level | Evidence target | Required result |
|---|---|---|---|---|---|
| AC-A4-01 | OJA4-REQ-01 | Given an unrecognized event name or schema version, when event validation runs, then it is rejected or safely dropped per approved policy. | Unit | Event schema tests. | Closed taxonomy and bounded versioning. |
| AC-A4-02 | OJA4-REQ-02, OJA4-REQ-09 | Given an unknown, nested, oversized or high-cardinality metadata field, when serialization runs, then it is rejected/omitted and cannot expand the allowlist. | Unit | Serializer tests. | Only bounded typed fields. |
| AC-A4-03 | OJA4-REQ-03, OJA4-REQ-04 | Given unique sentinels in prompt, response, stream delta, retrieved text, tool payload and credential, when telemetry/log events are produced, then no sentinel appears. | Privacy / security | Sentinel tests on every sink. | Zero prohibited content leakage. |
| AC-A4-04 | OJA4-REQ-04 | Given normal generation, when diagnostic capture is not separately approved, then no content archive or full-text trace index is written. | Architecture / unit | Configuration and sink tests. | Content retention remains off/nonexistent. |
| AC-A4-05 | OJA4-REQ-05 | Given a spoofed user/tenant in request metadata, when event identity is populated, then only trusted server identity is used; unresolved identity does not fabricate an owner. | Security | Context-resolution tests. | Correct owner/tenant boundary. |
| AC-A4-06 | OJA4-REQ-06 | Given a user/operator requests telemetry, when access is evaluated, then owner/tenant scope and purpose policy apply; unauthorized cross-owner reads are denied and access is auditable. | Security / DB integration | Authorization tests; authorized isolated DB if persistence exists. | Denial and audit evidence. |
| AC-A4-07 | OJA4-REQ-07 | Given an unapproved telemetry sink or external analytics client, when composition starts, then no event is sent to it or persisted outside approved AIOS boundaries. | Configuration / security | Composition and dependency tests. | No implicit sink. |
| AC-A4-08 | OJA4-REQ-08 | Given an undecided retention period, when specification/config is reviewed, then no duration is described as Product Owner-approved and no 365-day value is copied. | Documentation/governance | Decision register and config review. | Retention remains explicit open decision. |
| AC-A4-09 | OJA4-REQ-09, OJA4-REQ-13 | Given exception messages containing secrets, prompts, SQL, stack traces or paths, when diagnostics are normalized, then only stable codes and approved metadata remain. | Unit / security | Error/logging tests. | No sensitive error echo. |
| AC-A4-10 | OJA4-REQ-10 | Given telemetry sink failure, when generation proceeds, then no fabricated telemetry success occurs and request behavior follows approved non-blocking policy; protected action audit failure remains a separate fail-closed denial. | Failure injection / security | Mock sink and authorization tests. | No semantic confusion between audit and telemetry. |
| AC-A4-11 | OJA4-REQ-11 | Given providers with and without usage and streaming timing, when metrics are emitted, then unavailable values remain unknown and chunk inter-arrival is not mislabeled token-level ITL. | Unit | Deterministic clock and usage fixtures. | Metrics definitions match observations. |
| AC-A4-12 | OJA4-REQ-12 | Given a versioned rate table and usage, when cost is computed, then expected currency/amount/version is emitted; missing price or partial usage is null/unknown. | Unit | Cost calculator tests, if separately authorized. | No zero-shaped unknown cost. |
| AC-A4-13 | OJA4-REQ-08 | Given a final approved retention/deletion policy, when an authorized deletion job runs, then primary records and approved indexes/backups follow that policy with measurable evidence. | Integration / operations | Authorized isolated persistence/backup environment. | Exact approved deadlines and evidence; blocked until policy exists. |
| AC-A4-14 | OJA4-REQ-14 | Given no separate secondary-purpose approval, when training/analytics consumers are composed, then no traces are exported or used for training or third-party analytics. | Architecture / dependency review | Dependency/composition tests. | No secondary use. |

## 5. Verification environment and current outcome

All AC-A1 and AC-A4 cases above are **NOT RUN**; they describe a later
implementation. This specification preparation used repository reads only.
No application process, tests, database, Docker, Keycloak, provider,
credentials or external service was used.

The only acceptance completed in this package is documentation verification:
scope ambiguity is explicitly recorded, requirements link to design/tasks,
and mandatory gates are preserved. See the
[preparation report](AIOS-P1-C04-SPEC-PREPARATION-RESULT.md).

## 6. Phase 0 candidate acceptance (2026-12-01)

The current request explicitly excludes OJ-A1/A4 implementation. All AC-A1
and AC-A4 cases above remain separate, NOT RUN and unauthorized. The cases
below trace only to [candidate v1](AIOS-P1-C04-SPEC.md#93-candidate-requirements-all-proposed).
They are not accepted P1-C04 requirements and no application tests were run.

| Candidate requirement | Design | Implementation task | Proposed cases |
|---|---|---|---|
| P1C04-PROP-01 | [Manual-task boundary](AIOS-P1-C04-ARCHITECTURE-DESIGN.md#10-phase-0-candidate-boundary-2026-12-01) | Unassigned; Phase 1 awaits scope approval | AC-C04-PROP-01, AC-C04-PROP-04 |
| P1C04-PROP-02 | Same candidate boundary | Unassigned; scope blocked | AC-C04-PROP-02, AC-C04-PROP-03 |
| P1C04-PROP-03 | Same candidate boundary | Unassigned; scope blocked | AC-C04-PROP-04, AC-C04-PROP-05 |
| P1C04-PROP-04 | Same candidate boundary | Unassigned; scope blocked | AC-C04-PROP-06 |
| P1C04-PROP-05 | Same candidate boundary | Unassigned; scope blocked | AC-C04-PROP-07 |
| P1C04-PROP-06 | Same candidate boundary | Unassigned; scope blocked | AC-C04-PROP-07, AC-C04-PROP-08 |
| P1C04-PROP-07 | [Acceptance boundary](AIOS-P1-C04-SPEC.md#95-acceptance-and-stop-boundary) | Unassigned; scope blocked | AC-C04-PROP-09, AC-C04-PROP-10 |

| Case ID | Requirement | Proposed measurable result | Level / evidence target | Current result |
|---|---|---|---|---|
| AC-C04-PROP-01 | P1C04-PROP-01 | Fresh owned manual-task GET returns exactly id, title, description, status, createdAt, updatedAt; terminal tasks remain readable, not editable. | Fake-model service and HTTP route contract tests | NOT_RUN; scope not approved |
| AC-C04-PROP-02 | P1C04-PROP-02 | Pending title/description patch returns saved values; omitted fields stay unchanged, null clears description, and other domain fields are not written. | Fake-model service / HTTP contract | NOT_RUN; scope not approved |
| AC-C04-PROP-03 | P1C04-PROP-02 | Trimmed title lengths 1 and 300 and description lengths 0 and 4000 are valid; blank/301-character title, 4001-character description, wrong types, empty patch and non-allowlisted fields return 400 without writes. | Service validation / route contract | NOT_RUN; scope not approved |
| AC-C04-PROP-04 | P1C04-PROP-01, P1C04-PROP-03 | Missing identity returns 401; malformed UUID returns 400 for an authenticated request; absent, foreign-owner and non-manual IDs return indistinguishable 404s on read/edit. No protected row is changed. | Mocked route/service authorization tests; not a DB isolation claim | NOT_RUN; scope not approved |
| AC-C04-PROP-05 | P1C04-PROP-03 | Completion/cancellation winning a race causes metadata update to return 409 and leave the terminal record unchanged. All successful metadata updates use the owner/type/id/pending predicate; same-owner pending metadata edits follow the proposed last-write-wins rule. | Controlled model-fake race fixture; later DB race verification | NOT_RUN; scope not approved; DB part blocked |
| AC-C04-PROP-06 | P1C04-PROP-04 | Selecting fetches latest detail; save/discard work; loading/saving/error states are visible; duplicate save is disabled; failures preserve drafts without a success notice; terminal tasks are read-only. Keyboard controls and narrow layout remain usable. | Angular page/API tests; later authorized manual UI acceptance | NOT_RUN; scope not approved |
| AC-C04-PROP-07 | P1C04-PROP-05, P1C04-PROP-06 | Existing list/create/cursor and status-only PATCH behavior remains compatible, including same-terminal idempotency and conflicting-terminal 409. No agent/tool/provider dispatch, payload exposure or new persistence/identity path. | Existing task-route regressions, new focused tests and change review | NOT_RUN; scope not approved |
| AC-C04-PROP-08 | P1C04-PROP-06 | Relevant tests, root typecheck and Angular build pass; diff contains no schema, dependency, configuration or OJ change. Text renders without HTML execution and task-content sentinels do not appear in newly introduced logs. | Frontend/type/build checks and security-oriented diff/contract review | NOT_RUN; scope not approved |
| AC-C04-PROP-09 | P1C04-PROP-07 | Approved synthetic owner reads/edits a pending task and reloads the actual PostgreSQL-backed result; terminal protection and concurrent finish behavior hold under the restricted role. | Database-backed integration and authenticated browser/manual acceptance | BLOCKED; no DB authorization, restricted-role or isolated identity readiness |
| AC-C04-PROP-10 | P1C04-PROP-07 | A second synthetic owner cannot read/edit the first owner's task; non-manual rows stay inaccessible; denied writes are proven absent in the authorized test database. | Database-backed cross-owner/type tests and authenticated browser denial | BLOCKED; no approved environment or test identities |

AC-SCOPE-01 and AC-SCOPE-02 remain documentation/governance checks. This
Phase 0 adds a candidate and decision request only; it does not assign
functional implementation tasks or authorize source changes. Their observed
outcome and the document-validation evidence are recorded in the
[Phase 0 execution report](AIOS-P1-C04-EXECUTION-RESULT.md).

## 7. Approved-scope slice traceability (2026-12-01)

This section is append-only; section 6 is preserved as history. On 2026-12-01
the Product Owner approved candidate v1
([DEC-P1C04-01](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01)).
P1C04-PROP-01 through P1C04-PROP-07 are now approved requirements, and
AC-C04-PROP-01 through AC-C04-PROP-10 are their acceptance cases. The IDs are
unchanged. The test-case IDs below are defined in the
[implementation sequence](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md#7-slice-details).
**No test has been written or run.**

### 7.1 Requirement → slice → acceptance → test cases

| Approved requirement | Slice / task | Acceptance cases | Planned test cases | Maximum evidence before S5 |
|---|---|---|---|---|
| P1C04-PROP-01 (owner-scoped detail) | S1 / P1C04-IMPL-01; consumed by S3 / P1C04-IMPL-03 | AC-C04-PROP-01, AC-C04-PROP-04 | T-S1-01 to T-S1-06, T-S3-03 | Fake-model HTTP contract (offline) |
| P1C04-PROP-02 (pending title/description correction and validation) | S2 / P1C04-IMPL-02 | AC-C04-PROP-02, AC-C04-PROP-03 | T-S2-01 to T-S2-06, T-S2-10 | Fake-model HTTP contract (offline) |
| P1C04-PROP-03 (atomic pending predicate, 409, last-write-wins) | S2 / P1C04-IMPL-02 (fake); S5 / P1C04-IMPL-05 (database) | AC-C04-PROP-04, AC-C04-PROP-05 | T-S2-07 to T-S2-11; T-S5-02 to T-S5-04. T-S2-08 and T-S5-03 each require completion-wins and cancellation-wins subcases, reported separately. | Predicate and value assertions only; SQL atomicity needs S5 (D-09) |
| P1C04-PROP-04 (detail and edit UX) | S3 / P1C04-IMPL-03; S4 / P1C04-IMPL-04 | AC-C04-PROP-06 | T-S3-01, T-S3-03 to T-S3-09, T-S4-07; required T-S4-08 | Component and API-client tests plus required UI-only keyboard/narrow-viewport evidence; browser execution separately authorized or the check remains BLOCKED |
| P1C04-PROP-05 (existing contracts preserved, no dispatch or payload exposure) | S1, S2, S3, S4 | AC-C04-PROP-07 | T-S1-06, T-S1-07, T-S2-12, T-S3-02, T-S4-01 to T-S4-03, T-S4-06 | Offline regression suites and diff review |
| P1C04-PROP-06 (architecture and gates preserved; no schema, dependency or configuration change) | S4 / P1C04-IMPL-04 (all slices contribute) | AC-C04-PROP-07, AC-C04-PROP-08 | T-S3-01, T-S4-01 to T-S4-06 | Typecheck, build, test and diff review (offline) |
| P1C04-PROP-07 (evidence separation; persisted and cross-owner acceptance) | S4 (reporting); S5 / P1C04-IMPL-05 | AC-C04-PROP-09, AC-C04-PROP-10 | T-S5-01 to T-S5-08 | None offline; requires S5 prerequisites |

### 7.2 Acceptance case → slice coverage and status

| Case ID | Covering slices and tests | Environment | Current result |
|---|---|---|---|
| AC-C04-PROP-01 | S1: T-S1-01, T-S1-02, T-S1-06 | Offline fake-model | NOT_RUN; S1 BLOCKED |
| AC-C04-PROP-02 | S2: T-S2-01 to T-S2-03, T-S2-10 | Offline fake-model | NOT_RUN; S2 BLOCKED |
| AC-C04-PROP-03 | S2: T-S2-04 to T-S2-06 | Offline fake-model | NOT_RUN; S2 BLOCKED |
| AC-C04-PROP-04 | S1 read: T-S1-03 to T-S1-05; S2 edit: T-S2-09 | Offline fake-model; not database isolation | NOT_RUN; S1 and S2 BLOCKED |
| AC-C04-PROP-05 | S2 fake: T-S2-07, T-S2-08, T-S2-10, T-S2-11; S5 database: T-S5-02 to T-S5-04. Both completion-wins and cancellation-wins are required in T-S2-08 and T-S5-03: 409 and unchanged post-transition metadata/terminal fields, with separate results. | Offline fake-model, then authorized database; neither race variant may be omitted | NOT_RUN; S2 BLOCKED; database part BLOCKED by environment gates |
| AC-C04-PROP-06 | S3: T-S3-01, T-S3-03 to T-S3-09; S4: T-S4-07 and required T-S4-08 (keyboard and 320-CSS-pixel-wide rendered UI); S5: T-S5-07 for the authenticated journey | Offline Vitest plus required, separately authorized UI-only browser check; authenticated evidence only in S5 | NOT_RUN; S3 and S4 BLOCKED; missing T-S4-08 authorization/evidence blocks completion, not a waiver |
| AC-C04-PROP-07 | S1: T-S1-07; S2: T-S2-12; S3: T-S3-02; S4: T-S4-01 to T-S4-03, T-S4-06 | Offline suites and diff review | NOT_RUN; all slices BLOCKED |
| AC-C04-PROP-08 | S3: T-S3-01; S4: T-S4-01 to T-S4-06 | Offline typecheck, build and tests | NOT_RUN; S4 BLOCKED |
| AC-C04-PROP-09 | S5: T-S5-01 to T-S5-04, T-S5-07 | Authorized isolated database and authenticated non-production browser | BLOCKED: no database authorization, restricted-role or isolated identity readiness |
| AC-C04-PROP-10 | S5: T-S5-05, T-S5-06, T-S5-08 | Same as AC-C04-PROP-09, with a second synthetic owner | BLOCKED: no approved environment or test identities |

Governance cases:

- AC-SCOPE-01 still holds: continuation C4 is not P1-C04. P1-C04's functional
  scope is now resolved by an explicit Product Owner decision. That decision
  is the condition section 2 required before the scope could be considered
  resolved.
- AC-SCOPE-02 still holds: no source implementation is authorized. Every
  slice is BLOCKED pending specialist reviews and a separate implementation
  authorization.

The evidence is in the
[planning result](AIOS-P1-C04-PLANNING-RESULT.md).

Milestone acceptance requires every case above to pass at its stated
environment level, plus a Product Owner acceptance decision. Offline-only
results cannot close AC-C04-PROP-09, AC-C04-PROP-10, or the database part of
AC-C04-PROP-05, and cannot produce milestone ACCEPTED.

### 7.3 Required evidence clarification (2026-12-01)

- AC-C04-PROP-05 requires **both** terminal race outcomes at each evidence
  level: completion-wins and cancellation-wins in T-S2-08 (model fake),
  then both in T-S5-03 (authorized PostgreSQL). Record each subcase separately.
  An already-terminal row test or a completion-only pass does not cover the
  cancellation race. All four planned subcase results remain NOT_RUN; the
  database subcases are also BLOCKED by the unchanged S5 prerequisites.
- AC-C04-PROP-06 requires T-S4-08's rendered keyboard and narrow-layout
  evidence at 320 CSS pixels wide. A component/template pass cannot replace
  it. The check is BLOCKED pending separate local UI/browser authorization;
  no browser or server is authorized by this planning request. Until it runs
  and passes, AC-C04-PROP-06 remains incomplete and S4 cannot be VERIFIED.

These clarifications close planning coverage gaps in the existing acceptance
criteria; they do not change scope, approve a review or authorize execution.
