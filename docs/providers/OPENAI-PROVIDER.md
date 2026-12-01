# OpenAI Provider

The Node API contains the first real LLM provider behind the provider-neutral `LLMProvider` contract.

```text
LLMService
   ↓
LLMProviderRegistry
   ↓
OpenAIProvider
   ↓
Official OpenAI Node SDK
   ↓
Responses API
```

Provider ID: `openai`.

## Configuration

- `OPENAI_API_KEY`: required only when OpenAI generation is selected; empty by default.
- `OPENAI_DEFAULT_MODEL`: request model fallback; no model is invented when empty.
- `OPENAI_REQUEST_TIMEOUT`: SDK request timeout in milliseconds.
- `OPENAI_MAX_RETRIES`: bounded SDK retry count; default `0`.

Credentials are loaded through the centralized Node configuration and never appear in Angular, logs, errors, tests, or reports.

## Mapping

Normalized system messages map to Responses API `instructions`. Other normalized messages map to Responses API `input` items while preserving role/order/content. `maxTokens` maps to `max_output_tokens`; `topP` maps to `top_p`; `temperature` maps directly. `stopSequences` is rejected explicitly until a supported Responses API mapping is established.

The adapter returns only normalized content, model, usage, finish reason, latency, request ID, and safe metadata. The raw SDK response never leaves the provider module.

## Errors and retries

OpenAI authentication, rate limits, timeouts, invalid requests, connection failures, server failures, and empty responses map to normalized `LLMError` codes. SDK retry behavior is configured by `OPENAI_MAX_RETRIES`; the provider does not add an application retry loop.

## Testing

Mocked SDK tests are the default and never need network access or an API key. Live OpenAI verification is opt-in and was not run in this implementation because no credential was available. OpenAI generation can incur provider charges, so live checks should remain minimal and explicit.

Streaming, embeddings, tool calling, structured output, provider fallback, and routing remain future work.
