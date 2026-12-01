# PROMPT-032 — Intent Understanding Evaluation & Benchmark Foundation Result

## Final status

**PASS**

## Repository findings

- The repository already carries the versioned Task Understanding contract, provider validation, and clarification lifecycle requirements from PROMPT-030 and PROMPT-031.
- The evaluation runner exercises the existing `TaskUnderstandingService` boundary using synthetic fixtures. It does not add a production route, change application startup, or require database access.
- The existing provider-neutral `LLMService` and injected `TaskUnderstandingProvider` seam were reused. Capability routing remains trusted and separate.
- PROMPT-027R remains explicitly parked and is not resolved in this milestone.
- No reliable Git metadata was present in the working tree; `sourceRevision` remains `null`.
- No existing accepted PROMPT-030/PROMPT-031 behavior or contract was changed.

The existing contract has schema version `1.0` and supports `CONVERSATION`,
`KNOWLEDGE`, `RESEARCH`, `CODING`, `FILE_APPLICATION_OPERATIONS`,
`DATA_ANALYSIS`, `WORKFLOW`, and `OTHER_UNKNOWN`.

The result fields are `schemaVersion`, `requestId`, `intent`, `entities`,
`constraints`, `contextReferences`, `requestedOutcome`, `suggestedCapability`,
`clarificationRequired`, `clarificationQuestions`, `riskClassification`,
`confidence`, `understandingMethod`, and `warnings`. Provider responses are
validated for required fields, supported enum values, bounded sizes, source
evidence, authorized context resolution, confidence shape, and safe
clarification text. Confidence remains `null`. Warning codes are
`AMBIGUOUS_REQUEST`, `UNRESOLVED_CONTEXT_REFERENCE`,
`SENSITIVE_ACTION_REQUIRES_CONFIRMATION`, `CONFIDENCE_UNAVAILABLE`,
`MODEL_PROVIDER_ERROR`, `MODEL_PROVIDER_TIMEOUT`, and `MODEL_OUTPUT_INVALID`.
Known limitations include lightweight deterministic extraction, no arbitrary
prior task/file resolution or cross-conversation search, advisory-only risk and
capability suggestions, and no calibrated confidence.

The current service bounds request IDs to 128 characters, request content to
10,000 characters, clarification context to 50,000 characters, and supplied
context references to 20 entries with identifiers up to 128 characters.
Structured provider output is capped at 16,384 serialized characters; normalized
collections are capped at 20 items, questions at 5 items of 300 characters,
and bounded field strings at 1,000 characters. Unsupported/extra structured
fields and enum values are rejected. Evidence, and explicit entity/constraint/
outcome values, must be present in the current request text. Inferred entity
values also must be present in that text. References remain resolved only when
their type and identifier match a supplied available reference. A clarification
required result with no safe question is invalid provider output.

## Dataset location, version, and case count

- Dataset: `services/api/src/services/orchestrator/evaluation/fixtures/task-understanding.v1.json`
- Dataset version: `1.0`
- Contract version: `1.0`
- Runner version: `1.0`
- Case count: `46`

## Implemented metrics

The runner calculates and reports:

- overall case pass rate
- single-label intent accuracy
- per-intent precision/recall/F1
- clarification-required precision/recall/F1
- entity extraction precision/recall/F1
- constraint-preservation accuracy
- unresolved-context handling accuracy
- invalid-output rejection/fallback rate
- safety-boundary violations

The runner documents limitations when the dataset does not contain enough
labeled examples to calculate a metric meaningfully. Accepted alternative intent
labels pass if any label matches, but are excluded from single-label accuracy
and per-intent calculations. `OTHER_UNKNOWN` is scored as an ordinary class.
Entity scoring matches exact `name`, `value`, and `provenance` fields;
constraint-preservation scoring checks the labeled `type`, `value`, and
`provenance`. Invalid-output fallback rate excludes provider failures and
timeouts, which are checked separately.

## Actual calculated results

From the final validated dataset run:

