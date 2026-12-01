# OJ-A4 — Trace and Telemetry Privacy Policy Specification

**Specification ID:** AIOS-SPEC-OJA4-001  
**Status:** Proposed; Product Owner retention decisions and specialist reviews pending  
**Prepared:** 2026-12-01  
**Source design reference:** [OpenJarvis reuse assessment](../../02-architecture/OPENJARVIS-REUSE-ASSESSMENT.md), OJ-A4 proposal  
**Related preparation:** [P1-C04 specification record](../../../implementation/AIOS-P1-C04-SPEC.md)

## 1. Purpose and authority

Define a privacy-preserving target policy for AIOS inference traces and
operational telemetry. This document does **not** set a retention period,
select a telemetry provider/storage engine, introduce a database schema, or
approve a full-content trace. Product Owner, Privacy, Security, Operations
and (if persistent database storage is proposed) DBA decisions remain open.

Existing evidence:

- RAG defines a typed content-free `RagTelemetryEvent` with event, request and
  execution references, optional user reference/scope, result count, latency,
  normalized status and error code. This is an interface, not proof of a
  durable telemetry sink.
- LLM routing logs bounded selection metadata and excludes prompts,
  responses and credentials. Existing `LLMProviderHealth` and provider error
  mapping need to follow an explicit event policy if instrumented.
- Authorization audit records and a PostgreSQL model/persistence path exist
  for authorization decisions. This is distinct from telemetry and does not
  itself establish a privacy-approved trace store.
- The security document states the current 365-day audit-expiry value is a
  configuration default, not an approved retention policy.
- OpenJarvis full-content traces, query-bearing memory events, SQLite
  persistence, and manual pruning are **NOT ADOPTED**.

## 2. Policy requirements

