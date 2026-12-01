# PROMPT-022R Result

## Status

Completed with documented cancellation and deployment limitations.

## Executive Summary

Implemented a provider- and framework-neutral neural model execution boundary through the existing Node.js AI Engine client and Python model registry. The Python registry is the single source of truth for registered neural model descriptors and runtime implementations. A deterministic `test.classifier.v1` reference model is available through authenticated internal inference endpoints.

The capability resolver keeps ordinary orchestrator requests on `LLM`; embeddings remain on their existing PROMPT-019R path. Neural execution is available only to trusted server-side code through `OrchestratorService.executeNeuralModel`. No public route or Angular control accepts a model ID.

**PROMPT-022R establishes model execution boundaries; it does not implement autonomous model selection or agent behavior.**

## Implementation

- Added `NeuralModelExecutor` and `RegisteredNeuralModelExecutor` contracts, composing the existing `AIEngineClient` rather than adding a second HTTP client.
- Added a normalized capability resolver for `LLM`, `NEURAL_MODEL`, and `EMBEDDING`. The regular orchestrator continues to resolve to `LLM`.
- Reused the Python `ModelRegistry`, adding stable logical IDs, duplicate checks, explicit versions, controlled lifecycle status (`REGISTERED`, `ENABLED`, `DISABLED`), descriptor lookup/listing, and protection against removing registered neural definitions at runtime.
- Added the internal Python endpoints `GET /internal/v1/models`, `GET /internal/v1/models/{modelId}`, and `POST /internal/v1/models/infer`.
- Required existing Node→Python Bearer service authentication on all neural model endpoints, independent of the legacy inference auth toggle. Request and execution IDs are propagated and verified against trusted headers.
- Added the `test.classifier.v1` deterministic model. Input is exactly `{"features":[...]}` with 1–128 finite numeric values. Output is `{"label":"class_0"|"class_1","score":number}`, with the maximum feature as score and threshold `0.5` for the label.
- Enforced schema, JSON safety, per-model and global input/output byte limits, model operation allowlisting, and bounded execution deadlines.
- Disabled retries for deterministic model inference. Normalized model errors and safe execution metadata include queue wait, model latency, total AI Engine latency, task, version, and status.
- Added structured execution telemetry without logging model input, model output, credentials, or implementation details.
- No database/Sequelize changes, migrations, Redis state, Angular UI, model training, model upload, dynamic imports, package installation, or external ML dependencies were added.

## Acceptance Checklist

| Requirement | Result | Evidence / limitation |
|---|---|---|
| Provider/framework-neutral Node execution abstraction | PASS | `NeuralModelExecutor` composes existing `AIEngineClient` |
| Python neural-model contract and runtime | PASS | `BaseModel` validation hooks and registered inference service |
| Controlled authoritative model registry | PASS | Python `ModelRegistry`; code-only registration |
| Stable logical IDs, descriptors, explicit versions | PASS | Catalog and descriptor endpoints; malformed IDs and unknown IDs rejected |
| REGISTERED / ENABLED / DISABLED lifecycle | PASS | Registry lifecycle API; disabled models cannot run; active definitions cannot be removed |
| Input and output validation/size limits | PASS | Pydantic request boundary, model validators, global and model-specific byte caps |
| Normalized errors | PASS | Model-specific error codes and sanitized messages |
| Timeout and cancellation propagation | PARTIAL | Node signal/deadline reaches AI Engine; Python bounds wait/load/predict, but a running worker thread cannot be forcibly terminated |
| Arbitrary paths, modules, URLs, packages, Python, shell, uploads prevented | PASS | Logical-ID allowlist/registry lookup; strict request fields; no loader/upload/public execution route |
| Internal service authentication and ID propagation | PASS | Internal routes always require configured Bearer token; Python checks request/execution ID agreement |
| Deterministic reference classifier | PASS | `test.classifier.v1`, CPU-only, no external dependencies/network/database/filesystem |
| Node→Python contract and Python API tests | PASS | Mocked Node transport contract plus authenticated Python route/service tests |
| Orchestrator capability boundary | PASS | LLM default, trusted internal neural method, no public model ID |
| Existing embedding/LLM behavior preserved | PASS | Existing paths remain independent; normal orchestrator still delegates to LLM conversation strategy |
| Safe telemetry | PASS | Events contain IDs, model/version/task, latency, state, and normalized codes only |
| No model training or model upload | PASS | Not implemented |
| No ORM/database changes | PASS | No migrations or schema changes |

## Documentation

Created [Neural Model Execution Boundary](../architecture/NEURAL-MODEL-EXECUTION.md) covering the Node/Python contracts, registry, descriptors, lifecycle, versioning, schemas, errors, limits, authentication, capability resolution, reference model, and future framework/GPU/agent boundaries. Updated the [orchestrator architecture contract](../architecture/ORCHESTRATOR.md) to describe default capability resolution and the trusted-only neural path.

## Validation

| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm test` | PASS; API 122 passed, 3 skipped; root smoke test 1 passed |
| `npm run web:test` | PASS; 1 test passed |
| `npm run web:build` | PASS |
| `npm run lint` | PASS; configured Angular development build |
| Python AI Engine `pytest` | PASS; 23 passed (Python 3.14/dependency deprecation warnings) |
| Python AI Engine `ruff check app tests` | PASS |
| Python AI Engine `ruff format --check app tests` | PASS |
| PostgreSQL integration suite | PASS; 5 passed against `aios_test` after verifying the target database |

No live external model/provider request was made; the reference model is local and deterministic.

## Known Limitations

1. Python executes synchronous model code in a worker thread. A timeout bounds the caller's wait but cannot forcibly stop already-running Python/native work; cancellation is best-effort.
2. The reference classifier is a contract fixture, not a production classifier.
3. Model registration and lifecycle changes are application-controlled runtime configuration; no public management API, persisted registry, or descriptor cache is provided.
4. The internal AI Engine endpoints require `AI_ENGINE_INTERNAL_TOKEN` even if the legacy `AI_ENGINE_AUTH_ENABLED` flag is disabled. Production deployment must configure the same internal token for Node and Python.
5. Neural execution is intentionally not exposed as a public API. Future public capability selection requires an explicit authorization and policy design.

## Readiness

The execution boundary is ready for trusted internal server-side callers. The existing public orchestrator remains LLM-driven, embeddings remain unchanged, and no autonomous selection or agent behavior is claimed.
