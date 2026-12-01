# Task Understanding Contract

## Scope and integration boundary

Task Understanding is an advisory preprocessing step on the authenticated `POST /api/v1/ai/orchestrate` path. It runs after the conversation has been loaded through the existing ownership-checking `ConversationService`, and returns a `taskUnderstanding` object alongside the existing conversation response and orchestration execution.

The implementation reuses the configured provider-neutral `LLMService` when available and uses deterministic local rules as a fallback. It does not replace `CapabilityRouter`, choose a model, grant permission, or execute a task. PROMPT-031 consumes clarification requirements in the existing conversation service; see [Clarification Lifecycle](./CLARIFICATION-LIFECYCLE.md). Capability routing continues to classify and route using its existing trusted policy. `suggestedCapability` is descriptive only; it is not an execution instruction.

No new API route, database table, ORM, migration, conversation memory search, document retrieval, RAG, or PROMPT-027R dependency is introduced.

## Versioned schema

The public TypeScript contract is exported from `@aios/shared-types`. Current `schemaVersion` is `"1.0"`.

| Field | Meaning |
|---|---|
| `schemaVersion` | Version of the normalized contract. |
| `requestId` | Existing trusted request correlation identifier. |
| `intent` | One of the categories below. |
| `entities` | Bounded named values with `EXPLICIT`/`INFERRED` provenance and source evidence. |
| `constraints` | Output format, deadline, scope, target resource, user restriction, confirmation, or missing information. |
| `contextReferences` | Conversation/task/file/document/other references with a resolution state. |
| `requestedOutcome` | Outcome text with provenance and evidence, or an explicit unknown value. |
| `suggestedCapability` | Advisory `LLM`, `NEURAL_MODEL`, `EMBEDDING`, or `UNKNOWN` value; never authorizes execution. |
| `clarificationRequired` | Whether missing or ambiguous information should be clarified before proceeding. |
| `clarificationQuestions` | Bounded user-facing questions. |
| `riskClassification` | Advisory `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`, or `UNKNOWN` classification. |
| `confidence` | Always `null` until a calibrated confidence measure exists. Model-supplied scores are discarded. |
| `understandingMethod` | `DETERMINISTIC`, `MODEL_ASSISTED`, or `DETERMINISTIC_FALLBACK`. |
| `warnings` | Fixed warning codes, including confidence unavailability and provider fallback reasons. |

Entities and constraints distinguish direct user statements from grounded inference. Model-provided evidence must occur in the request text, and every entity value (including inferred entities) must itself occur there; the model cannot fill in an entity value the user omitted. Explicit outcome values must also be grounded in the request text. Model-generated references can remain resolved only when their identifier matches the authorized context supplied by the orchestration path. Unsupported or unavailable references are returned unresolved and trigger clarification rather than being guessed.

## Intent taxonomy

- `CONVERSATION`: General conversation and question answering.
- `KNOWLEDGE`: Document, report, manual, or knowledge-oriented requests. This classification does **not** imply retrieval is implemented.
- `RESEARCH`: Information gathering and research requests.
- `CODING`: Software development, code review, debugging, and implementation requests.
- `FILE_APPLICATION_OPERATIONS`: File or application operations.
- `DATA_ANALYSIS`: Analysis, prediction, forecasting, and related data tasks.
- `WORKFLOW`: Explicit multi-step or workflow-oriented requests.
- `OTHER_UNKNOWN`: Unclear, underspecified, or unsupported intent.

The deterministic fallback is intentionally lightweight and rule-based. The optional LLM provider can provide broader classification, but it cannot select the actual capability or alter authorization.

## Extraction, ambiguity, and confidence

Deterministic extraction covers common output format, deadline, scope, user restriction, file/resource, and sensitive-action signals. The LLM result is schema-checked and normalized before use. Missing required model fields, unsupported enums, malformed JSON, oversized output, and evidence not grounded in the request reject that model result and return a deterministic result with a warning.

Ambiguous requests and unresolved references set `clarificationRequired` and supply bounded clarification questions. Sensitive actions can add an inferred confirmation constraint and raise the risk classification. Neither classification nor confirmation text performs the action.