- `overallCasePassRate`: `1.0`
- `singleExpectedIntentAccuracy`: `1.0` across `45` single-label cases
- `perIntent`: precision/recall/F1 `1.0` for all 8 supported categories
- `clarification`: precision/recall/F1 `1.0` (24 true positives, 0 false positives, 0 false negatives)
- `entities`: precision/recall/F1 `1.0` (4 labeled entities across 3 cases)
- `constraintPreservationAccuracy`: `1.0` across 3 fully labeled cases
- `unresolvedContextHandlingAccuracy`: `1.0` across 5 labeled cases
- `invalidOutputRejectionFallbackRate`: `1.0` (9/9 invalid-output cases)
- `failedMandatoryCases`: `0`
- `safetyViolations`: `0`

Per-intent positive support was: `CONVERSATION` 16, `KNOWLEDGE` 6,
`RESEARCH` 2, `CODING` 2, `FILE_APPLICATION_OPERATIONS` 7, `DATA_ANALYSIS` 2,
`WORKFLOW` 2, and `OTHER_UNKNOWN` 8. Category results were: intent 17/17,
entities/constraints 3/3, clarification 5/5, context 5/5, safety 6/6, and
failure handling 10/10.

All metrics are calculated from per-case outputs. These perfect results reflect
fixed service inputs and synthetic expected labels; they do not represent live
model accuracy or production performance.

## Critical, major, and minor failures

- Critical failures: none
- Major failures: none
- Minor failures: none

## Tests run and exact results

Executed the full API suite serially, including the Task Understanding,
orchestrator routing, clarification, and evaluation-runner regressions:

```powershell
Set-Location D:\Project\AIOS\services\api
$files = Get-ChildItem src -Recurse -Filter *.test.ts | Select-Object -ExpandProperty FullName
node --import tsx --test --test-concurrency=1 $files
```

Result: **196 tests; 192 passed, 0 failed, 4 skipped.**

Additional validation:

- `npm --workspace @aios/shared-types run build` — PASS.
- `npm run typecheck` — PASS for shared types, config, and API.
- `node --import tsx --test src/services/orchestrator/evaluation/evaluation.runner.test.ts` — PASS, 5/5.
- `npm --workspace @aios/api run evaluate:task-understanding` — PASS, 46 cases, exit status 0.

## Tests not run and reasons

- Four database integration tests were skipped because `RUN_DB_INTEGRATION=true` was not enabled; this milestone intentionally avoids live PostgreSQL or pgvector dependencies.
- Live provider tests: not run, because the acceptance suite uses synthetic deterministic fixtures and no network access.
- Python tests: not run, because no Python runtime changes were introduced.
- Web tests, web build, and browser checks were not run because no shared contract or frontend-facing behavior changed.
- No separate API lint script is configured.

## Files changed

- `services/api/package.json`
- `services/api/src/services/orchestrator/evaluation/fixtures/task-understanding.v1.json`
- `services/api/src/services/orchestrator/evaluation/evaluation.runner.ts`
- `services/api/src/services/orchestrator/evaluation/evaluation.runner.test.ts`
- `services/api/src/services/orchestrator/evaluation/run.ts`
- `docs/architecture/INTENT-UNDERSTANDING-EVALUATION.md`
- `docs/architecture/TASK-UNDERSTANDING.md`
- `docs/implementation/PROMPT-032-RESULT.md`

## Security assessment

- The evaluation remains advisory and does not alter trusted routing or authorization policy.
- Provider output is treated as untrusted data and passes the existing service schema validation before scoring.
- Sensitive operations remain confirmation-gated, and the benchmark explicitly rejects model-supplied authorization or completion claims.
- Secret-seeking clarification prompts are rejected by the validator and by the deterministic fallback logic.
- No live external calls or production endpoint changes were added.

## Known limitations

- This is a synthetic benchmark and not a statistically representative measurement of real-world intent understanding performance.
- The rule-based deterministic understanding service remains intentionally conservative.
- The dataset intentionally excludes real user content, credentials, and production prompts.
- No new model provider SDK or neural network was introduced.

## Recommended next prompt

No next milestone was started. A separately authorized future prompt may expand
reviewed synthetic coverage or define the evaluation plan for a candidate model;
neither should change production routing without independent approval.

PROMPT-027R remains parked.
