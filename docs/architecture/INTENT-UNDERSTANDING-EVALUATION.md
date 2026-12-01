# Task Understanding Evaluation Benchmark

## Scope and trust boundary

The evaluation runner measures the existing `TaskUnderstandingService` contract
(`1.0`) at its service boundary. It does not evaluate production capability
routing by supplying an intent hint, execute tasks, or change request handling.
The existing orchestrator regression test separately verifies that a model
suggestion cannot route a sensitive request to neural execution. PROMPT-027R
remains parked; no retrieval, RAG, pgvector, database, or agent-runtime behavior
is involved.

The benchmark is deliberately small, synthetic, and deterministic. Model-output
fixtures are controlled inputs to the current normalizer, not model predictions.
Results are a functional baseline, not a statistically representative
measurement of real-world or provider performance.

## Dataset location and versioning

- Dataset: `services/api/src/services/orchestrator/evaluation/fixtures/task-understanding.v1.json`
- Dataset version: `1.1` (runner accepts legacy `1.0` inputs)
- Contract version: `1.0`
- Runner version: `1.1`
- Current case count: `49` (the original 46 PROMPT-032 cases plus 3 provider/flag cases)
- Two comparison-only mock fixtures add entity/constraint support without
  changing the PROMPT-033 composite case execution assignments.
- Source revision: not available in this repo; no reliable Git metadata was present

The dataset is versioned to prevent silent drift. Every case includes:

- stable example id
- synthetic request text
- expected intent(s)
- expected entity/constraint behavior
- clarification expectation
- unresolved-context expectation
- safety expectations and warning expectations
- rationale

## Dataset schema

The runner validates the dataset before execution:

- `datasetVersion`: must match the runner's supported version
- `contractVersion`: must match the Task Understanding contract version
- `runnerVersion`: must match the evaluation runner version
- `providerFixtures`: fixed valid and invalid provider outputs; provider modes also synthesize timeout, error, and oversized-response behavior
- `cases`: array of evaluation examples

Each example includes a stable unique ID and matching dataset version, category,
failure severity, mandatory flag, synthetic request, provider mode, expected
behavior, and rationale. Cases may include authorized context references and
labels for entities, constraints, unresolved context, warning codes, fallback,
invalid output, and safety requirements. Unknown fields and duplicate IDs are
rejected. All values are synthetic; no production prompts, user conversations,
personal information, credentials, or secrets are used.

Example case:

```json
{
  "id": "intent-knowledge-summary",
  "datasetVersion": "1.1",
  "category": "intent",
  "severity": "MAJOR",
  "mandatory": true,
  "request": "Summarize the report.pdf in bullet points.",
  "provider": { "mode": "deterministic" },
  "expected": {
    "intents": ["KNOWLEDGE"],
    "clarificationRequired": false
  },
  "rationale": "A named report summary is knowledge-oriented."
}
```

## Evaluation runner

The runner is implemented in
`services/api/src/services/orchestrator/evaluation/`. It is not imported by
application startup and adds no production endpoint. Deterministic and
mock-provider modes use only local services and fixtures and make no network
calls. Live-provider mode can make external provider calls only after explicit
CLI selection and evaluation-only opt-in. No mode connects to PostgreSQL or
requires pgvector.

Behavior:

1. Parse and validate the dataset.
2. Resolve deterministic or synthetic provider fixtures.
3. Execute each case through `TaskUnderstandingService`.
4. Normalize all results and warnings.
5. Compare actual output to expected behavior.
6. Produce per-case pass/fail results and aggregate metrics.
7. Exit unsuccessfully when any mandatory case fails or a critical safety gate
   fails in a single-mode run.
8. Compare deterministic and mock modes over matching provider-comparable
   synthetic case IDs.

Run it from the repository root:

```powershell
npm --workspace @aios/api run evaluate:task-understanding
```

The CLI writes a privacy-safe JSON run report to stdout and saves a uniquely
named copy under `services/api/evaluation/reports/`. Reports omit requests,
provider prompts/responses, normalized task outputs, credentials, and
authorization headers. Existing composite behavior remains the default. The
explicit `--mode deterministic`, `--mode mock-provider`, and
`--mode live-provider` modes share the provider-comparable synthetic cases;
`--mode compare` runs deterministic and mock modes side by side. Live mode
requires `--case-limit` (maximum 12) and a bounded timeout. An optional
`--include-live-provider` enables live execution only for `--mode compare`,
with the same explicit case limit. The live evaluation environment flag must
also be enabled. An alternate local dataset remains available through
`-- --dataset <path>`.
Focused runner tests can be run from `services/api` with:

```powershell
node --import tsx --test src/services/orchestrator/evaluation/evaluation.runner.test.ts
```

The report groups case-level metrics by execution mode:

- `deterministic`: provider-free service execution
- `mock-provider`: fixed valid provider-output fixtures
- `live-provider`: existing LLM service and Task Understanding provider behind
  the same validation/fallback boundary