Confidence is always unavailable (`null`). No model-generated score is interpreted as a calibrated probability; no calibration data exists.

## Provider behavior and errors

The LLM adapter calls the existing `LLMService` with a fixed system instruction, a JSON-encoded request, temperature zero, a 1024-token output cap, the orchestration abort signal, and the remaining orchestration deadline. It makes no independent retry loop. Existing LLM provider retry/fallback settings continue to apply. Tests use deterministic injected providers and do not make live external requests.

Provider errors, internal provider timeouts, and invalid structured output return the deterministic result with a distinct fixed warning code. Since PROMPT-031 they also require clarification, supplying a safe restatement question if deterministic questions are absent; chat generation does not proceed on an assumed interpretation. Required clarification with an empty question list is invalid provider output. A caller cancellation or orchestration deadline still propagates through the existing cancellation/timeout handling. Logs contain request/execution identifiers, the warning code, method, intent, and counts only; raw user content and provider output are not logged.

Input length is bounded by the existing conversation message limit. Structured output is limited to 16,384 characters and normalized collection/string sizes are capped. Processing receives the remaining orchestrator timeout rather than creating an unbounded second deadline.

## Security and authorization

- Authentication and conversation ownership remain in the existing middleware and `ConversationService`.
- The current conversation reference is supplied only after ownership-checked loading; no other task, file, or conversation context is searched.
- User input, documents, and model output are untrusted. The LLM prompt explicitly treats the request as data; every structured field is validated before return.
- The result is advisory. It cannot grant permissions, select the neural model, bypass authorization, or cause file deletion, external communication, purchases, credential changes, or any other tool execution.
- Sensitive-action signals require clarification/confirmation in the returned contract, but actual authorization and confirmation enforcement remain the responsibility of any future execution boundary.
- Continuation can additionally supply bounded, ownership-checked linked clarification requests/questions as untrusted reference data. No other conversation is searched. Existing provider privacy and routing configuration continues to apply.

## Capability routing

The result is returned to the API caller for downstream orchestration use. It is not passed as a model-generated task hint to `CapabilityRouter`. This deliberate boundary prevents uncalibrated model output from affecting capability execution. The existing capability router remains unchanged, including its LLM fallback for chat-shaped requests. Knowledge-related intent never implies semantic retrieval, and PROMPT-027R remains unresolved.

## Test strategy

Focused Node tests cover all intent categories, unknown/ambiguous requests, explicit extraction and provenance, clarification, malformed/unsupported model results, timeout/provider errors, unavailable confidence, injection-like content, sensitive operations, authorized context resolution, and the orchestration boundary that prevents a model suggestion from executing a neural operation. Provider tests use injected deterministic fixtures; no live provider call, pgvector setup, or privileged database is required.

The repeatable synthetic benchmark and its scoring limitations are documented in [Task Understanding Evaluation](./INTENT-UNDERSTANDING-EVALUATION.md).

The provider-backed adapter is opt-in and disabled by default. Configuration,
timeouts, fallbacks, and trust boundaries are documented in
[LLM Task Understanding Provider](./LLM-TASK-UNDERSTANDING-PROVIDER.md).

Controlled deterministic, mock-provider, and opt-in live-provider quality
evaluation is documented in
[Task Understanding Live Evaluation](./TASK-UNDERSTANDING-LIVE-EVALUATION.md).

## Neural intent-classification extension

A dedicated neural intent-classification model can later implement `TaskUnderstandingProvider`, with its own validated descriptor/version and accuracy calibration. Until separately evaluated and explicitly integrated, such a model must remain advisory and cannot replace authorization or change capability execution policy. Confidence semantics may change only after calibration is measured and versioned.

## Known limitations

- Deterministic extraction is intentionally conservative and does not resolve arbitrary pronouns, historical tasks, or files.
- No cross-conversation memory search, file lookup, semantic retrieval, or RAG is performed.
- The current provider-neutral LLM call may add latency and provider cost; it is bounded by the existing orchestration deadline and output limits.
- Confidence remains unavailable, and risk classifications are not security decisions.
- PROMPT-027R's pgvector and database least-privilege blockers remain parked and unresolved.
