# OJ-A1 — Inference Provider Contract Extension

**Specification ID:** AIOS-SPEC-OJA1-001  
**Status:** Proposed; no implementation authorization  
**Prepared:** 2026-12-01  
**Source design reference:** [OpenJarvis reuse assessment](../../02-architecture/OPENJARVIS-REUSE-ASSESSMENT.md), OJ-A1 proposal  
**Related preparation:** [P1-C04 specification record](../../../implementation/AIOS-P1-C04-SPEC.md)

## 1. Purpose and scope

Specify a provider-neutral evolution of the existing Node.js LLM boundary.
Retain Angular + TypeScript, Node.js + Express + TypeScript, Sequelize +
PostgreSQL and the existing Python AI-engine boundary. Provider SDKs remain
behind API adapters. This specification neither copies OpenJarvis code nor
introduces an embedded runtime, new persistence system, local runtime, or live
provider behavior.

Current evidence: `LLMProvider` defines asynchronous `generate` and optional
`healthCheck`; provider/model capability types and normalized request,
response, usage and errors exist. The router has configured bounded fallback,
explicit provider/model constraints, `AbortSignal`/timeout handling and a
context-limit error. Current OpenAI and Anthropic adapters declare
`streaming: false`; no streaming API is implemented. The Python service is
the deterministic model-inference boundary, not the Node LLM gateway.

Target contract details below are **PROPOSED** until review. In particular,
transport, health semantics, locality policy and local-inference placement
remain open decisions. See [decision register](../../../implementation/AIOS-P1-C04-DECISIONS-AND-APPROVALS.md).

## 2. Requirements

