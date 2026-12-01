# AIOS P1-C04 — Architecture and Design Boundaries

**Design ID:** AIOS-P1-C04-DESIGN-001  
**Status:** Proposed boundaries; P1-C04 product scope unresolved  
**Prepared:** 2026-12-01  
**Authorization:** Documentation only. Not an implementation design approval.

## 1. Design intent

This document records only architecture supported by the current repository
and bounded target contracts for the separately proposed OJ-A1 and OJ-A4
specifications. It does not select P1-C04 product scope, authorize runtime
changes, or replace the existing system architecture.

## 2. Current and proposed flow

```mermaid
flowchart LR
  UI["Angular + TypeScript"] --> API["Express + TypeScript API"]
  API --> LLM["Node LLM Service / Router"]
  LLM --> REG["Configured provider registry"]
  REG --> CLOUD["Provider adapter (cloud or self-hosted)"]
  API --> PY["Existing Python AI-engine boundary"]
  API --> PG[("PostgreSQL / Sequelize")]
  LLM -. "proposed normalized metadata only" .-> TEL["Privacy-approved telemetry boundary (not established)"]
  AUTH["Trusted identity / policy / authorization"] --> API
  AUTH --> LLM
```

**Solid edges** describe repository boundaries; the dotted telemetry edge is
proposed and must not be read as an implemented sink. The Python engine
remains separate from the Node LLM gateway. Telemetry has no approved storage
destination or retention schedule in this design.

## 3. Contract placement

| Concern | Current source of truth | Proposed placement | Status |
|---|---|---|---|
| Provider-neutral request/response and error mapping | `services/api/src/services/llm/llm.types.ts`, `llm.provider.ts`, `llm.errors.ts` | Evolve the Node LLM contract only after OJ-A1 review. | Current interface VERIFIED; extensions PROPOSED |
| Provider registration | `services/api/src/services/llm/llm.registry.ts` | Keep explicit composition-root registration and duplicate-ID rejection; no global OpenJarvis registry or runtime dependency. | VERIFIED IN REPOSITORY |
| Model routing and fallback | `services/api/src/services/llm/router/`, `llm.router.ts`; existing routing/fallback architecture docs | Add locality-aware candidate/fallback policy without retry loops or implicit cross-locality routing. | Existing bounded routing VERIFIED; locality extension PROPOSED |
| Python inference | `services/ai-engine/app/ml/` and `docs/architecture/NODE-PYTHON-INTEGRATION.md` | Keep Python's typed deterministic/model inference boundary; do not move provider credentials or application persistence there. | VERIFIED IN REPOSITORY |
| Trace/telemetry event type | `services/api/src/services/rag/contracts/pipeline.contracts.ts` | Reuse content-free event-design principles; do not treat the interface as an implemented telemetry subsystem. | Interface VERIFIED; durable sink NOT ESTABLISHED |
| Authorization audit | `services/api/src/services/authorization/` and `authorization-audit.model.ts` | Keep distinct from operational telemetry; preserve the security specification's fail-closed requirement for protected actions. | Internal foundations VERIFIED; operational scope limited |
| Browser stream transport | No provider streaming method in `LLMProvider`; current provider adapters declare streaming unsupported. | Select transport only after Product Owner, Architecture, Security and BFF/session design review. No transport is selected here. | NOT IMPLEMENTED / UNRESOLVED |

## 4. Proposed OJ-A1 request lifecycle

1. Express establishes the trusted request identity and request correlation.
2. The Node LLM service validates a bounded normalized request and selects an
   enabled configured provider/model using existing routing precedence.
3. Model capability, context/output limits, provider configuration and locality
   are checked before provider dispatch.
4. If fallback is enabled by an explicit policy, its candidate must satisfy the
   same capability and data-locality constraints. Crossing local/cloud
   classifications is denied unless the required owner/admin authorization is
   explicitly present and recorded. Default is deny.
5. The provider adapter maps to its SDK and maps results/errors back to AIOS
   types. Provider messages, secrets and SDK objects do not escape the adapter.
6. Streaming, if separately approved, emits only the proposed normalized event
   sequence in the OJ-A1 spec. After content has been delivered, a provider
   failure terminates that stream; it does not silently restart on another
   provider.
7. Operational telemetry follows OJ-A4's allowlist and delivery policy.
   Security audit remains a distinct facility; a telemetry failure must not
   create an authorization grant or success-shaped response.

## 5. Failure and trust boundaries

- Invalid configuration, unknown provider/model, unsupported capability,
  over-limit request, and context-length rejection fail before provider
  dispatch.
- Cancellation and timeout are distinct normalized outcomes. Cancellation
  propagates through the API and adapter; a timeout does not become a
  successful response.
- Credentials stay server-side and must not appear in model listings,
  health errors, logs, traces, or web responses.
- Arbitrary provider metadata and exception strings are untrusted; only
  explicitly allowlisted bounded fields can cross the adapter boundary.
- Provider output remains untrusted and must be normalized before it enters
  application flows.
- Model locality labels describe data egress boundaries and must come from
  trusted provider configuration, not request payloads or model output.
- Do not infer identity or tenant scope from request body metadata.
- Do not add process-global mutable registries, duplicate persistence,
  SQLite/FAISS/in-memory durable stores, automatic discovery, or hidden
  provider network probes.

## 6. Persistence and migration boundary

No telemetry table, trace store, cache, database schema, Sequelize model, or
migration is approved by this design. If a durable store is later proposed,
it must remain within the AIOS PostgreSQL/Sequelize architecture, receive a
separate data model and migration review, follow the restricted database-role
boundary, and use an explicitly approved retention/deletion policy. No
OpenJarvis SQLite or content-index store is adopted.

