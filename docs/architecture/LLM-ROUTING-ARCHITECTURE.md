# Intelligent LLM Routing Architecture

## Responsibility Boundary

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
    I -->|Eligible transient failure| M[Controlled Fallback]
    M --> J
    M --> K
```

The routing engine selects a provider/model. The provider router executes the selected request and owns the existing bounded fallback policy. A provider failure never invokes routing again. Routing itself makes no network, LLM, database, Redis, or Python calls.

## Context and Candidate Filtering

`LLMRoutingContext` contains request ID, operation, explicit provider/model, required capabilities, message count, input character count, approximate input tokens, output budget, temperature, top-p, and request metadata. Raw message content is not copied into the routing context or routing logs.

Approximate input tokens are `ceil(sum(message content characters) / 4)`. This is a deliberately lightweight estimate, not tokenizer output. Candidate profiles are filtered by enabled status, explicit provider/model constraint, capabilities advertised by both profile and registered provider, context window, and maximum output tokens. Context checks count estimated input plus requested output budget; explicit output requests above profile limits are rejected rather than clamped.

A profile cannot claim a capability the provider does not advertise. Current provider capability declarations remain conservative; only supported chat generation is routable today.

## Selection and Scoring

The effective rule precedence is:

1. Validate the request and routing preferences.
2. Constrain candidates to an explicit provider and/or resolve an explicit model. Neither override is silently replaced.
3. Filter by required capabilities and context/output limits.
4. Apply explicit routing preferences.
5. Apply an exact configured operation rule.
6. Use the authoritative configured default route.

Operation names may be supplied as `request.operation` or string `request.metadata.operation`. Unknown operations have no operation-specific rule and proceed through preferences/default routing. No prompt semantics are classified.

Candidates receive a deterministic policy score: preferred model +30, preferred provider +25, matching operation route +15, default route +5, best configured qualitative tier +25, next tier +12. The total is bounded to 100. Scores are policy weights, not model-quality estimates or commercial pricing. Equal scores are resolved by catalog order. The catalog is in-memory and configuration ordered.

## Configuration

`LLM_DEFAULT_PROVIDER` and `LLM_DEFAULT_MODEL` are the single authoritative automatic default. Existing OpenAI/Anthropic default-model configuration contributes model profiles when populated. `LLM_ROUTING_CONFIG` optionally accepts a JSON object with `catalog`, `operations`, and `defaultPriority`; it overlays generated profiles and cannot override the default route. Example:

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
      "contextWindow": 8192,
      "maxOutputTokens": 1024,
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

Configuration is validated when the configured LLM service is constructed. Unknown providers/models, duplicate model IDs, invalid or overstated capabilities, malformed limits/tiers, invalid operation rules, and invalid or disabled defaults fail before serving requests. Routing configuration must never contain credentials; provider credentials remain in provider configuration only.

## Errors and Observability

No compatible capability produces `LLM_UNSUPPORTED_CAPABILITY`; unresolved provider/model produces the normalized provider/model-not-found error; context and output violations produce `LLM_CONTEXT_LIMIT_EXCEEDED` and `LLM_OUTPUT_LIMIT_EXCEEDED`. These failures happen before `ProviderRouter` is called.

Structured route logs contain request ID, operation, selected provider/model, rule ID, candidate count, and routing latency. Successful response metadata contains `routingRuleId`, `routingReason`, `selectedProvider`, `selectedModel`, `candidateCount`, and `routingLatencyMs`. Neither includes prompts, responses, credentials, nor provider SDK objects.

## Determinism and Performance

For the same normalized request and configuration, candidate scores, selected provider/model, rule ID, and reason are identical. Elapsed latency is measured and naturally varies. Candidate generation and scoring are local in-memory operations; no external dependency is introduced. The deterministic `test` provider remains available for routing and integration tests without external credentials.