| ID | Requirement | Rationale | Priority | Source / evidence | Dependencies | Acceptance criteria | Security / privacy impact | Verification method | Approval |
|---|---|---|---|---|---|---|---|---|---|
| OJA4-REQ-01 | Define a versioned allowlisted event taxonomy for route selection, provider attempt lifecycle, generation lifecycle, streaming lifecycle, cancellation/failure, configured health checks, and aggregate usage metrics. Names and schema are proposed until review; telemetry is not authorization audit. | Consistent bounded events can support operations without retaining content. | MUST | `RagTelemetryEventName` in `pipeline.contracts.ts`; route/fallback metadata in LLM service; OJ-001 trace taxonomy recommendation. | OJ-A1 lifecycle contract; decision on intended telemetry purposes. | Schema validation rejects unknown event names/fields; no event implies security approval or action completion; taxonomy has request correlation and normalized outcomes. | Reduces uncontrolled event proliferation and separates audit from telemetry. | Schema tests and Security/Privacy review. | Privacy; Security; Architecture |
| OJA4-REQ-02 | Permit only an explicit bounded metadata allowlist: schema/event version, opaque correlation IDs, timestamps/durations, operation class, provider/model and configured locality, route/policy references, normalized status/error code, counts, token usage when provided, TTFT/latency measurements, and cost only when reliably calculable. | Minimize and standardize recorded data. | MUST | Existing RAG and LLM route event types; OJ-001 §8.3. | OJA4-REQ-01; OJ-A1 model/locality fields; cost policy. | Allowlist tests accept approved field types/ranges and reject unknown arbitrary metadata, oversized values and raw objects. Unknown usage/cost is null/absent, never zero. | Limits personal and secret data in telemetry. | Unit/schema tests with overlong, nested and unknown data. | Privacy; Security |
| OJA4-REQ-03 | Prohibit prompt, response, stream delta, retrieved chunk/query, attachment/file content, tool arguments/results, credentials/tokens, raw provider request/response objects, arbitrary provider metadata, raw URLs/query strings, and free-form exception text from trace/telemetry by default. | OpenJarvis full-content traces are incompatible with AIOS privacy requirements. | MUST | OJ-001 §8 and AIOS Security & Privacy Specification. | OJA1-REQ-13; redaction strategy. | Injected unique sentinel strings for each prohibited class do not appear in emitted event, log or diagnostic payload. | Prevents content retention, credential leakage and prompt data exposure. | Sentinel-based unit tests and sink inspection in a separately authorized environment. | Privacy; Security |
| OJA4-REQ-04 | Process prompt/response content only as required for the request path; do not persist or export it to telemetry/traces. Any future diagnostic content capture requires a distinct explicit consented feature, purpose limitation, redaction, encryption, audited access, approved short retention and a kill switch. It is not included here. | Operational telemetry must not become a transcript archive. | MUST | OJ-001 rejects full-content TraceStore; AIOS security minimization requirement. | Separate future specification and approvals if ever proposed. | Default-mode tests prove no content is sent to telemetry; no diagnostic capture path exists in scope. | Content can contain highly sensitive personal data and prompt injections. | Static design review and sentinel tests before future implementation. | PO; Privacy; Security |
| OJA4-REQ-05 | Use an opaque pseudonymous principal reference when needed for authorization/aggregation; include tenant reference only when a trusted tenant context exists and policy authorizes it. Never place email, display name, raw credential, or client-supplied owner/tenant IDs in telemetry. | Supports controlled attribution without trusting input metadata or exposing identity. | MUST | `RagTelemetryEvent.userReference`; trusted principal resolution and owner-scope controls in AIOS. | Production identity namespace and approved pseudonym scheme. | Tests prove reference is derived server-side, bounded, and tenant-scoped; spoofed request metadata cannot change it; anonymous events do not fabricate an owner. | Cross-owner and cross-tenant disclosure risk. | Unit/security tests for spoofing, resolution failure and isolation. | Security; Privacy; Architecture |
| OJA4-REQ-06 | Enforce purpose-based access controls for telemetry reads. Users may see only their own explicitly exposed safe summaries; operators require an authorized operational purpose and least privilege; every sensitive read is auditable. Cross-owner/tenant queries are denied. | Metrics can reveal behavior and usage even without message content. | MUST | AIOS owner/scope authorization baseline; production identity remains incomplete. | P1-PRODAUTH and trusted authorization gates before protected read APIs. | Positive and negative authorization tests prove actor/resource/tenant binding; read access generates an audit record under approved audit policy. | Unauthorized profiling and side-channel risk. | Authorization unit/integration tests in authorized isolated DB; not run now. | Security; Privacy; DBA for persisted access boundary |
| OJA4-REQ-07 | Select a governed delivery/storage boundary before implementation. Do not add OpenJarvis SQLite, files, FAISS, in-memory durable storage, PostHog or another external sink. If durable AIOS telemetry is approved, use an approved AIOS service/storage boundary and separately reviewed schema, role, backup and access design. | AIOS PostgreSQL remains the application source of truth; external telemetry adds egress. | MUST | System architecture, Sequelize/PostgreSQL baseline, OJ-001 decisions D22/D25/D35. | PO storage/egress decision; DBA and Operations review if durable storage; restricted-role verification for DB access. | No sink is treated as approved until named in a decision and threat model; tests prove no unapproved network/storage adapter. | Avoids duplicate data stores and unreviewed data transfer. | Architecture/config review; dependency and route tests at future implementation. | PO; Architecture; Security; Privacy; DBA/Operations as applicable |
| OJA4-REQ-08 | Define event retention, deletion scheduling, backup expiry and deletion evidence only after an explicit Product Owner decision and Privacy/Security/Operations review. Do not copy the existing 365-day audit-expiry default into this policy. | Retention duration and erasure semantics are unresolved product/privacy decisions. | MUST | `SECURITY-AND-PRIVACY.md`; SEC-003 PO-SEC003-04 and SR-006 privacy risks; OJ-001 §8.2. | DEC-OJA4-01/02; storage decision. | No duration is hard-coded or described as approved before a register entry records decision, scope, deletion timing, backup treatment, owner and approver; expired records can be deleted in a future tested implementation. | Long retention increases exposure; premature deletion can violate audit/recovery needs. | Decision-register inspection now; lifecycle/security tests only after approval. | PO; Privacy; Security; DBA; Operations |
| OJA4-REQ-09 | Redact and sanitize by construction: allowlist fields, normalize errors to stable codes, bound lengths/cardinality, reject unknown nested metadata, and never rely on regex-only redaction as the primary control. | Arbitrary messages and SDK metadata are unsafe telemetry inputs. | MUST | AIOS privacy spec requires stable codes and excludes raw content/errors; current LLM adapters normalize errors. | OJA4-REQ-01..03. | Tests with secrets, prompt sentinels, nested metadata, huge labels and exception-echo values prove no sensitive values cross the event boundary. | Reduces accidental disclosure and metric-cardinality abuse. | Unit/property tests, redaction tests, Privacy/Security review. | Privacy; Security |
| OJA4-REQ-10 | Use asynchronous, bounded, non-blocking delivery for operational telemetry; on telemetry sink failure, generation behavior must follow an explicit failure mode and may not return fabricated telemetry success. Security authorization/audit required for protected side effects remains separate and follows its existing fail-closed policy. | Prevents telemetry outage from changing inference semantics while preserving security controls. | MUST | Existing RAG interface exposes `emit`; security policy requires audit sink failure not turn deny into allow. | Sink/queue/overflow policy; A1 integration. | Tests prove telemetry failure does not alter provider selection or create success-shaped records; bounded queue/drop behavior is observable without content; security audit failure is never downgraded to telemetry failure. | Distinguishes availability telemetry from mandatory authorization/audit. | Failure-injection unit tests; review of high-impact action boundaries. | Security; Privacy; Operations |
| OJA4-REQ-11 | Record TTFT, total latency and provider-reported input/output token usage where available. Treat inter-event delay as chunk timing unless actual token-level timing is provided; do not claim exact ITL from arbitrary chunks. | Prevents misleading performance claims and enables measured operational analysis. | SHOULD | OJ-001 telemetry recommendations; current response includes usage and latency; streaming not implemented. | OJ-A1 streaming; definitions and collection availability. | Test timestamps establish documented formulas; absent upstream usage/timing remains unknown, not zero; event size/cardinality is bounded. | Timing and usage can reveal activity patterns. | Deterministic clock tests and metric schema tests. | Privacy; Operations |
| OJA4-REQ-12 | Calculate cost only from a named versioned rate source and actual available usage; carry currency and rate version. Unknown model price, partial usage or unsupported billing dimensions remain null/unknown. | Prevents false precision and silent budget bypass. | MUST | OJ-001 D6; current routing tiers are qualitative, not prices. | PO cost policy; OJ-A6 remains separate proposed milestone. | Known fixture computes expected cost; unknown/partial fixture emits null/unknown and never `0` as a substitute. | Usage/cost attribution can profile individuals and tenants. | Unit tests with deterministic rates; Privacy/Finance review if cost is exposed. | PO; Privacy; Operations |
| OJA4-REQ-13 | Provide privacy-safe diagnostics: stable error/reason code, correlation reference, coarse operation/provider state and permitted timing only. Raw stack, SQL, private paths, prompt, response, provider body and credential values are prohibited. | Enables support without content disclosure. | MUST | AIOS security specification and existing provider error normalization. | OJA1-REQ-05/13; log schema review. | Failure tests with sentinel exception content prove public and operational diagnostics contain only approved fields. | Prevents support/log access from becoming content access. | Unit tests, log review and support-access review. | Security; Privacy; Operations |
| OJA4-REQ-14 | Treat telemetry as distinct from security audit, product analytics and model-training data. No training/learning, third-party analytics export or secondary use without a separate approved purpose, consent and specification. | Prevents function creep and unauthorized data reuse. | MUST | OJ-001 rejects PostHog and trace learning; AIOS privacy baseline. | Separate PO/Privacy decision for any future secondary purpose. | Tests/config review show no undeclared sink or training consumer; new purpose requires new requirements and approvals. | Secondary use changes legal basis and user expectations. | Architecture and dependency review. | PO; Privacy; Security; Legal as applicable |

