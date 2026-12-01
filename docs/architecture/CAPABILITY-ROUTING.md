# AI Capability Routing

## Scope and boundary

Capability routing classifies the task represented by a request, applies a deterministic policy, then selects only an allowed capability and (for neural tasks) a compatible model from the authenticated Python AI Engine catalog.

**PROMPT-023R uses deterministic routing and does not implement autonomous capability selection.** No LLM chooses capabilities, providers, models, tools, or follow-on actions. No agent, retrieval, vision, or speech executor is introduced.

The Node API owns request classification and policy because those decisions depend on trusted request context. The Python AI Engine remains authoritative for neural model registration, enabled status, versions, and inference. Routing does not duplicate its registry.

## Capability taxonomy

Currently supported capabilities are `LLM`, `NEURAL_MODEL`, and `EMBEDDING`. The LLM capability continues to use the existing provider-neutral conversation path. Neural inference continues through the PROMPT-022R executor. Embedding generation continues through the PROMPT-019R embedding service.

`RETRIEVAL`, `VISION`, `SPEECH`, and `AGENT` are future capabilities only. There are no such executors or routes in this implementation. PROMPT-024R names `RETRIEVAL` separately as a future capability marker; it is intentionally excluded from the executable `AICapability` union and resolver until a later prompt implements retrieval.

## Task taxonomy

The bounded task taxonomy is `CONVERSATION`, `TEXT_GENERATION`, `TEXT_ANALYSIS`, `CLASSIFICATION`, `REGRESSION`, `ANOMALY_DETECTION`, `IMAGE_CLASSIFICATION`, `CLUSTERING`, `FORECASTING`, `EMBEDDING_GENERATION`, and `UNKNOWN`. The taxonomy is an explicit TypeScript union and can be extended deliberately with policy and test updates.

Task classification, capability selection, and model selection are distinct:

1. The classifier returns a task type and rule confidence.
2. The policy chooses an allowed/default capability and fallback rule.
3. Only a neural capability policy consults the Python model catalog and selects a compatible enabled descriptor.

## Deterministic classifier and rules

`TaskClassifier` is the classifier abstraction. `DeterministicTaskClassifier` is the only implementation. It uses bounded phrase/operation rules and no LLM, machine learning, external service, or database. Educational/explanatory intent is checked before specialized-operation terms: “Explain anomaly detection” classifies as `TEXT_ANALYSIS`, while “Detect anomalies in this sensor dataset” classifies as `ANOMALY_DETECTION`.

Other explicit rules recognize forecasting, image classification, clustering, regression, generic classification, text analysis/summarization, text generation, and embedding generation. Specialized terms without a clear operation become `UNKNOWN`; unmatched requests also become `UNKNOWN` and use the safe LLM policy.

Rules have routing version `deterministic-rule-v1`. Rule changes that alter classifications must update the version and deterministic tests.

## Confidence

Confidence is routing-rule confidence, **not model probability**. Exact operations generally receive `0.95`, strong operation rules `0.85`, trusted internal task hints `1.0`, and unmatched/ambiguous intent `0.0`. A policy threshold of `0.70` applies before a specialized neural selection. No-match/ambiguous tasks route to the safe LLM policy rather than guessing a neural model.

## Capability routing policy

Policies are code-defined with policy version `capability-policy-v1`, task-specific allowed capabilities, default capability, confidence threshold, allowed neural model types, and optional fallback. Default mappings:

| Task | Default capability | Compatible neural model types | Fallback |
|---|---|---|---|
| `CONVERSATION`, `TEXT_GENERATION`, `TEXT_ANALYSIS`, `UNKNOWN` | `LLM` | — | None required |
| `CLASSIFICATION` | `NEURAL_MODEL` when compatible | `CLASSIFIER`, `CNN` | `LLM` |
| `REGRESSION` | `NEURAL_MODEL` when compatible | `REGRESSOR` | `LLM` |
| `ANOMALY_DETECTION` | `NEURAL_MODEL` when compatible | `ANOMALY_DETECTOR`, `AUTOENCODER` | `LLM` |
| `IMAGE_CLASSIFICATION` | `NEURAL_MODEL` when compatible | `CLASSIFIER`, `CNN` | `LLM` |
| `CLUSTERING` | `NEURAL_MODEL` when compatible | `CLUSTERER` | `LLM` |
| `FORECASTING` | `NEURAL_MODEL` when compatible | `FORECASTER`, `REGRESSOR` | `LLM` |
| `EMBEDDING_GENERATION` | `EMBEDDING` | — | `LLM` |

