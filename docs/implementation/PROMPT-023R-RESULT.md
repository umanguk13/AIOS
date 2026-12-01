# PROMPT-023R — AI Capability Routing & Task Classification Boundary Result

## Status

Partially Completed — implementation and non-database verification completed; the required PostgreSQL regression is blocked by database credentials unavailable in this run.

## Executive Summary

Implemented the deterministic task-classification and capability-routing boundary in Node.js. Task classification, capability policy, and neural model selection are separate steps. Neural model compatibility is derived from the authenticated Python AI Engine catalog; Node does not duplicate the model registry.

The public `/api/v1/ai/orchestrate` request remains chat-shaped and rejects routing controls, task hints, model IDs, and provider overrides. It continues using the existing LLM conversation pipeline. Neural or embedding intent in a chat request is explicitly marked as an LLM fallback when the chat contract cannot execute/return a typed specialized result. The LLM receives instructions not to claim that neural inference or embedding generation occurred.

Trusted internal callers can use allowlisted task hints with `routeTrustedTask`, `executeRoutedNeuralModel`, and `executeRoutedEmbedding`. The neural method selects an enabled compatible model from the Python catalog; the embedding method uses the existing PROMPT-019R `EmbeddingService`. Neither accepts caller-selected model/provider IDs.

**PROMPT-023R uses deterministic routing and does not implement autonomous capability selection.**

## Existing Architecture Reused

- Existing PROMPT-021R `OrchestratorService`, `DirectLLMExecutionStrategy`, conversation pipeline, authentication context, cancellation, and request/execution correlation.
- Existing PROMPT-022R `NeuralModelExecutor`, `AIEngineClient`, authenticated Python model catalog, and execution boundary.
- Existing PROMPT-019R `EmbeddingService` and configured provider registry.
- Existing Sequelize-only database architecture; no new database-backed policy or model registry.

## Capability Taxonomy

Supported capabilities: `LLM`, `NEURAL_MODEL`, and `EMBEDDING`. Future capabilities `RETRIEVAL`, `VISION`, `SPEECH`, and `AGENT` were not implemented.

## Task Taxonomy

Added the controlled task types `CONVERSATION`, `TEXT_GENERATION`, `TEXT_ANALYSIS`, `CLASSIFICATION`, `REGRESSION`, `ANOMALY_DETECTION`, `IMAGE_CLASSIFICATION`, `CLUSTERING`, `FORECASTING`, `EMBEDDING_GENERATION`, and `UNKNOWN`.

## Deterministic Classifier

Added the `TaskClassifier` abstraction and its current implementation, `DeterministicTaskClassifier`. Rules are local, explicit, phrase/operation-based, and versioned as `deterministic-rule-v1`. Educational intent is checked before specialized terms, so “Explain anomaly detection” maps to `TEXT_ANALYSIS`, while “Detect anomalies in this sensor dataset” maps to `ANOMALY_DETECTION`.

Rule confidence is a deterministic routing confidence, not a model probability. The rule set uses `0.95` for explicit specialized operations, `0.85` for strong rules, `1.0` for a trusted internal task hint, and `0.0` for ambiguous/unmatched requests.

## Classification Rules

The initial bounded rules cover educational/explanatory requests, embedding generation, image classification, anomaly detection, forecasting, clustering, regression, generic classification, text analysis/summarization, and text generation. Ambiguous specialized terms and unmatched requests produce `UNKNOWN`, which safely routes to LLM. No LLM, ML model, external API, or Python call is used for classification.

## Routing Policy

Added code-defined policies under `capability-policy-v1`, including enabled/disabled state, allowed capabilities, default capability, confidence threshold, allowed neural model types, and fallback capability. Ordinary conversational, text-generation, text-analysis, and unknown tasks use LLM. Specialized neural tasks require confidence at or above `0.70`; embedding-generation tasks select `EMBEDDING`.

Fallback is policy-controlled. A typed internal neural request with no enabled compatible model fails with a normalized routing error rather than pretending the LLM ran the specialized model. The chat endpoint can use LLM as a conversational fallback, but explicitly records that the specialized operation did not execute.

## Capability Selection

Capability selection is separate from classification and model selection. The public orchestrator always hands its chat-shaped request to the existing LLM execution path. A public specialized request may therefore report `selectedCapability` (policy choice) separately from `actualCapability` (`LLM`) and sets `fallbackUsed`.

Trusted internal code can route and execute typed neural or embedding requests using the existing capability services. No new public routing endpoint or UI was added.

## Model Compatibility