## 3. Proposed event taxonomy (not implemented)

Proposed names are illustrative and must be reviewed before adoption:

- `llm.route.selected`
- `llm.provider.attempt.started`
- `llm.provider.attempt.completed`
- `llm.provider.attempt.failed`
- `llm.generation.started`
- `llm.stream.started`
- `llm.stream.completed`
- `llm.stream.failed`
- `llm.generation.cancelled`
- `llm.provider.health.checked`
- `llm.usage.recorded`

No event may include response or delta text. Stream event production for
telemetry should be aggregate-only (for example first-delta timestamp and
count), not one telemetry record per token. These events are not substitutes
for an authorization or action audit event.

## 4. Field policy

### Allowed only when needed and approved

- Schema/event version; event ID; timestamp and bounded duration.
- Server-generated request/execution correlation reference.
- Opaque server-derived owner reference and trusted tenant reference when
  applicable and authorized.
- Operation category, configured provider/model identifier and trusted
  locality class.
- Route rule/policy reference, attempt number, fallback-used flag and
  normalized terminal status.
- Stable error code; no arbitrary error string.
- Input/output token counts from upstream usage, and aggregate latency
  measurements with source/definition.
- Cost plus currency and price-source version only when deterministically
  calculable; otherwise unknown.

### Prohibited by default

