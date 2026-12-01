export type EmbeddingInput = string | string[];

export interface EmbeddingRequest {
  requestId: string;
  input: EmbeddingInput;
  model?: string;
  dimensions?: number;
  provider?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface NormalizedEmbeddingRequest {
  requestId: string;
  inputs: string[];
  model: string;
  dimensions?: number;
  metadata?: Record<string, string | number | boolean>;
  signal: AbortSignal;
}

export interface EmbeddingUsage {
  inputTokens?: number;
  totalTokens?: number;
}

export interface EmbeddingResponse {
  provider: string;
  model: string;
  embeddings: number[][];
  dimensions: number;
  usage?: EmbeddingUsage;
  latencyMs: number;
  requestId: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface EmbeddingCapabilities {
  singleInput: boolean;
  batchInput: boolean;
  dimensions: number[];
  supportsCustomDimensions?: boolean;
  normalizedOutput?: boolean;
  multilingual?: boolean;
  maxInputTokens?: number;
}

export interface EmbeddingHealth {
  provider: string;
  healthy: boolean;
  message?: string;
}

export interface EmbeddingProvider {
  readonly id: string;
  readonly defaultModel?: string;
  getCapabilities(): EmbeddingCapabilities;
  embed(request: NormalizedEmbeddingRequest): Promise<EmbeddingResponse>;
  healthCheck?(): Promise<EmbeddingHealth>;
}

export interface EmbeddingLimits {
  maxBatchSize: number;
  maxInputLength: number;
  requestTimeoutMs: number;
  maxRetries: number;
  defaultDimensions: number;
}

export interface MemoryEmbeddingResponse {
  id: string;
  memoryId: string;
  provider: string;
  model: string;
  dimensions: number;
  contentHash: string;
  embeddingVersion: string;
  createdAt: string;
}
