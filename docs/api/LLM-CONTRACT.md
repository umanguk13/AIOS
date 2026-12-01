# Normalized LLM Contract

## Request

```ts
interface LLMRequest {
  requestId: string;
  userId?: string | null;
  projectId?: string | null;
  conversationId?: string | null;
  provider?: string;
  model?: string;
  operation?: string;
  requiredCapabilities?: Array<'chat' | 'streaming' | 'vision' | 'toolCalling' | 'structuredOutput' | 'embeddings'>;
  routing?: {
    priority?: 'quality' | 'latency' | 'cost';
    preferredProvider?: string;
    preferredModel?: string;
  };
  messages: Array<{ role: string; content: string }>;
  parameters?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
    stopSequences?: string[];
  };
  metadata?: Record<string, unknown>;
}
```

## Response

```ts
interface LLMResponse {
  requestId: string;
  provider: string;
  model: string;
  content: string;
  finishReason: 'stop' | 'length' | 'content_filter' | 'tool_call' | 'unknown';
  usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
  latencyMs: number;
  metadata?: Record<string, unknown>;
}
```

## Capability model

Providers declare `chat`, `streaming`, `vision`, `toolCalling`, `structuredOutput`, and `embeddings`. The service rejects unsupported chat generation before calling a provider.

## Intelligent routing

`provider` and `model` are explicit overrides. Explicit provider selection is not silently replaced; an explicit model is preserved and must exist in the configured model catalog. `operation` is a deterministic application-supplied routing key. It may alternatively be set as a string in `metadata.operation`. Unknown operations use the configured preference/default policy.

Routing preferences use qualitative configured tiers and do not imply measured provider quality or live pricing. Input token estimation uses `ceil(total message characters / 4)` and is approximate. Configured context and output limits are enforced before a provider is called. A routing failure returns a normalized LLM error and makes no provider request.

Successful response metadata may include `routingRuleId`, `routingReason`, `selectedProvider`, `selectedModel`, `candidateCount`, and `routingLatencyMs`. These fields contain no prompt, response, or credential data. Provider execution and fallback remain backend-only; clients continue to call the Node API with this provider-neutral request contract.

## Current test provider

Provider ID `test`, model `test-model`. A request containing `Hello` returns `Test provider response: Hello` with deterministic usage and `stop` finish reason. Failure modes are simulated in memory for tests only.

## Provider extension

The OpenAI and Anthropic adapters are implemented behind `LLMProvider`; application services do not change when another provider is added. Provider-specific SDK request/response objects must stay inside each provider module. Fallback is an explicit router policy, not provider behavior.
