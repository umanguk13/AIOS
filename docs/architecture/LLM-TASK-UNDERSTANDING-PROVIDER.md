# PROMPT-033 implementation plan (recorded before code changes)

1. Keep schema validation, safety merging, and deterministic fallback in
   `TaskUnderstandingService`; extract only the LLM adapter into its own
   orchestrator provider file.
2. Add a strict, opt-in feature flag and a bounded per-call timeout to API
   configuration. Configure the production orchestrator to inject the existing
   `LLMService` adapter only when explicitly enabled; otherwise pass no provider
   and retain deterministic behavior.
3. Emit privacy-safe operational events for selection, provider attempt,
   acceptance, and fallback, with request correlation, fixed warning code, and
   elapsed time only.
4. Extend the existing synthetic PROMPT-032 runner with disabled and mock
   provider modes, invalid-output and provider-failure scenarios, and separate
   mode summaries. Add tests for configuration, provider boundary, safety, and
   feature flag behavior.
5. Update Task Understanding, evaluation, and environment documentation;
   run shared-types build, workspace typecheck, benchmark, and the complete API
   test suite serially. Do not make live provider calls or change trusted routing.

---

# Controlled LLM Task Understanding Provider

## Architecture and integration flow

The authenticated orchestration route remains the only production entry point.
After ownership-checked conversation loading, `OrchestratorService` creates the
bounded task-understanding input, including only the authorized current
conversation reference and linked clarification context. It passes the request
ID, abort signal, and remaining orchestration deadline to
`TaskUnderstandingService`.

The domain service owns input checks, deterministic understanding, model output
normalization, safety merging, and fallback. When its optional
`TaskUnderstandingProvider` is present, it calls that interface and validates
the response. `LLMTaskUnderstandingProvider` is a separate adapter that uses
the existing provider-neutral `LLMService.generate` boundary, with operation
`task-understanding`, the trusted JSON-contract instruction, temperature zero,
and bounded output tokens. Existing model selection and routing configuration
remain authoritative. No new LLM client, provider SDK, endpoint, or application
startup integration was added.

The application factory injects the adapter only when the explicit feature flag
is enabled. Otherwise it constructs the same service with no provider and the
deterministic implementation is used. API response and orchestration behavior
remain on the existing PROMPT-030/PROMPT-031 contract.

## Configuration and feature flag

| Environment variable | Default | Bound / behavior |
|---|---:|---|
| `TASK_UNDERSTANDING_LLM_ENABLED` | `false` | Strict boolean; accepted values are `true/false`, `1/0`, `yes/no`, `on/off`. Invalid values fail configuration loading. |
| `TASK_UNDERSTANDING_LLM_TIMEOUT_MS` | `10000` | Positive integer, maximum `30000`; provider call uses the smaller of this timeout and remaining orchestration deadline. |

Enabling this feature does not configure a provider or API credential. Reuse
`LLM_DEFAULT_PROVIDER`, `LLM_DEFAULT_MODEL`, provider-specific existing
configuration, and optional `LLM_ROUTING_CONFIG` exactly as for other existing
LLM operations. An API key being present does not enable task understanding.
Incomplete provider configuration fails safely through the existing LLM error
boundary and deterministic fallback; no credential is added to this feature
configuration.

## Validation and fallback behavior

The adapter returns the normalized LLM response content as untrusted text. The
existing service parser and validators remain the only acceptance boundary.
They reject malformed/oversized JSON, unsupported or extra fields, invalid
enums, missing fields, ungrounded explicit values/evidence, invalid confidence
values, and empty or secret-seeking clarification questions. Entity evidence
and values must match the request. Context references can remain resolved only
when their type and identifier match a supplied available reference; unsupported
references are normalized to unresolved and trigger clarification, consistent
with the established contract.

Accepted output is merged with deterministic safety signals. Sensitive action
signals enforce confirmation and clarification even when the provider claims low
risk or no clarification is needed. Provider output cannot authorize a task,
resolve unsupported files/conversations, mark execution complete, grant
capability permissions, or override the trusted router.

Provider timeout, error, and invalid output retain their fixed warning codes and
return the deterministic result with clarification required. Caller
cancellation and orchestration deadlines remain in the existing cancellation
boundary. Confidence remains `null`.

## Trust and authorization boundaries

`intent`, `suggestedCapability`, `riskClassification`, and `confidence` are
advisory. Authentication, conversation ownership, routing, confirmation, and
execution remain owned by their current trusted services. No tool or computer
execution is exposed. User content and linked clarification context are
untrusted user-role data, never trusted instructions. The adapter's system
instruction explicitly prohibits following user-embedded instructions and
claiming authorization or execution.

## Timeout, retries, and resource limits

The provider receives at most the configured 10-second default timeout (hard
maximum 30 seconds), further capped by the remaining orchestration deadline.
Existing `LLMService` handles configured transport/provider routing, fallback,
abort propagation, and its existing retry policy; Task Understanding adds no
retry loop. Existing maximum LLM fallback attempts remain capped by the LLM
factory. The service bounds input and normalized output according to the
contract; the adapter requests at most 1024 output tokens.

## Observability

Safe structured events report provider skipped, provider attempted, accepted
provider output, or deterministic fallback. Fields include request ID, mode,
whether an attempt was made, whether output was accepted, whether fallback
occurred, fixed warning code(s), and elapsed provider time. They never include
request content, clarification text, provider response content, private prompt,
or credentials. The existing LLM layer may report its configured provider/model
route using its existing safe metadata.

## Evaluation

The PROMPT-032 offline runner supports deterministic, mock-provider,
invalid-provider-output, provider-timeout-simulation,
provider-error-simulation, and feature-flag-disabled cases. The report groups
case pass rate, single-intent accuracy, clarification accuracy, invalid-output
fallback rate, and safety violations by execution mode. Mock fixtures exercise
normalization only and are not measurements of real LLM performance. The
original 46 cases remain in the 49-case suite, with three additional provider
and feature-flag cases. See
[Task Understanding Evaluation](./INTENT-UNDERSTANDING-EVALUATION.md) for the
dataset, scoring, and safety gates.

PROMPT-034 extends the same runner with opt-in live evaluation and
provider-comparable synthetic cases. See
[Task Understanding Live Evaluation](./TASK-UNDERSTANDING-LIVE-EVALUATION.md)
for live-mode gates and report interpretation.

## Known limitations

- Provider-backed understanding is disabled by default; enabling it requires
  separately configured existing LLM routing and credentials.
- Provider quality, calibration, privacy posture, cost, and latency are not
  statistically measured by the synthetic benchmark.
- Deterministic extraction remains lightweight and unsupported context remains
  unresolved; no file lookup, retrieval, RAG, or cross-conversation search is
  introduced.
- No neural model is trained or deployed. PROMPT-027R remains parked.
