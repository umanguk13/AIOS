# AI Intelligence Engine Specification

**Specification ID:** AIOS-SPEC-INT-001  
**Status:** Proposed; provider routing and inference foundations exist

## Scope and requirements

Provide normalized provider/model requests, bounded routing and fallback, deterministic task understanding, optional specialized inference, evaluation, and safe operational telemetry. Out of scope: embedding similarity by JSONB, model-generated authorization, or claims that a test inference model is production intelligence.

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-INT-001 | Isolate provider SDKs behind versioned provider-neutral contracts. | Implemented with limitations |
| AIOS-INT-002 | Select only configured compatible models within context/output bounds. | Implemented with limitations |
| AIOS-INT-003 | Bound timeout and fallback; preserve explicit provider/model constraints. | Implemented with limitations |
| AIOS-INT-004 | Track feedback, quality, latency, and cost with privacy-safe controls. | Partial/requires review |
| AIOS-INT-005 | Keep Python AI service independently bounded and avoid duplicate application data ownership. | Implemented foundation |

Actors are API services and authenticated users; providers are untrusted dependencies. Business logic uses normalized requests and outputs. Provider failures cannot trigger unbounded retry; model output is validated before use.

## Flow, contracts, and evidence

```mermaid
flowchart LR
    Domain --> Gateway[Node LLM service]
    Gateway --> Router[Bounded routing]
    Router --> Provider[OpenAI / Anthropic / test adapter]
    Domain --> Python[FastAPI model inference]
    Provider --> Gateway
    Python --> Domain
```

Current source: `services/api/src/services/llm/`, `services/api/src/services/orchestrator/`, `services/api/src/services/ai-engine/`, `services/ai-engine/app/`. OpenAI and Anthropic SDKs are adapter-isolated. The Node API's LLM gateway is distinct from the Python deterministic inference foundation. Python endpoints include health and inference; the exposed Node route includes `/api/v1/ai/test-inference`.

Failures: unsupported capability/model, context/output limits, transient/permanent provider errors, timeout, malformed output, unavailable Python service. Observability uses request ID, operation, provider/model, rule, counts, latency, and normalized status; prompts, responses, and credentials are excluded by default.

**Tests/evidence:** `services/api/src/services/llm/*test.ts`, orchestrator tests/evaluation fixtures, `services/ai-engine/tests/`, `docs/architecture/LLM-PROVIDER-ARCHITECTURE.md`, `docs/ai/AI-ENGINE-FOUNDATION.md`.  
**Dependencies:** configuration/secrets management, provider adapters, orchestration, tests.  
**Acceptance:** deterministic routing cases, explicit constraints, one bounded fallback, timeout/error normalization, and no secret/content logging.  
**Future:** approved evaluation KPIs, cost accounting and budgets, more providers/local models, voice/multimodal support.