A fallback means the LLM can respond conversationally; it does **not** mean the LLM performed neural inference or generated an embedding. When that fallback occurs in the chat endpoint, the existing LLM path receives an explicit instruction not to claim the specialized work was performed, and the result marks the fallback.

## Model compatibility and selection

For a neural task, Node requests the normalized descriptors from the authenticated existing AI Engine client. It accepts a model only when its descriptor `taskType` matches the classified task, its `modelType` is in that task's policy allowlist, and its status is `ENABLED`. Disabled or merely registered models are not eligible. If multiple compatible models are enabled, selection is stable: ascending logical model ID, then version. Unknown, incompatible, and disabled models are never executed.

There is no Node-side model registration, arbitrary model ID input, model marketplace, learned ranking, semantic matching, dynamic discovery, or LLM-generated model selection. A trusted internal caller may provide an allowlisted task hint through the service-only `routeTrustedTask` method; this hint does not cross the public HTTP contract. Existing internal neural execution still validates model IDs and status at the PROMPT-022R executor boundary.

## Chat orchestration integration and fallback

`POST /api/v1/ai/orchestrate` remains a text-conversation contract: its body accepts only `conversationId` and `content`. Clients cannot set a capability, task hint, model ID/version, provider, fallback, or execution strategy.

The orchestrator classifies locally. Only a task whose policy can select a neural model causes a catalog lookup; ordinary conversation, generation, analysis, unknown, and embedding-classified chat requests do not call the neural model catalog. Since the public endpoint persists a conversational assistant message and cannot accept a typed neural payload or return an embedding vector, even a compatible neural model is not executed there. The chat adapter records an explicit LLM fallback and tells the LLM not to claim inference or embedding execution. Trusted server-side callers can use `executeRoutedNeuralModel` with a typed task/input or `executeRoutedEmbedding` with text; these methods select the neural model through the Python catalog or use the existing embedding service, respectively. They do not accept a caller-supplied model ID/provider.

## Routing trace and API metadata

The internal routing decision contains task, rule confidence, selected capability, compatible model ID/version when present, policy/routing versions, safe reason code/text, and fallback metadata. The public orchestration response exposes only safe routing metadata: task type, selected/actual capability, routing version, fallback flag, and safe reason. It does not expose rule confidence, raw rule matches, model ID/version, policy internals, prompts, memory, or provider credentials.

Routing reasons are fixed, prompt-independent strings. No raw message, memory, system prompt, model input/output, or secret is added to routing logs.

## Telemetry and metrics

`capability.routing.completed` is emitted with request/execution IDs, routing version, task type, routing confidence, actual capability, compatible model ID when applicable, fallback state, reason code, and latency. Catalog-unavailable logs contain only IDs and normalized error codes. User text is never logged.

The router exposes process-local internal counters for total decisions, LLM/neural/embedding decisions, unknown tasks, fallbacks, low-confidence decisions, accumulated routing latency, missing compatible models, and disabled compatible models. These counters are not a public metrics endpoint, are not persisted, and are not a monitoring platform.

## Future classifier boundary

Future `MLTaskClassifier`, `LLMTaskClassifier`, or `HybridTaskClassifier` implementations may satisfy `TaskClassifier`, but are not implemented. Any future classifier must remain separate from policy and capability/model selection; model-produced suggestions cannot bypass policy or authorization.

Future agent routing requires a separate explicit capability, permission, and tool-registry design. This router does not plan multiple actions and cannot call shell, filesystem, browser, arbitrary Python, tools, retrieval, or agents.
