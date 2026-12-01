export interface AIRequestContext {
  requestId: string;
  executionId?: string;
  userId?: string | null;
  projectId?: string | null;
  conversationId?: string | null;
}

export interface NeuralModelExecutionRequest {
  modelId: string;
  operation: 'predict';
  input: Record<string, unknown>;
  requestId: string;
  executionId: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface NeuralModelDescriptor {
  modelId: string;
  version: string;
  displayName: string;
  modelType: string;
  taskType: string;
  framework: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  capabilities: string[];
  deterministic: boolean;
  status: 'REGISTERED' | 'ENABLED' | 'DISABLED';
  maxInputBytes: number;
  maxOutputBytes: number;
  timeoutMs: number;
}

export interface NeuralModelExecutionResult {
  modelId: string;
  modelVersion: string;
  result: Record<string, unknown>;
  metadata: {
    requestId: string;
    executionId: string;
    modelId: string;
    modelVersion: string;
    modelType: string;
    taskType: string;
    queueWaitMs: number;
    latencyMs: number;
    totalLatencyMs: number;
    deterministic: boolean;
    framework: string;
    status: 'COMPLETED';
  };
}

export interface TestInferenceRequest {
  requestId: string;
  userId: string | null;
  projectId: string | null;
  conversationId: string | null;
  operation: 'test.inference';
  input: { numbers: number[] };
  metadata: Record<string, unknown>;
}

export interface AIModelInfo {
  name: string;
  version: string;
}

export interface TestInferenceData {
  operation: string;
  output: Record<string, unknown>;
  model: AIModelInfo;
  latencyMs: number;
  device: string;
}

export interface AIEngineResponse<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string; details?: unknown };
  requestId: string;
}