| ID | Requirement | Rationale | Priority | Source / evidence | Dependencies | Acceptance criteria | Security / privacy impact | Verification method | Approval |
|---|---|---|---|---|---|---|---|---|---|
| OJA1-REQ-01 | Keep a normalized provider-neutral contract in the Node LLM service; keep vendor SDK types, credentials, response shapes and error details inside each adapter. Preserve the existing Python service boundary and application ownership. | Prevents SDK coupling and a duplicate AIOS backend. | MUST | `llm.provider.ts`, `llm.types.ts`, `llm.service.ts`; Node-Python integration architecture. | Existing service composition. | Contract-level tests prove service callers see normalized AIOS request/response/errors and no vendor SDK type or credential; Node remains the LLM gateway. | Secrets remain server-side; provider output is untrusted. | Type checking and adapter/service unit tests. | Architecture; Security |
| OJA1-REQ-02 | Preserve `generate` semantics and add streaming as a separately optional provider capability, not a new required method on every adapter. | Existing callers/adapters must continue to work. | MUST | `LLMProvider.generate`, provider capability flags; current adapters set streaming false. | OJA1-REQ-01; transport decision for UI exposure. | Existing non-streaming tests and providers pass unchanged; a provider cannot advertise streaming without a conforming implementation. | No stream may bypass auth, rate/resource limits, redaction or cancellation. | Compatibility tests and provider conformance tests. | Architecture; Security |
| OJA1-REQ-03 | Define a versioned stream event contract with `STARTED`, ordered `DELTA`, exactly one terminal `COMPLETED`, `FAILED` or `CANCELLED`, request correlation, provider/model, finish reason and final usage when available. Do not include raw SDK event objects. | Gives API clients deterministic lifecycle and failure handling. | MUST | OpenJarvis `StreamChunk` is advisory; no AIOS stream contract exists. Existing `LLMResponse` has usage, finish reason and latency. | OJA1-REQ-02; OJ-A4 event policy; PO/Architecture transport choice. | Conformance tests cover ordering, terminal uniqueness, empty output, usage absence, malformed provider events, early close and safe normalized failure. | Deltas are user content; never put delta text in telemetry or audit. | Provider stream unit tests; API contract tests once transport approved. | Architecture; Security; Privacy for telemetry; PO for transport/UX |
| OJA1-REQ-04 | Once any response content has been delivered, do not silently fail over and restart generation. Before first content, fallback remains bounded and may occur only under existing eligible transient errors and locality policy. | Prevents duplicate, contradictory output and covert egress after partial disclosure. | MUST | Existing `LLMProviderRouter` permits at most one configured fallback for unavailable/timeout/rate-limit; streaming is absent. | OJA1-REQ-03; OJA1-REQ-08. | A simulated pre-first-delta eligible error follows policy; an error after a delta ends the stream with a terminal error and exactly zero second-provider attempts. | Prevents unreviewed content rerouting and duplicate disclosure. | Router/stream tests with two mock providers and event counters. | Security; Privacy; Architecture |
| OJA1-REQ-05 | Define health as typed, privacy-safe state that distinguishes configured/unchecked from reachable, authenticated/configuration-valid, model-available, degraded and unavailable. Health checks are explicit and must not imply readiness from a configuration-only check. | Current `healthy: boolean` and `not_checked` listing do not distinguish evidence. | SHOULD | `LLMProviderHealth`; `LLMService.describeAdapters()` returns `not_checked`; provider health methods inspect local config only. | Health semantics decision; deployment health policy. | Tests distinguish `CONFIGURED_UNCHECKED` from a performed check; failures expose stable reason codes, never credentials/raw exception strings; no hidden network probe. | Avoids leaking account state and avoids unexpected network activity. | Unit tests plus security review; live reachability checks remain P1-LIVEAI-gated. | Architecture; Security; Operations |
| OJA1-REQ-06 | Provide a configured model inventory with stable provider/model IDs, supported capabilities, and context/output bounds. Listing must not auto-enable discovered models or expose secrets. Pricing catalog and cost accounting are outside OJ-A1 and remain separate proposals. | Makes routing validation and UX honest without autonomous discovery. | SHOULD | `LLMModelProfile`, provider capability declarations and configuration-driven catalog exist; no public provider credentials are exposed. | OJA1-REQ-07; model-inventory decision. | Invalid or overstated capability/limit config fails before serving; listing reveals only allowlisted metadata and never activates an unconfigured model. | Prevents secret leakage and unintended provider activation. | Configuration and serializer unit tests with sentinel secrets. | Architecture; Security; PO |
| OJA1-REQ-07 | Validate model/provider capabilities at configuration/composition time; model support must be explicit (`canServe` false/unknown fails closed), not a permissive default. Do not auto-discover engines or probe arbitrary local ports. | Avoids routing to unsupported or newly discovered targets. | MUST | `LLMRoutingPolicy` validates profiles against provider flags; OpenJarvis `can_serve` permissively defaults true; `LLMProviderRegistry` rejects duplicate IDs. | OJA1-REQ-06. | Tests reject unsupported capabilities, duplicate IDs and invalid targets; unknown model cannot route; no request-driven registration/probing. | Restricts egress and attack surface. | Unit tests and security review. | Architecture; Security |
| OJA1-REQ-08 | Classify every provider endpoint as `LOCAL_DEVICE`, `SELF_HOSTED` or `THIRD_PARTY_CLOUD` from trusted configuration. Treat the class as a data-egress boundary, not a guarantee of privacy; do not accept it from request metadata. | A boolean cloud flag is insufficient to govern data movement. | MUST | Current profiles do not model locality; OpenJarvis uses `is_cloud`; assessment advises explicit egress classification. | Locality taxonomy/ownership and deployment decision. | Tests prove locality comes from trusted catalog config and affects both candidate filtering and fallback; unclassified providers are not silently treated as local. | Requires owner/tenant data policy; self-hosted remote services can still cross boundaries. | Config tests, route-decision tests and threat-model review. | PO; Architecture; Security; Privacy |
| OJA1-REQ-09 | Deny local-to-cloud or other locality-class fallback by default. Allow crossing only with explicit applicable owner/admin authorization, a configured policy, and a route/audit record. Preserve explicit provider/model constraints; never replace an explicit choice silently. | Prevents warn-only egress and protects explicit user intent. | MUST | Existing fallback is disabled by default and bounded, but has no locality gate; explicit route constraints are preserved. | OJA1-REQ-08; identity/authorization semantics; OJ-A4 audit/event policy. | Negative tests prove default denial and absent/expired/mismatched authorization denial; positive test uses an explicit mock authorization and records the crossing; at most one fallback attempt. | Provider may receive prompts and personal data; authorization must bind to actor, request purpose and destination class. | Unit/security tests with no real provider; policy review. | PO; Security; Privacy; P1-LIVEAI before external calls |
| OJA1-REQ-10 | Normalize context-length failures to typed `LLM_CONTEXT_LIMIT_EXCEEDED`, mark non-retryable by default, and prohibit fallback across locality. A larger-context alternative is allowed only if same-class routing and explicit policy permit it. | Prevents context errors from masquerading as transient outages or causing data egress. | MUST | `LLM_CONTEXT_LIMIT_EXCEEDED` already exists for pre-route estimates; provider-specific context failures are not consistently established. | Error mapping and model context metadata. | Adapter tests map known context errors to the typed code; router tests prove no ordinary fallback; permitted same-class alternative requires explicit rule. | Avoids unexpected prompt disclosure to a different provider. | Unit tests with mocked provider errors. | Architecture; Security; Privacy |
| OJA1-REQ-11 | Propagate cancellation and bounded deadlines through the API and provider adapter. Distinguish caller cancellation, timeout, provider failure and stream completion; never convert abort into success. | Existing signal/timeout semantics must remain reliable for future streams. | MUST | `LLMRequest.signal`, `timeoutMs`, `LLM_CANCELLED`, `LLM_TIMEOUT`; adapters pass signal and timeout. | Stream transport decision for client disconnect propagation. | Tests abort before dispatch, during generation and mid-stream; verify upstream signal is aborted, normalized terminal status is correct, and no retry occurs after cancellation. | Avoids unnecessary processing and provider spend after user cancellation. | Mocked unit/integration tests; no live calls. | Architecture; Security; Operations |
| OJA1-REQ-12 | Validate provider configuration, model IDs, capability declarations, limits, locality and routing references before use; fail startup/composition closed on invalid or ambiguous configuration. Credentials must remain in approved server-side secret configuration. | Prevents configuration drift from broadening routing or egress. | MUST | Existing routing config validation and server-side provider configuration. | OJA1-REQ-06..09; secret management policy. | Invalid/duplicate/unknown fields fail closed; serialized diagnostics redact credential sentinels; no provider credentials in web/API catalog output. | Misconfiguration can cause disclosure, spend or availability impact. | Configuration/unit tests, secret redaction tests. | Architecture; Security; Operations |
| OJA1-REQ-13 | Use privacy-safe operational events: bounded stable identifiers, provider/model/locality, normalized status/error, elapsed timings, token counts/cost only when known, and fallback metadata. Never record prompts, responses, deltas, credentials, arbitrary provider metadata or raw errors. | Operational visibility must not create a content archive. | MUST | Existing route logs and OJ-A4 policy proposal; current logger emits routing metadata, not content. | OJ-A4 policy and sink approval. | Sentinel prompt/response/token/error values are absent from logs/events; allowed fields are bounded; telemetry sink failure behavior matches OJ-A4 and does not fabricate success. | Minimizes personal data, secrets and cross-tenant exposure. | Unit tests with sentinel data and telemetry-failure simulation. | Privacy; Security; Operations |
| OJA1-REQ-14 | Keep implementation in the current Angular/Node/Sequelize/PostgreSQL/Python boundaries. Do not adopt OpenJarvis code, dependencies, runtime, persistence or desktop configuration. | AIOS remains product and source of truth. | MUST | Current SDD architecture and OJ-001 assessment. | All applicable decisions and gates. | Design review confirms no duplicate backend, new ORM, unapproved storage, code copy or dependency. | Prevents unreviewed processing and persistence. | Architecture diff/review at future implementation; documentation review now. | Architecture; Legal if any future source reuse is considered |

