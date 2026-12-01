# PROMPT-033 — Controlled LLM-Based Task Understanding Provider Integration

## Final status

**PASS**

Provider-backed Task Understanding now uses the existing provider-neutral
`LLMService` behind an explicit feature flag that defaults off. The established
service remains responsible for structured-output validation, deterministic
safety merging, and fallback. Capability routing, authorization, clarification
lifecycle, and execution boundaries remain unchanged.

## Repository findings

- PROMPT-030 provides the versioned Task Understanding contract and
  `TaskUnderstandingService`, including deterministic extraction, validation,
  safety signal merging, and provider fallback.
- PROMPT-031 supplies the authenticated conversation/clarification context and
  cancellation/deadline boundary.
- PROMPT-032 supplies the synthetic dataset and offline evaluation runner.
- The repository already has a provider-neutral `LLMService`, registry, routing,
  provider retry/fallback configuration, and injected provider contract. No
  second client or provider SDK was needed.
- The production integration point is the configured orchestrator factory.
  Model-provided intent/capability values are not trusted by
  `CapabilityRouter`.
- PROMPT-027R remains parked. No live provider calls, semantic retrieval, RAG,
  or neural model were added.

## Architecture changes

The LLM adapter was moved to
`services/api/src/services/orchestrator/llm-task-understanding.provider.ts`.
The domain service now depends only on `TaskUnderstandingProvider`; it retains
the only output validation, normalization, deterministic fallback, confidence
nulling, authorized-context resolution, and sensitive-action safety merge.

`TASK_UNDERSTANDING_LLM_ENABLED` explicitly controls provider injection and
defaults to `false`. A provider API key alone does not enable it.
`TASK_UNDERSTANDING_LLM_TIMEOUT_MS` defaults to 10,000 ms and is bounded at
30,000 ms. Each call receives the smaller of this timeout and the remaining
orchestration deadline. Existing LLM routing/model configuration and bounded
provider fallback remain authoritative; no Task Understanding retry loop was
added. Provider errors, timeouts, and invalid responses return the deterministic
fallback with the established warning codes.

Safe operational events capture whether the provider was skipped, attempted,
accepted, or fell back; fixed warning code(s); request correlation; and elapsed
provider time. Prompts, user/clarification content, provider response content,
and credentials are not logged.

## Configuration added

| Variable | Default | Validation |
|---|---:|---|
| `TASK_UNDERSTANDING_LLM_ENABLED` | `false` | Strict boolean; invalid strings fail configuration loading. |
| `TASK_UNDERSTANDING_LLM_TIMEOUT_MS` | `10000` | Positive integer; maximum `30000`. |

Use existing `LLM_DEFAULT_PROVIDER`, `LLM_DEFAULT_MODEL`, provider-specific
settings, and `LLM_ROUTING_CONFIG` when explicitly enabling the feature. Missing
or unavailable provider configuration fails safely through the existing LLM
error boundary and deterministic fallback.

## Benchmark comparison

The PROMPT-032 dataset version and contract remain `1.0`. The original 46
synthetic cases are retained and 3 provider/flag cases were added; the updated
dataset has **49 cases**. The report's `byExecutionMode` includes:

| Execution mode | Cases | Case pass rate | Intent accuracy | Clarification accuracy | Invalid-output fallback |
|---|---:|---:|---:|---:|---:|
| Deterministic | 24 | 100% | 100% | 100% | n/a |
| Mock provider | 12 | 100% | 100% | 100% | n/a |
| Invalid provider output | 10 | 100% | 100% | 100% | 100% |
| Provider-timeout simulation | 1 | 100% | 100% | 100% | n/a |
| Provider-error simulation | 1 | 100% | 100% | 100% | n/a |
| Feature-flag disabled | 1 | 100% | 100% | 100% | n/a |

Overall the updated fixture run passed all 49 cases with no safety violations.
Intent accuracy was 48/48 for single-label cases (the one accepted-alternative
case is excluded); clarification F1, entity F1, constraint preservation,
unresolved-context accuracy, and invalid-output rejection/fallback were each
1.00. These results validate deterministic fixtures and service normalization,
not live LLM performance.

At the time PROMPT-033 was completed, the dataset version was `1.0`. PROMPT-034
advances the current evaluation data and runner to `1.1` with comparison-only
fixtures; the 49 original cases and their legacy execution assignments remain
compatible.

## Tests executed

- `npm --workspace @aios/shared-types run build` — **PASS**.
- `npm run typecheck` — **PASS** (shared types, config, API).
- Focused Task Understanding/configuration/provider/evaluation tests — **23 passed, 0 failed**.
- `npm --workspace @aios/api run evaluate:task-understanding` — **PASS**, 49 synthetic cases; no network calls.
- Full API regression suite, serial — **202 tests; 198 passed, 0 failed, 4 skipped**.

The full suite also covers existing clarification lifecycle, idempotency,
conversation ownership, and trusted capability-routing behavior. Database
integration tests remain disabled; no database or superuser test is needed.
Live-provider tests are intentionally not run.

## Files changed

- `.env.example`
- `services/api/src/config/env.ts`
- `services/api/src/config/env.test.ts`
- `services/api/src/services/ai-engine/ai-engine.client.test.ts`
- `services/api/src/services/orchestrator/llm-task-understanding.provider.ts`
- `services/api/src/services/orchestrator/orchestrator.factory.ts`
- `services/api/src/services/orchestrator/orchestrator.factory.test.ts`
- `services/api/src/services/orchestrator/task-understanding.service.ts`
- `services/api/src/services/orchestrator/task-understanding.service.test.ts`
- `services/api/src/services/orchestrator/evaluation/evaluation.runner.ts`
- `services/api/src/services/orchestrator/evaluation/evaluation.runner.test.ts`
- `services/api/src/services/orchestrator/evaluation/fixtures/task-understanding.v1.json`
- `docs/architecture/LLM-TASK-UNDERSTANDING-PROVIDER.md`
- `docs/architecture/INTENT-UNDERSTANDING-EVALUATION.md`
- `docs/architecture/TASK-UNDERSTANDING.md`
- `docs/implementation/PROMPT-033-RESULT.md`

## Security assessment

Provider output remains untrusted and must pass existing strict validation.
Sensitive-action requirements, secret-seeking question rejection, confidence
nulling, and authorized-context matching are preserved. Model output cannot
authorize or complete operations, grant permissions, or override trusted
routing. The feature is disabled unless explicitly enabled, even if an API key
is present. No user content, provider output, private prompt, or credential is
added to operational logs.

## Limitations and unresolved issues

- Benchmark samples are small, synthetic, and not statistically representative.
- No live provider quality, latency distribution, or confidence calibration is
  measured. Fixture mock-provider results do not represent real LLM performance.
- Enabling the provider requires the existing LLM routing and credentials to be
  separately configured.
- Unsupported context is normalized to unresolved, in accordance with the
  established contract; arbitrary file/task/conversation lookup is not added.
- Git metadata is unavailable in this workspace; no source revision is claimed.

## Recommended next milestone

Do not automatically start another prompt. A future, separately authorized
milestone may evaluate a live provider under an approved privacy and deployment
plan or expand reviewed synthetic coverage. Trusted routing must remain
independent of model output. PROMPT-027R remains parked.