For a neural task, routing reads normalized descriptors from the authenticated Python catalog. A model is eligible only when its task type matches, its model type is allowed by task policy, and status is `ENABLED`. `REGISTERED`, `DISABLED`, unknown, and incompatible models cannot execute. Catalog failure is surfaced in safe logs and causes only the policy-allowed LLM conversational fallback.

## Model Selection

Model selection is deterministic: compatible enabled descriptors are sorted by logical model ID and version. Neural execution uses the selected catalog model ID; the task-routing API does not accept an arbitrary caller model ID. The Python model registry remains authoritative.

## Fallback

Fallback metadata includes task, actual capability, fallback flag, safe reason code/text, and routing version. For chat fallback, the LLM is explicitly instructed not to claim it generated embeddings or performed neural inference. If a trusted typed neural request has no compatible model, it returns a normalized `ROUTING_NO_COMPATIBLE_MODEL` (or disabled/low-confidence equivalent) error instead of silently switching capabilities.

## Routing Version

Every decision includes `deterministic-rule-v1`; policy decisions use `capability-policy-v1`. Rule changes that alter behavior must update routing version and tests.

## Routing Trace

Internal structured decisions carry task type, routing confidence, selected capability, model ID/version when selected, reason code/text, policy version, routing version, and fallback metadata. Trace reasons are fixed and do not contain user prompt or memory. The public orchestration response exposes only safe routing metadata and omits confidence, raw matches, model ID/version, prompts, memory, policy internals, and credentials.

## Orchestrator Integration

Integrated routing into `OrchestratorService`. Ordinary requests do not query Python’s model catalog; only tasks whose policy can select a neural model do so. Public orchestration response remains conversational. Trusted internal methods route typed neural inputs through `NeuralModelExecutor` and typed text through the existing `EmbeddingService`.

## Security

- Public request schema continues to allow only `conversationId` and `content`; arbitrary capability, task hint, model, provider, fallback, and strategy fields are rejected.
- Trusted task hints must be task-taxonomy values and are accepted only through service-internal calls.
- Model selection requires task/model-type compatibility and enabled status from the authenticated Python registry.
- No arbitrary Python, shell, filesystem, browser, agent, or tool execution was added.
- Routing trace and telemetry omit raw prompts, memory, system context, credentials, and inference data.
- Routing errors use normalized `ROUTING_*` codes and safe messages.

## Telemetry

Added `capability.routing.completed` events with request/execution IDs, routing/policy versions, task type, rule confidence, selected actual capability, model ID when applicable, fallback state, reason code, and latency. Catalog failure logs include only IDs and normalized error codes. Raw user text is not logged.

## Metrics

Added internal process-local counters for total decisions, LLM/neural/embedding decisions, unknown tasks, fallbacks, low-confidence decisions, accumulated routing latency, compatible-model misses, and disabled compatible models. No public metrics endpoint, persistence, Redis cache, or monitoring platform was added.

## Angular Changes

No routing UI or user control was added. Updated only the typed orchestration response model to describe safe routing metadata; it intentionally omits confidence and model IDs.

## Database Changes

None. No migration, Sequelize model, table, or routing-rule persistence was introduced.

## Tests

### Unit Tests

Deterministic classification coverage includes explanatory intent, anomaly detection, forecasting, image classification, embeddings, summary, text generation, and ambiguity. Policy tests cover confidence threshold, enabled/disabled policy, capability restrictions, fallback enabled/disabled, and deterministic selection.

### Routing Tests

Coverage includes compatible, incompatible, missing, disabled, and registered-only models; stable model ordering; trusted task hints; safe LLM fallback; routing version; telemetry metrics; and low-confidence fallback.

### Security Tests

Public API rejects capability/model override and task-hint fields. Trusted internal task hints are allowlisted. Typed neural execution chooses a registry model rather than accepting a caller model ID. Existing neural executor checks disabled models and input bounds.

### Integration Tests

Focused routing/orchestration/API/neural/embedding regression run: 29 passed. Trusted typed neural and embedding execution tests pass through existing service boundaries.

### Regression Tests

Existing backend/root tests, Python AI Engine tests, Angular tests/build, and embedding/neural regressions pass. PostgreSQL regression was attempted but blocked before test setup by missing/invalid database password configuration (`client password must be a string`); no database test result is claimed.

## Verification