## 3. Proposed provider-neutral semantics

These are contract proposals, not accepted TypeScript signatures:

- **Generation:** retain the current normalized `generate(request)` contract.
- **Streaming:** optional async event source. `STARTED` carries correlation and
  selected-route metadata; `DELTA` carries user-visible content only to the
  authorized caller; one terminal event closes the stream. Final usage and
  finish reason may be absent only when the upstream provider does not supply
  them, and absence is represented as unknown rather than fabricated.
- **Health:** separate configured state from observed reachability, credential
  acceptance and model availability. Only configured targets can be checked;
  no port scan or auto-discovery.
- **Model support:** explicit model capability and bound checks; unknown is not
  true. Discovered model names are not activation authorization.
- **Locality:** trusted deployment config labels the endpoint. Unknown class
  blocks automatic cross-class fallback.
- **Context length:** normalized typed error; not a generic retryable outage.
- **Cancellation:** propagate abort and terminal status; do not retry an
  aborted request.
- **Observability:** defer event schema/storage/retention to OJ-A4; keep prompt
  and response content out.

## 4. Dependencies and stop gates

- OJ-A4 telemetry policy is required before defining event payloads or sinks.
- A Product Owner decision is required for stream transport/UX, locality and
  fallback consent semantics, and local-inference placement.
- Architecture, Security, Privacy and Operations reviews are separate gates.
- P1-LIVEAI blocks external provider calls, credential testing, paid calls and
  live compatibility evaluation.
- P1-PRODAUTH and the relevant SEC-003 gates remain required for production
  identity/BFF protected flows.
- No local inference spike is authorized; OJ-A7 requires its own authorization
  plus host-capacity and Security/Operations readiness.
- The Python AI-engine contract remains bounded and distinct; no LLM provider
  is added there by implication.

## 5. Explicitly not adopted

No OpenJarvis runtime, source, SDK dependency, local engine, engine discovery,
global registry, SQLite store, Tauri shell, warn-only fallback, secret file,
or full-content trace store. No NestJS, Prisma or TypeORM.

## 6. Verification and status

This is a specification only. No application, test, provider, infrastructure,
database or desktop behavior was executed for this specification. Planned
acceptance cases are in
[AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md](../../../implementation/AIOS-P1-C04-TRACEABILITY-ACCEPTANCE.md).
Current implementation state remains as reported in the inventory and
milestone reports; this spec changes no status.
