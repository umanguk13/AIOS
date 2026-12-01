# Neural Model Execution Boundary

## Purpose and capability separation

Language-model generation, specialized prediction, and embedding generation are separate capabilities:

- **LLM** remains provider-neutral generation/reasoning through the existing LLM routing and provider abstraction.
- **NEURAL_MODEL** executes a registered task-specific predictor through the internal Python AI Engine.
- **EMBEDDING** remains the PROMPT-019R provider-neutral vector-generation path.
- Vision, speech, retrieval, and agent capabilities may be added later without turning this contract into a generic tool or code runner.

**PROMPT-022R establishes model execution boundaries; it does not implement autonomous model selection or agent behavior.**

Normal `POST /api/v1/ai/orchestrate` requests still resolve to LLM. There is no public arbitrary model-ID field or public inference route. Trusted server-side code may explicitly call the internal orchestrator neural execution method with a logical model ID.

## Node.js contract

`NeuralModelExecutor` is the provider/framework-neutral Node contract. `RegisteredNeuralModelExecutor` composes the existing `AIEngineClient`, looks up the Python-owned descriptor, checks that it is enabled and supports the requested operation, enforces its input/output byte limits, and forwards request/execution IDs, timeout, and cancellation signal. It returns only JSON-compatible result data and safe execution metadata.

The request carries `modelId`, `operation`, JSON object `input`, `requestId`, `executionId`, and optional timeout/signal. Model IDs are logical identifiers, never a Python import, package, path, URL, Hugging Face name, shell command, or serialized artifact. Model-level retries are disabled; the client does not retry inference.

The result carries model ID/version, result, and metadata containing request/execution IDs, model/task type, framework, determinism, queue wait, model latency, total AI Engine latency, and status. Inputs and outputs are not logged.

## Python contract and registry

The Python `BaseModel` contract keeps framework details behind `validate_input`, `predict`, and `validate_output`; API values remain normalized JSON. The existing `ModelRegistry` is reused as the authoritative runtime mapping from stable IDs to trusted implementations. Registration occurs in application code only. The registry rejects malformed/duplicate IDs and invalid versions; there is no register endpoint, dynamic import, package loader, file loader, model upload, or arbitrary execution.

`ModelDescriptor` metadata contains logical ID, explicit version, display name, model/task types, framework, input/output schemas, supported capabilities, deterministic flag, lifecycle status, per-model byte limits, and timeout. Descriptors omit deployment paths and internal object references. Lifecycle status supports `REGISTERED`, `ENABLED`, and `DISABLED`; only enabled models execute. Registered neural definitions cannot be removed at runtime. A version change must be a new explicit model ID/version registration.

The Python catalog is authoritative; Node does not maintain a separate implementation catalog. Internal model endpoints:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/internal/v1/models` | List safe descriptors |
| `GET` | `/internal/v1/models/{modelId}` | Resolve one registered descriptor |
| `POST` | `/internal/v1/models/infer` | Execute one registered model |

Every `/internal/v1/models` request requires the existing PROMPT-011R service Bearer token even when the legacy inference auth toggle is disabled. `X-Request-ID` and `X-Execution-ID` are validated and must match the request body for inference. No client-supplied service credential is accepted through the public API.

## Input/output, limits, and errors

The internal inference request contains exactly a logical model ID, operation, JSON input, request ID, and execution ID; extra fields are rejected. Operation is currently `predict`. Input JSON is finite, schema-validated by the trusted model, and bounded by both global `MODEL_MAX_INPUT_BYTES` and model-specific `maxInputBytes`; the lower effective limit wins. Outputs must match the model validator, serialize as finite JSON, and fit both global `MODEL_MAX_OUTPUT_BYTES` and descriptor `maxOutputBytes`.

Global settings:

| Setting | Default |
|---|---:|
| `MODEL_MAX_INPUT_BYTES` | 65536 |
| `MODEL_MAX_OUTPUT_BYTES` | 65536 |
| `MODEL_DEFAULT_TIMEOUT_MS` | 5000 |

The effective deadline is the minimum of the global setting, model timeout, and Node/orchestrator remaining deadline. Errors use sanitized normalized codes: `MODEL_NOT_FOUND`, `MODEL_DISABLED`, `MODEL_INPUT_INVALID`, `MODEL_INPUT_TOO_LARGE`, `MODEL_OUTPUT_INVALID`, `MODEL_EXECUTION_ERROR`, `MODEL_TIMEOUT`, and `MODEL_CANCELLED`. Python exception text, stack traces, model objects, paths, environment values, and secrets are not returned.

Inference transport retries are disabled to avoid duplicate deterministic or stateful model execution. Existing connection behavior is reused for unrelated AI Engine calls.

## Timeout, cancellation, and observability

Node propagates the caller AbortSignal and remaining deadline through the existing AI Engine client. Python bounds registry loading and prediction. The reference models run in a worker thread; a timeout can stop awaiting the result but Python cannot forcibly terminate an already-running thread. Likewise, client disconnect does not guarantee interruption of arbitrary future native model code. A timeout is reported as a timeout, not falsely claimed as completed cancellation.

Structured events include `model.execution.received`, `validated`, `started`, `completed`, `failed`, `timeout`, or `cancelled`, with safe IDs, model/version/task, latency, status, and error code only. Queue wait (registry load/lock wait), model execution latency, and total AI Engine latency are returned where measured. No model input/output or credential is logged. No Redis cache, database table, or global prediction cache was added.

## Reference model

`test.classifier.v1` is a deterministic CPU/Python reference model. Input schema is an object with exactly `features`: a non-empty array of 1–128 finite numbers. Output schema is exactly `label` (`class_0` or `class_1`) and `score` (the maximum input feature). The label is `class_1` when score is at least `0.5`, otherwise `class_0`. For `[0.2, 0.8]`, it returns `{"label":"class_1","score":0.8}`. This is a contract fixture, not a production classifier.

The legacy `/api/v1/inference` deterministic test operation remains unchanged and is not used as the neural model contract.

## Security and exclusions

Only code-registered models can be resolved. Public input cannot choose an arbitrary path, module, package, URL, Hugging Face ID, shell command, Python program, filesystem location, binary, pickle, or model artifact. The Python engine's model routes are internal and authenticated; the public Angular workspace remains orchestrator-driven.

No training, datasets, experiment tracking, model artifacts/deployment, retraining, upload, dynamic package installation, batch scheduler, semantic search, or autonomous agent/tool behavior is included. No DB schema, Sequelize model, migration, Redis state, or ORM change is included.

## Future extension

Future implementations may add vetted PyTorch, TensorFlow, ONNX, image, forecasting, ranking, clustering, or GPU/CUDA models behind the same trusted model interface. Those frameworks must convert to/from normalized JSON at the boundary. GPU support is optional and not required by the CPU reference model. Future agent integration would need a separate explicit policy/capability boundary; this work does not select models autonomously.