| Check | Result |
|---|---|
| Node Typecheck | PASS — `npm run typecheck` |
| Node Lint | PASS — `npm run lint` (configured workspace check runs Angular development build; no separate Node lint script is configured) |
| Node Tests | PASS — API: 135 passed, 3 skipped; root smoke test: 1 passed |
| Python Tests | PASS — AI Engine suite: 23 passed |
| Neural Regression | PASS — executor and trusted typed routing tests |
| Embedding Regression | PASS — embedding service and trusted typed routing tests |
| Capability Routing Integration | PASS — 29 focused routing/orchestrator/API/neural/embedding tests |
| PostgreSQL Tests | BLOCKED — configured test connection lacks a string password; test target could not be verified/reached |
| Angular Tests | PASS — 1 passed |
| Angular Build | PASS — production build |
| Python Ruff | PASS — `ruff check app tests` and `ruff format --check app tests` |
| Live LLM Providers | NOT RUN — no external provider credentials or calls required |

The broader Python suite emitted dependency deprecation warnings; tests passed.

## Defects Found

- PostgreSQL integration could not connect because the test connection password was not configured as a string. This is an environment blocker, not a code failure; the database regression must be rerun with a valid `aios_test` connection.

## Defects Fixed

- A focused routing test caught that the public execution serializer did not include the new safe routing metadata. Corrected the serializer and re-ran the focused and complete backend test suites successfully.

## Known Limitations

1. The public orchestration API is chat-shaped and does not execute typed neural/embedding operations. It explicitly falls back to LLM conversational output without claiming specialized execution.
2. Internal typed neural/embedding execution is service-only and not exposed through a public endpoint.
3. Routing and metrics are process-local; no persistence, cache, or public metrics endpoint exists.
4. PostgreSQL regression remains unverified until the test environment supplies valid credentials for `aios_test`.
5. Live LLM provider behavior was not tested; all automated tests remain deterministic and do not require external credentials or GPU.

## Acceptance Criteria

| # | Criterion | Status |
|---:|---|---|
| 1 | Capability routing abstraction exists | PASS |
| 2 | Task taxonomy exists | PASS |
| 3 | Capability taxonomy exists | PASS |
| 4 | Deterministic task classifier exists | PASS |
| 5 | Classification is versioned | PASS |
| 6 | Routing policy exists | PASS |
| 7 | Routing is deterministic | PASS |
| 8 | Confidence is represented as routing confidence, not model probability | PASS |
| 9 | Task classification is separated from capability selection | PASS |
| 10 | Capability selection is separated from model selection | PASS |
| 11 | Model compatibility is validated | PASS |
| 12 | Python model registry remains authoritative | PASS |
| 13 | Ordinary conversational requests remain LLM | PASS |
| 14 | Embedding requests remain on the embedding capability path | PASS |
| 15 | Compatible neural tasks can select a neural capability | PASS |
| 16 | No compatible neural model produces policy-controlled fallback | PASS |
| 17 | Disabled models cannot execute | PASS |
| 18 | Unknown models cannot execute | PASS |
| 19 | Client cannot arbitrarily select capability | PASS |
| 20 | Client cannot arbitrarily select a model | PASS |
| 21 | Trusted internal task hints are controlled | PASS |
| 22 | Routing decisions have safe reasons | PASS |
| 23 | Routing version is included | PASS |
| 24 | Routing telemetry exists | PASS |
| 25 | Sensitive content is not logged | PASS |
| 26 | Routing errors are normalized | PASS |
| 27 | Existing LLM routing remains intact | PASS |
| 28 | Existing neural execution remains intact | PASS |
| 29 | Existing embedding path remains intact | PASS |
| 30 | No agents introduced | PASS |
| 31 | No tools introduced | PASS |
| 32 | No RAG introduced | PASS |
| 33 | No autonomous planning introduced | PASS |
| 34 | No arbitrary Python introduced | PASS |
| 35 | No shell/filesystem/browser execution introduced | PASS |
| 36 | No model training introduced | PASS |
| 37 | No model upload introduced | PASS |
| 38 | No TypeORM introduced | PASS |
| 39 | No Prisma introduced | PASS |
| 40 | Sequelize remains the only ORM | PASS |
| 41 | Existing unit/smoke tests pass | PASS |
| 42 | New routing tests pass | PASS |
| 43 | Required PostgreSQL integration passes | BLOCKED — database credentials unavailable |
| 44 | Typecheck passes | PASS |
| 45 | Configured lint check passes | PASS |
| 46 | Angular tests pass | PASS |
| 47 | Angular build passes | PASS |
| 48 | Documentation updated | PASS |

## Final Recommendation

REQUIRES REPAIR — no implementation repair is currently indicated, but rerun the required PostgreSQL regression against verified `aios_test` credentials before marking this prompt ready for PROMPT-024R.
