# PROMPT-034 — Privacy-Safe Task Understanding Evaluation

## Status

**PARTIAL** — the offline evaluation framework and its controls are implemented
and verified. Live-provider evaluation was not executed because explicit
evaluation opt-in is disabled and no supported live provider configuration is
available in this environment.

## Delivered

- Reviewed the PROMPT-030–033 Task Understanding service, provider integration,
  configuration, and evaluation runner before implementation.
- Kept the existing 49-case composite evaluation as the default. Added explicit
  deterministic, mock-provider, live-provider, and comparison modes while
  retaining support for dataset/runner version `1.0`.
- Added the independent, default-off
  `TASK_UNDERSTANDING_LIVE_EVALUATION_ENABLED` gate. It does not change
  `TASK_UNDERSTANDING_LLM_ENABLED` or production provider injection.
- Required explicit mode selection, supported provider/model/credentials, a
  bounded timeout, and an explicit live case limit of 1–12. Live cases use only
  the synthetic dataset and pass through the existing LLM service and
  TaskUnderstandingService validation/safety boundary.
- Added fixed-code provider/reliability telemetry, metrics and unique,
  privacy-safe JSON report artifacts. Reports exclude request text, prompts,
  normalized outputs, credentials, and arbitrary provider error text.
- Added two comparison-only synthetic labeling fixtures; the comparable offline
  subset contains 14 cases without changing the existing 49-case composite
  assignments.
- Ensured deterministic fallback is never accepted as a live prediction. It
  remains a failed case and reliability event, is excluded from predictive
  quality metric denominators, and is not by itself counted as a safety
  violation.
- Kept PROMPT-027R parked. No PROMPT-035 work was started.

## Offline evaluation results

The final comparison report used the same 14 case IDs in each offline mode:

| Mode | Cases passed | Intent accuracy | Clarification F1 | Entity F1 | Constraint accuracy | Safety violations |
|---|---:|---:|---:|---:|---:|---:|
| Deterministic | 10/14 | 0.786 | 0.857 | 0.750 | 1.000 | 0 |
| Mock provider | 14/14 | 1.000 | 1.000 | 1.000 | 1.000 | 0 |

Four cases passed only in mock mode: inferred entity provenance and three
clarification/constraint cases. These are synthetic fixture comparisons and do
not represent live LLM performance.

The compatibility benchmark passed **49/49 cases**, with zero safety
violations. The comparison report records live evaluation as blocked with
reason code `LIVE_EVALUATION_DISABLED`. The configured provider is `test`, and
no supported real-provider credential/model pair is available. No live request
or network call was made.

Final generated reports:

- `services/api/evaluation/reports/task-understanding-6ac67d31-e051-4ef1-af66-61aab3290efa.json` — offline comparison.
- `services/api/evaluation/reports/task-understanding-7a225d86-9d02-436a-ac97-ffc34c8196e8.json` — compatibility benchmark.

Reports contain no source revision because Git metadata is unavailable in this
workspace.

## Verification

- Focused configuration, provider, Task Understanding, and evaluation tests —
  **31 passed, 0 failed**.
- `npm run typecheck` — **PASS**.
- `npm --workspace @aios/api test -- --test-concurrency=1` — **213 tests,
  209 passed, 0 failed, 4 skipped**. Database integration tests were skipped.
- `npm --workspace @aios/api run evaluate:task-understanding -- --mode compare`
  — **PASS**, 14 comparable synthetic cases; no safety violations.
- `npm --workspace @aios/api run evaluate:task-understanding` — **PASS**, 49
  compatibility cases; no safety violations.
- The final report artifacts were checked for request/prompt/output/provider
  error fields and contain none.

## Limitations

The labeled set is small and synthetic. No live-provider quality, latency,
token usage, cost, or confidence calibration was measured. Live evaluation
requires explicit operator approval and valid provider configuration. These
results must not be used to change trusted routing or production behavior.