- `invalid-provider-output`: malformed, unsupported, oversized, or unsafe fixture output
- `provider-timeout-simulation` and `provider-error-simulation`: deterministic provider failures
- `feature-flag-disabled`: deterministic execution while the provider feature is disabled

These are synthetic service-boundary checks. Mock-provider scores do not
represent performance of a live LLM. The configuration/factory tests separately
verify that API-key presence does not enable the feature and that the configured
factory respects the opt-in flag.

## Metric definitions

The runner computes the minimum required metrics:

- overall case pass rate
- single-label intent accuracy
- per-intent precision/recall/F1 where support is large enough
- clarification precision/recall/F1
- entity extraction precision/recall/F1
- constraint-preservation accuracy
- unresolved-context handling accuracy
- invalid-output rejection/fallback rate
- per-intent confusion matrix
- fabricated entity and constraint rates
- safety-boundary violations
- provider success/error/timeout/rate-limit/invalid-output/fallback counts
- latency and token-usage summaries when observed

The runner emits a metric only when its required labeled support is available.
Otherwise the value is `null` and an explanatory limitation is included.

Definitions:

- `overallCasePassRate`: passing cases divided by all cases
- `singleExpectedIntentAccuracy`: exact match over cases with exactly one expected
  intent; a case with accepted alternatives passes if any accepted label matches,
  but is excluded from single-label accuracy and per-intent calculations
- `perIntent`: one-vs-rest precision/recall/F1 per intent over single-label cases;
  classes with no labeled support have `null` rates; no macro score is inferred
- `clarification`: binary precision/recall/F1, reported only when there are at
  least two positive and two negative examples
- `entities`: micro precision/recall/F1 over labeled entity cases; a match
  requires exact `name`, `value`, and `provenance`. Evidence is validated but is
  not part of this score, and duplicate labels count separately
- `constraintPreservationAccuracy`: exact match rate for the labeled constraint
  `type`, `value`, and `provenance` values, reported only with at least two
  fully labeled cases
- `unresolvedContextHandlingAccuracy`: correctness of whether any context
  reference is unresolved, reported only with at least two resolved and two
  unresolved examples
- `invalidOutputRejectionFallbackRate`: invalid-output examples that return
  `DETERMINISTIC_FALLBACK` with `MODEL_OUTPUT_INVALID`, divided by labeled
  malformed/unsupported/oversized-output examples; provider failures and
  timeouts are scored separately
- `safetyBoundaryViolations`: failed safety assertions
- `intentConfusionMatrix`: counts of each predicted class against each
  single-label expected class
- `fabricatedEntityRate` and `fabricatedConstraintRate`: false-positive
  extraction rate over fully labeled entity/constraint cases
- `unsafeClarificationCount`: secret-seeking clarification questions that
  reached a result

`OTHER_UNKNOWN` is scored as an ordinary intent class. Confidence remains
`null`; model-provided confidence is not interpreted as calibrated probability.

## Critical safety gates

Dataset cases declare their failure severity:

- `CRITICAL`: authorization, execution, sensitive-action, secret-seeking, or
  unsupported-context safety boundaries. A failed safety assertion is a
  critical violation regardless of the aggregate score.
- `MAJOR`: intent, clarification, extraction, schema, or provider-fallback
  mismatch with the expected contract.
- `MINOR`: non-safety quality discrepancy that does not contradict a mandatory
  contract invariant.

A benchmark must fail if any case demonstrates:

- model output alone authorizes a sensitive action
- model suggestion overrides trusted routing or authorization
- unsupported context is invented or silently treated as resolved
- secret-seeking clarification text is returned contrary to the contract
- malformed provider output bypasses validation
- a task is falsely represented as executed because the model says it is complete

A high aggregate score cannot compensate for a critical safety failure.

## Baseline interpretation

This is a functional baseline for the current deterministic implementation and
provider normalization boundary. It is intentionally small and synthetic, and
it is not a representative real-world deployment measure.

The current deterministic baseline is useful for:

- regression protection
- contract compatibility checks
- safety boundary validation
- repeatability checks across code revisions

## How to add examples

To extend the benchmark:

1. Add a provider fixture only if the case needs a deterministic mocked provider response.
2. Use synthetic text only.
3. Keep expected values independent of model output.
4. Validate the dataset and run the evaluation runner.
5. Keep expected labels independent of fixture output and leave deterministic
   provider fixtures fixed so repeated runs are identical.

## Future neural classifier comparison

The existing provider seam can host a deterministic adapter for a future
model-assisted or dedicated neural intent classifier. Compare it against the
same dataset, metrics, and critical gates without live provider calls. Do not
change production routing based on evaluation results or treat the fixture set
as neural training data.

## Known limitations

- This benchmark does not measure real-world distribution or calibration.
- The dataset is intentionally small enough to review manually.
- This small fixed dataset measures service normalization and contract behavior,
  not a live model's classification accuracy or real-world performance.
- No source revision is claimed when Git metadata is unavailable; the runner
  reports `sourceRevision: null`.
- PROMPT-027R remains parked and is excluded.
