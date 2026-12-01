# LLM Fallback Architecture

```mermaid
flowchart TD
    A[Application] --> B[LLM Service]
    B --> C[Provider Router]
    C --> D[LLM Registry]
    D --> E[OpenAI Provider]
    D --> F[Anthropic Provider]
    D --> G[Test Provider]
    E --> H[OpenAI API]
    F --> I[Anthropic API]
    C -->|Eligible transient failure| F
```

## Policy

Fallback is disabled by default. When enabled, configuration selects one primary and one fallback provider. One logical request can make at most two provider attempts: primary plus one fallback. A fallback provider must have a different ID.

Fallback is allowed for:

- `LLM_PROVIDER_UNAVAILABLE`
- `LLM_TIMEOUT`
- `LLM_RATE_LIMITED`

Fallback is not allowed for authentication, invalid request, unsupported capability, invalid response, or provider configuration errors. These indicate a caller or deployment problem that fallback should not hide.

## Safety

The router owns fallback; providers do not call one another. The router never imports OpenAI or Anthropic SDKs. It records safe `primaryProvider`, `finalProvider`, `fallbackUsed`, and `attemptCount` metadata without raw errors, prompts, responses, or credentials.

Fallback can increase provider cost because one logical request may result in two provider requests. Intelligent routing, scoring, multi-provider loops, and streaming remain future work.
