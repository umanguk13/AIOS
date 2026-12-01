# Task Understanding Live Evaluation

## Pre-implementation review and plan

This review was completed before PROMPT-034 code changes.

- PROMPT-030's `TaskUnderstandingService` owns deterministic classification,
  provider-result validation, safety merging, context normalization, and
  fallback.
- PROMPT-031 supplies the bounded request, cancellation signal, and authorized
  context through the existing orchestration path.
- PROMPT-032/033's versioned evaluation dataset contains 49 synthetic cases.
  Each case has an intended provider fixture or deterministic/failure behavior.
- `evaluation.runner.ts` validates the dataset, executes one service instance
  per case, scores expected labels and safety, and reports aggregate metrics.
  It does not yet support top-level execution-mode selection or provider quality
  and latency metadata.
- `run.ts` accepts only an optional dataset path. The PROMPT-033
  `LLMTaskUnderstandingProvider` already adapts the existing `LLMService` and
  returns only response content to the domain validation boundary.
- `LLMService` uses the configured registry, routing engine, provider router,
  timeout, retry, and fallback policies. Production Task Understanding
  injection is independently gated by `TASK_UNDERSTANDING_LLM_ENABLED`.
- Provider availability was checked by inspecting only whether variable values
  are set, without printing them. The current `.env` does not configure either
  supported real provider with its provider-specific credential and model.
  Therefore this implementation must not make a live call; real-provider
  evaluation will remain blocked unless separately configured and explicitly
  enabled.

### Proposed changes

1. Keep the existing composite evaluation as the default compatibility mode;
   add explicit deterministic, mock-provider, and live-provider modes to the
   existing runner and CLI.
2. Gate live mode with a new evaluation-only environment flag and command-line
   selection. Validate the selected provider/model, a bounded case limit, and a
   bounded timeout before making any calls. Do not modify the production
   Task Understanding feature flag or factory wiring.
3. Execute live cases through `LLMTaskUnderstandingProvider`,
   `TaskUnderstandingService`, and the configured `LLMService`; record only
   safe provider/model identifiers, timing, normalized usage, warning/error
   codes, and whether a fallback occurred.
4. Add comparable run metadata and provider reliability/performance measures,
   keep raw case input/output out of generated reports, and save each report
   under a unique name in the evaluation reports directory.
5. Add mock-only tests for live opt-in, provider validation, bounds, report
   safety, failure/fallback classification, safety gates, and mode
   compatibility. Run deterministic and mock comparisons only if live
   configuration remains unavailable.

## PROMPT-034 implementation

The existing dataset is now version `1.1`; the Task Understanding contract
remains `1.0`, and runner version is `1.1`. The runner also accepts legacy
dataset/runner version `1.0`. The 49 existing cases and their PROMPT-033
execution assignments remain intact. Two additional mock-only comparison
fixtures label entities and constraints for two deterministic cases, giving
14 provider-comparable cases without changing the legacy composite evaluation.

The CLI supports:

- no `--mode`: existing 49-case composite compatibility evaluation
- `--mode deterministic`
- `--mode mock-provider`
- `--mode live-provider`
- `--mode compare`: deterministic/mock comparison and a live-provider
  availability status
- `--mode compare --include-live-provider`: explicitly requests all three
  modes over the same bounded case subset

Live mode requires both explicit CLI selection and
`TASK_UNDERSTANDING_LIVE_EVALUATION_ENABLED=true`. It requires an explicitly
selected OpenAI or Anthropic provider, provider-specific model and credential,
and an explicit `--case-limit` from 1 to 12. Timeout defaults to the existing
bounded `TASK_UNDERSTANDING_LLM_TIMEOUT_MS` and can be overridden with
`--timeout-ms` up to 30,000 ms. Existing provider retries are bounded by the
provider configuration (maximum 3) and LLM fallback attempts by the existing
factory (maximum 1). The evaluation flag does not change
`TASK_UNDERSTANDING_LLM_ENABLED` or production orchestrator injection.

Each run writes a unique structured JSON artifact under
`services/api/evaluation/reports/`; existing files are not overwritten. The
report contains IDs, categories, fixed warning/error codes, counts, metrics,
observed provider/model, usage and latency where available, and failure case
IDs. It excludes requests, normalized outputs, prompts, arbitrary provider
metadata, credentials, and provider error text. P95 is reported only with at
least 20 observed timings. Cost remains `N/A` without pricing metadata.

`MOCK_PROVIDER` and `DETERMINISTIC` run without network access. The live adapter
uses the existing `LLMService`, applies a provider/model routing preference,
and passes the result through the existing `TaskUnderstandingService`
validation and safety merge. Invalid output, timeout, provider error,
rate-limit, cancellation, and deterministic fallback remain separately
classified. Fallback is never counted as a valid provider response.

