export type LLMMessageRole = 'system' | 'user' | 'assistant' | (string & {});

export type LLMFinishReason = 'stop' | 'length' | 'content_filter' | 'tool_call' | 'unknown';

export interface LLMMessage {
  role: LLMMessageRole;
  content: string;
}

export interface LLMGenerationParameters {
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  stopSequences?: string[];
}

export type LLMRoutingCapability = keyof LLMProviderCapabilities;

export interface LLMRoutingPreferences {
  priority?: 'quality' | 'latency' | 'cost';
  preferredProvider?: string;
  preferredModel?: string;
}

export interface LLMRequestContext {
  requestId: string;
  userId?: string | null;
  projectId?: string | null;
  conversationId?: string | null;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface LLMRequest extends LLMRequestContext {
  provider?: string;
  model?: string;
  operation?: string;
  requiredCapabilities?: LLMRoutingCapability[];
  routing?: LLMRoutingPreferences;
  messages: LLMMessage[];
  parameters?: LLMGenerationParameters;
  metadata?: Record<string, unknown>;
  fallbackModels?: Record<string, string>;
  onStage?: (stage: 'RESOLVING_MODEL' | 'EXECUTING_LLM' | 'FALLBACK_EXECUTION') => void;
}

export interface LLMUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  cachedTokens?: number;
  reasoningTokens?: number;
}

export interface LLMProviderCapabilities {
  chat: boolean;
  streaming: boolean;
  vision: boolean;
  toolCalling: boolean;
  structuredOutput: boolean;
  embeddings: boolean;
}

export interface LLMProviderHealth {
  provider: string;
  healthy: boolean;
  message?: string;
}

export interface LLMResponse {
  requestId: string;
  provider: string;
  model: string;
  content: string;
  finishReason: LLMFinishReason;
  usage?: LLMUsage;
  latencyMs: number;
  metadata?: Record<string, unknown>;
}