## 7. Compatibility and rollout boundary

- Provider-neutral contract changes must preserve existing `generate`
  callers and test-provider behavior unless an approved versioned contract
  explicitly changes it.
- Streaming remains an optional capability and must not be advertised by
  providers that do not implement it.
- Health data must distinguish configuration/readiness from an actual network
  probe. No automatic port discovery or health request with external side
  effects is proposed.
- The production BFF/Keycloak approvals and all existing Phase 1 gates remain
  independent. This document does not enable them.

## 8. Required reviews before implementation

See the [approval register](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md):
Product Owner scope/transport/egress/retention decisions; Architecture
contract review; Security threat and authorization review; Privacy review of
telemetry and data lifecycle; Operations review of health and telemetry
operations; DBA review if durable storage or schema work is proposed.

## 9. Related specifications

- [P1-C04 specification preparation record](AIOS-P1-C04-SPEC.md)
- [OJ-A1 inference provider contract](../sdd/features/oj-a1-inference-provider/spec.md)
- [OJ-A4 trace and telemetry privacy](../sdd/features/oj-a4-trace-privacy/spec.md)
- [Requirements traceability and acceptance plan](AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md)
- [P1-C04 task register](AIOS-P1-C04-TASKS.md)

**Implementation status:** NOT AUTHORIZED.

## 10. Phase 0 candidate boundary (2026-12-01)

The latest execution request keeps OJ-A1 and OJ-A4 separate. Sections 2-8
above describe their earlier proposed contracts and existing architecture;
they are **not** P1-C04 implementation instructions.

The [candidate P1-C04 scope v1](AIOS-P1-C04-SPEC.md#9-candidate-scope-v1-manual-task-inspection-and-correction)
instead proposes a manual-task inspection/correction increment. This is a
design option awaiting Product Owner and specialist review:

```text
Existing /tasks Angular page
  -> existing TaskApiService
  -> existing Express task router and trusted request context
  -> existing ManualTaskService
  -> existing Sequelize Task / PostgreSQL boundary
```

Only detail and pending title/description correction would be added. Keep
the service's existing `userId` plus `workspace_manual` isolation and safe
DTO; reuse `requireObject`, `allowOnlyFields`, `isUuid`, `AppError` and central
error middleware. Metadata correction must atomically predicate on pending
status, not check status and then perform an unconstrained update.

No separate repository abstraction is needed merely for this candidate:
ManualTaskService already receives its model dependencies. Reuse that seam
for fake-model tests. Do not introduce a second task store or an in-memory
production fallback. Existing status-only PATCH behavior must remain intact.
The candidate's separate metadata route and last-write-wins policy are
proposals, not accepted API or concurrency decisions.

The selected-record detail/edit panel would remain inside TasksPage, using
the current shell, theme and design tokens. No new frontend route, provider
client, identity adapter, telemetry pipeline or Python change is proposed.
No schema or migration change is needed for title/description in the
inspected model; actual database schema compatibility is not verified.

Architecture/Security review must confirm the new route contracts, field
allowlist, owner/type isolation and race behavior; Privacy review must confirm
that task text is not copied into logs or new stores. DBA/Operations approval
and verified isolated prerequisites are required before any later database
or persisted browser acceptance. SEC-003 and all existing gates are unchanged.

**Phase 0 outcome:** candidate documented; scope lock BLOCKED; no implementation.

## 11. Approved-scope design review package (2026-12-01)

This section is append-only; section 10 is preserved as history. The Product
Owner selected candidate v1 on 2026-12-01
([DEC-P1C04-01](AIOS-P1-C04-DECISIONS-AND-APPROVALS.md#6-product-owner-scope-decision-2026-12-01)).
The section 10 flow is therefore the approved **scope** boundary. Its separate
metadata route and last-write-wins policy are now Product Owner-selected scope
rules rather than open proposals.

That decision does **not** approve this design. The design review package for
AP-P1C04-ARCH-01, AP-P1C04-SEC-01 and AP-P1C04-PRIV-01 is in
[AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md](AIOS-P1-C04-IMPLEMENTATION-SEQUENCE.md). It contains:

- a source-verified target audit (section 3);
- discrepancies D-01 to D-10 and open items OI-C04-01 to OI-C04-05 (section 4);
- capability-based slice sequencing and its rationale (sections 5-7);
- cross-slice compatibility requirements (section 8).

The design points below come from the source audit and still need review:

- `GET /tasks/:id` and `PATCH /tasks/:id/metadata` are added to the existing
  `createTaskRouter`. No change to route registration is needed. Express
  `:id` matches a single path segment, so `/tasks/:id/metadata` does not
  collide with the status-only `PATCH /tasks/:id`.
- Metadata validation finishes before any database call. The single write is
  `Task.update(onlyProvidedTitleOrDescription, { where: { userId, type, id,
  status: 'pending' }, returning: true })`. When no row matches, the code
  re-reads the record to tell 404 from 409, following the `finish` precedent.
- A malformed task ID returns 400, following `ManualTaskService.finish`.
  The `ProjectService` pattern, which returns 401 for an invalid ID and
  trims descriptions, is not reused (D-05).
- The `tasks` table is shared with internal trusted-authorization foundations
  (D-08). P1-C04 writes only `title`, `description` and the normal
  `updatedAt`.

**Design status:** PENDING specialist review. **Implementation status:** NOT
AUTHORIZED. Every slice is BLOCKED.
