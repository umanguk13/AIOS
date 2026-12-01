# Prompt Management Architecture

## Boundaries

```mermaid
flowchart TD
    A[Application] --> B[Prompt Manager]
    B --> C[Prompt Loader]
    C --> D[Schema Validation]
    D --> E[Prompt Registry]
    E --> F[Prompt Definition]
    F --> G[Prompt Version]
    G --> H[Variable Validation]
    H --> I[Deterministic Renderer]
    I --> J[Rendered Prompt]
    J --> K[LLM Request]
    K --> L[Intelligent LLM Router]
    L --> M[Provider Router]
    M --> N[OpenAI]
    M --> O[Anthropic]
    M --> P[Test Provider]
```

`PromptManager` owns prompt lifecycle, version lookup, variable validation, and rendering. `LLMRoutingEngine` selects a provider/model. `LLMProviderRouter` executes that route and owns eligible bounded fallback. Provider adapters never load prompt definitions.

## Assets and Startup

Prompt assets are JSON because Node provides a built-in parser and the repository has no YAML parser. The configured `PROMPT_ROOT_DIR` contains nested category directories; only `.json` definitions are discovered. Relative paths resolve from the API process working directory. The prompt loader rejects a missing/non-directory root, symbolic links, unreadable or malformed files, oversized definitions, invalid schemas, and duplicate IDs. It validates every discovered definition before returning a registry, so the app cannot start with a partially loaded catalog. `createApp()` constructs and exposes the configured service internally through `app.locals.llmService`; no prompt-management endpoint is added.

## Definitions and Versions

Prompt IDs use stable dotted lowercase identifiers such as `assistant.default`; versions use `MAJOR.MINOR.PATCH`. A definition may contain active, draft, deprecated, and archived versions, but at most one is active and `activeVersion` must match it. Draft versions are added separately and are the only versions eligible for activation. Activation retires the previous active version as deprecated. Deprecated versions remain retrievable/renderable explicitly but cannot be reactivated. Archived versions are retrievable for inspection but cannot be rendered or activated. Registry methods return cloned values; existing version content cannot be mutated in place.

The version-contract convention is: MAJOR for breaking variable contracts or behavior, MINOR for compatible additions, PATCH for wording corrections. The system validates semver syntax but does not infer compatibility.

## Variables and Rendering

Templates accept only `{{variableName}}`, where names follow a strict identifier pattern. Supported runtime types are string, finite number, boolean, and JSON-safe values. Required variables must be present; optional variables use their declared default or render as empty text. Extra runtime variables fail. A backslash immediately before a placeholder escapes it, rendering the braces literally. Variable values are appended as data and are never parsed again, so values containing `{{...}}` remain literal. No expressions or executable template language exist.

Templates are trusted application assets; runtime values are untrusted data. The system does not attempt to detect or solve prompt injection. Prompt messages are normalized system/user/assistant messages.

## Integrity and Limits

Each version receives a SHA-256 checksum over canonical JSON containing version ID, messages, variables, and version metadata. Object keys sort deterministically; array order is preserved. Status, timestamps, checksum, and runtime values are excluded. A supplied checksum must match. Limits are configured with `PROMPT_MAX_DEFINITION_BYTES`, `PROMPT_MAX_MESSAGE_BYTES`, `PROMPT_MAX_VARIABLES`, and `PROMPT_MAX_RENDERED_BYTES`; each must be a positive safe integer.

## LLM Integration and Observability

`LLMService.generateFromPrompt()` selects a version, validates and renders variables, constructs a normalized `LLMRequest`, and then calls the regular LLM service path. It preserves `promptId`, `promptVersion`, and `promptChecksum` in request and response metadata. Callers may explicitly provide an operation; prompt category is not automatically converted into routing intent.

Safe logs may include prompt ID/version/checksum and routing decision identifiers. Runtime variable values and rendered prompt bodies are not logged. Prompt loading has no database, Redis, network, provider SDK, shell, or code-execution dependency. Prompt state remains in-memory and definitions remain filesystem assets.
