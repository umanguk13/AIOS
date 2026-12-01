# Anthropic Provider

The Node API contains an isolated Anthropic provider behind the normalized `LLMProvider` contract.

```text
LLMService
   ↓
ProviderRouter
   ↓
AnthropicProvider
   ↓
Official Anthropic Node SDK
   ↓
Messages API
```

Provider ID: `anthropic`.

## Configuration

- `ANTHROPIC_API_KEY`: environment-only credential, empty by default.
- `ANTHROPIC_DEFAULT_MODEL`: model fallback, never invented by code.
- `ANTHROPIC_DEFAULT_MAX_TOKENS`: required Messages API output cap.
- `ANTHROPIC_REQUEST_TIMEOUT`: SDK timeout.
- `ANTHROPIC_MAX_RETRIES`: bounded SDK retry count.

## Mapping

Normalized system messages map to the Messages API `system` field. User and assistant messages map to Anthropic message entries in order. `maxTokens`, `temperature`, `topP`, and `stopSequences` map to the supported Messages API fields.

Anthropic text blocks are concatenated into normalized content. Usage maps to input/output/total tokens. Stop reasons map to normalized `stop`, `length`, `tool_call`, or `unknown` values.

## Errors and security

Typed Anthropic SDK errors map to normalized authentication, rate-limit, timeout, invalid-request, unavailable, provider, and invalid-response errors. SDK objects, headers, prompts, responses, and keys never leave the provider or enter logs.

No live Anthropic request is required for normal tests. The mocked provider suite is deterministic and does not require credentials.