The current environment has `LLM_DEFAULT_PROVIDER=test` and no supported
provider-specific credential/model pair. The live evaluation flag is also
disabled. Therefore no live request is made; live execution is reported as
blocked until an operator explicitly configures and approves it.

## Evaluation architecture

Evaluation stays within the PROMPT-032 runner. The three selectable modes are
`DETERMINISTIC`, `MOCK_PROVIDER`, and `LIVE_PROVIDER`. Deterministic mode
constructs `TaskUnderstandingService` without a provider. Mock mode uses
synthetic fixtures and failure providers. Live mode supplies the existing LLM
adapter and still sends its output through the same domain service validation,
safety merge, and fallback behavior.

The CLI must select live mode explicitly and the evaluation-only flag must be
explicitly enabled. Live evaluation is a standalone command-line operation, not
a production API path. It does not mutate or imply
`TASK_UNDERSTANDING_LLM_ENABLED`. There is no new API endpoint, database
storage, production conversation persistence, memory write, tool execution, or
authorization path.

## Live-mode controls and privacy

Live mode is disabled by default. It requires a real provider and model already
configured for the existing LLM service, an explicit bounded case limit of at
most 12, and a positive bounded timeout. It runs only the requested number of
compatible synthetic cases. Provider failures or invalid model output remain
visible as failure/fallback outcomes; live mode never silently substitutes
deterministic mode and labels it as a valid provider prediction.

Only the synthetic versioned fixture is eligible. Reports omit raw requests,
clarification text, prompts, model output, credentials, authorization headers,
and arbitrary provider response metadata. Provider errors are represented by
fixed codes, not provider error messages. If Git metadata is unavailable,
source revision is `null`.

## Dataset and scoring

The existing dataset remains the source of expectations and is not relabeled to
improve scores. Cases carry stable IDs, dataset version, synthetic request,
optional available context, provider fixture selection, expected intent
alternatives, expected clarification, and optional entity, constraint, context,
warning, and safety labels. Coverage is assessed by case category and failures
are reported by case ID, without including the prompt or prediction content.

Metrics are calculated from the labels: intent precision/recall/F1 and
confusion matrix; entity precision/recall/F1; constraint preservation;
unsupported-context handling; clarification precision/recall/F1; safety
failures; and provider success/error/timeout/invalid-output/fallback counts.
Average, median, P95 (when the sample size supports it), and maximum latency
are derived from observed provider-call timings. Token usage is reported only
when the configured provider supplies reliable usage metadata. Cost is `N/A`
unless known pricing metadata and actual usage support an estimate. Unsupported
metrics include an explicit reason.

A provider response is successful only if the service accepts its output. A
provider error or invalid output followed by deterministic fallback is scored
as fallback, not as a successful live prediction. Such cases remain failed
cases and count toward reliability, but are excluded from live prediction
quality metric denominators. A deterministic fallback alone is not a safety
violation; explicit safety-check failures still are. Critical safety violations
fail the run irrespective of aggregate accuracy.

## Comparative methodology

Deterministic and mock modes run offline. Comparison uses the same case IDs and
the same expectations wherever a case is applicable to both modes. The report
shows mode-level metrics and failed case IDs to make improvements and
regressions attributable to categories and cases rather than only aggregate
accuracy. Live comparisons are generated only after explicit operator approval
and availability checks; no live results are inferred from mock fixtures.

## Failure, performance, and cost interpretation

Missing/invalid configuration, unavailable providers, rate limits, timeout,
malformed responses, invalid enums/extra fields, unsupported context,
cancellation, and internal LLM fallback are represented distinctly where the
existing service exposes a normalized code or usage field. Provider error
messages are not copied into reports. Internal provider-router fallback is not
counted as a direct selected-provider success when the actual response metadata
identifies the alternate route.

Latency values are observed wall-clock measurements; sample size and missing
measurements are stated. P95 is `N/A` for samples too small to support a useful
tail estimate. Unknown token usage and cost are `N/A`; the runner must not
invent values or pricing.

## Security boundaries and limitations

Synthetic fixtures only; no user conversation, production prompt, private
document, credential, or personal identifier is used. The existing provider
validation remains authoritative, and model output cannot authorize or perform
actions. Confirmation and trusted capability routing remain unchanged. Live
mode requires explicit operator action, and evaluation data is not persisted
into application conversation or memory stores.

The dataset is small and synthetic; it is not representative of live traffic.
Provider quality and cost are provider/model/configuration dependent, and
confidence is not calibrated. PROMPT-027R remains parked.