Prompt, system/developer instructions, user/assistant response, partial stream
content, memory or knowledge query/chunk, file/attachment content, tool
arguments/results, credentials, access tokens, headers, raw URLs/query strings,
raw SDK request/response objects, arbitrary provider metadata, stack traces,
SQL, private filesystem paths, raw user identity, and free-form exception
messages.

Content hashes are not included in the default allowlist. Any correlation hash
proposal requires an explicit purpose, keyed/salted design, linkage-risk review
and Product Owner/Privacy/Security decision.

## 5. Retention and deletion decision boundary

**No retention duration or deletion deadline is approved here.** No event
expiry, purge interval, backup expiration, deletion service level, or legal
hold policy is selected. The current
authorization-audit retention default (365 days in current configuration) is
not authority for AI telemetry and is not a Product Owner decision.

Before any durable telemetry implementation, the Product Owner and
Privacy/Security/Operations reviewers must decide the distinct lifecycles for
operational telemetry, authorization/security audit, backups and any
diagnostic records. DBA review is required if PostgreSQL persistence or a
migration is proposed. Deletion must be demonstrable across primary storage,
indexes, replicas and backups according to the eventual approved policy.

## 6. Failure behavior

- Telemetry delivery is not allowed to leak or block prompt content.
- A telemetry outage must not silently claim an event was persisted. The
  telemetry outcome is either confirmed, dropped under an approved bounded
  policy, or unavailable with a safe metric.
- Provider generation outcome remains governed by OJ-A1 and caller contract;
  telemetry failure is not provider success or failure.
- Authorization/security audit remains a separate fail-closed control for
  protected side effects. An asynchronous telemetry queue cannot satisfy an
  audit persistence requirement.
- Logging/telemetry errors are themselves normalized and content-free.

## 7. Deferred and excluded

- Full-content trace storage, prompt/response archives, SQLite trace store,
  full-text trace index and manual pruning.
- PostHog or another third-party analytics sink.
- Training, learning or evaluation-judge data derived from user traces.
- Any selected retention schedule, cost display policy or telemetry storage
  implementation.
- Event emissions for public agent/tool/browser/host actions.

## 8. Verification and status

All acceptance checks in
[AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md](../../../implementation/AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md)
are planned, not run. No telemetry store, provider, database, Docker resource,
identity system or external service was used. This document changes no
implementation, module status, milestone history or approval status.
