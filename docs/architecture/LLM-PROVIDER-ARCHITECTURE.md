# LLM Provider Architecture

```mermaid
flowchart TD
        A[Application] --> B[LLM Service]
        B --> C[Intelligent Routing Engine]
        C --> D[Candidate Generation]
        D --> E[Capability Filter]
        E --> F[Context / Output Filter]
        F --> G[Routing Policy]
        G --> H[Route Decision]
        H --> I[Provider Router]
        I --> J[OpenAI Provider]
        I --> K[Anthropic Provider]
        I --> L[Test Provider]
        J --> M[OpenAI API]
        K --> N[Anthropic API]
        I -->|Transient Failure| O[Controlled Fallback]
        O --> J
        O --> K
```

**Intelligent routing selects a provider/model. `LLMProviderRouter` executes that choice and owns bounded fallback.** A failed provider never invokes intelligent routing again. Application code uses normalized LLM contracts and does not import provider SDK types.

## Routing Inputs

The engine uses explicit operation, provider/model overrides, requested capabilities, normalized preferences, message count, character count, estimated tokens, output budget, and provider/model configuration. Operation may be supplied as `request.operation` or the string `request.metadata.operation`; no semantic prompt classification occurs. Unknown operation names have no operation rule and use preferences/default routing.

The input estimate is `ceil(total message characters / 4)`. This is a lightweight approximation, not tokenizer output. Context filtering checks estimated input plus requested output tokens against `contextWindow`. Output filtering rejects a requested `maxTokens` larger than the profile's `maxOutputTokens`.

## Candidate and Policy

Candidates must be enabled catalog entries, satisfy an explicit provider/model constraint, advertise every required capability both in the model profile and the actual provider, and fit context/output limits. Model capabilities may not claim support absent from the registered provider.

The bounded score is a policy score, not a prediction of model quality. Factors are preferred model (+30), preferred provider (+25), matching operation route (+15), default route (+5), and selected tier (+25 for best configured tier, +12 for the next tier). Scores are capped at 100. Equal scores retain model-catalog order. The catalog and rules are validated when the configured service is created.

The effective precedence is request validation, explicit provider/model constraints, capability/context/output filtering, explicit routing preferences, configured operation rule, then default route. An explicit provider is never replaced. An explicit model is never rewritten; when it is configured without a provider, its profile resolves the provider.

## Configuration

`LLM_DEFAULT_PROVIDER` and `LLM_DEFAULT_MODEL` remain the authoritative default route. Existing provider-specific model settings contribute profiles only when set. Optional `LLM_ROUTING_CONFIG` is JSON with catalog overrides and operation routes; it contains no credentials. Example:

```json
{
    "catalog": [
        {
            "provider": "test",
            "model": "test-model",
            "capabilities": {
                "chat": true,
                "streaming": false,
                "vision": false,
                "toolCalling": false,
                "structuredOutput": false,
                "embeddings": false
            },
            "costTier": "low",
            "latencyTier": "low",
            "qualityTier": "standard",
            "enabled": true
        }
    ],
    "operations": {
        "coding": { "provider": "test", "model": "test-model" }
    },
    "defaultPriority": "quality"
}
```

The configured default route is not overridden by this JSON. Invalid JSON, providers, models, duplicate profile IDs, capabilities, limits, tiers, operation targets, or default priorities fail during service startup.

## Errors and Observability

Routing failures (`LLM_PROVIDER_NOT_FOUND`, `LLM_MODEL_NOT_FOUND`, `LLM_UNSUPPORTED_CAPABILITY`, `LLM_CONTEXT_LIMIT_EXCEEDED`, `LLM_OUTPUT_LIMIT_EXCEEDED`) happen before provider execution. Selected-route logs contain request ID, operation, provider/model, rule ID, candidate count, and routing latency only. Response metadata adds the rule/reason and the same safe selection details. Prompts, responses, and credentials are not logged by routing.

## Provider and Fallback Boundaries

The registry discovers providers and their actual capabilities. The test provider remains deterministic and in-memory. OpenAI and Anthropic SDKs remain isolated in their provider adapters. The provider router may make at most one configured fallback attempt for eligible transient failures; it does not re-enter the routing engine.

Routing uses in-memory configuration only. It makes no network, database, Redis, Python, or LLM calls.
