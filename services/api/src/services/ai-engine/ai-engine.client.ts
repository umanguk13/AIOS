import type { ApiConfig } from '../../config/env.js';
import { AIEngineClientError, type AIEngineFailureCode } from './ai-engine.errors.js';
import type {
  AIEngineResponse,
  AIRequestContext,
  NeuralModelDescriptor,
  NeuralModelExecutionRequest,
  NeuralModelExecutionResult,
  TestInferenceData,
  TestInferenceRequest
} from './ai-engine.types.js';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class AIEngineClient {
  constructor(
    private readonly config: ApiConfig,
    private readonly fetchLike: FetchLike = fetch
  ) {}

  async executeTestInference(
    numbers: number[],
    context: AIRequestContext
  ): Promise<TestInferenceData> {
    if (!this.config.backend.aiEngineEnabled) {
      throw new AIEngineClientError('AI_ENGINE_UNAVAILABLE', 'AI engine is disabled.');
    }

    const payload: TestInferenceRequest = {
      requestId: context.requestId,
      userId: context.userId ?? null,
      projectId: context.projectId ?? null,
      conversationId: context.conversationId ?? null,
      operation: 'test.inference',
      input: { numbers },
      metadata: {}
    };

    const response = await this.request<TestInferenceRequest, TestInferenceData>('/api/v1/inference', payload, context.requestId);
    if (!response.success || !response.data) {
      throw new AIEngineClientError(
        mapPythonError(response.error?.code),
        response.error?.message ?? 'AI inference failed.'
      );
    }
    return response.data;
  }

  async executeNeuralModel(request: NeuralModelExecutionRequest): Promise<NeuralModelExecutionResult> {
    if (!this.config.backend.aiEngineEnabled) {
      throw new AIEngineClientError('AI_ENGINE_UNAVAILABLE', 'AI engine is disabled.');
    }
    const payload = {
      modelId: request.modelId,
      input: request.input,
      operation: request.operation,
      requestId: request.requestId,
      executionId: request.executionId
    };
    const response = await this.request<typeof payload, NeuralModelExecutionResult>(
      '/internal/v1/models/infer',
      payload,
      request.requestId,
      'POST',
      { executionId: request.executionId, signal: request.signal, timeoutMs: request.timeoutMs, retry: false }
    );
    if (!response.success || !response.data) throw modelResponseError(response.error?.code);
    return response.data;
  }

  async listNeuralModels(requestId: string): Promise<NeuralModelDescriptor[]> {
    if (!this.config.backend.aiEngineEnabled) {
      throw new AIEngineClientError('AI_ENGINE_UNAVAILABLE', 'AI engine is disabled.');
    }
    const response = await this.request<undefined, NeuralModelDescriptor[]>(
      '/internal/v1/models',
      undefined,
      requestId,
      'GET'
    );
    if (!response.success || !response.data) throw modelResponseError(response.error?.code);
    return response.data;
  }

  async getNeuralModel(
    modelId: string,
    requestId: string,
    options: { executionId?: string; signal?: AbortSignal; timeoutMs?: number } = {}
  ): Promise<NeuralModelDescriptor> {
    if (!this.config.backend.aiEngineEnabled) {
      throw new AIEngineClientError('AI_ENGINE_UNAVAILABLE', 'AI engine is disabled.');
    }
    const response = await this.request<undefined, NeuralModelDescriptor>(
      `/internal/v1/models/${encodeURIComponent(modelId)}`,
      undefined,
      requestId,
      'GET',
      options
    );
    if (!response.success || !response.data) throw modelResponseError(response.error?.code);
    return response.data;
  }

  async checkReadiness(requestId: string): Promise<boolean> {
    if (!this.config.backend.aiEngineEnabled) return false;
    try {
      const response = await this.request('/health/ready', undefined, requestId, 'GET');
      return response.success === true;
    } catch {
      return false;
    }
  }

  private async request<TRequest, TResponse>(
    path: string,
    body: TRequest | undefined,
    requestId: string,
    method: 'GET' | 'POST' = 'POST',
    options: { executionId?: string; signal?: AbortSignal; timeoutMs?: number; retry?: boolean } = {}
  ): Promise<AIEngineResponse<TResponse>> {
    const headers = new Headers({
      Accept: 'application/json',
      'X-Request-ID': requestId
    });
    if (options.executionId) headers.set('X-Execution-ID', options.executionId);
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    if (this.config.backend.aiEngineAuthEnabled || path.startsWith('/internal/v1/models')) {
      if (!this.config.backend.aiEngineInternalToken) {
        throw new AIEngineClientError('AI_ENGINE_AUTH_ERROR', 'AI engine authentication is not configured.');
      }
      headers.set('Authorization', `Bearer ${this.config.backend.aiEngineInternalToken}`);
    }

    const attempts = options.retry === false ? 1 : method === 'POST' ? 2 : 1;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        return await this.send<TRequest, TResponse>(path, body, requestId, method, headers, options);
      } catch (error) {
        if (!(error instanceof AIEngineClientError) || !error.retryable || attempt === attempts) throw error;
      }
    }
    throw new AIEngineClientError('AI_ENGINE_UNAVAILABLE', 'AI engine is unavailable.');
  }

  private async send<TRequest, TResponse>(
    path: string,
    body: TRequest | undefined,
    requestId: string,
    method: 'GET' | 'POST',
    headers: Headers,
    options: { signal?: AbortSignal; timeoutMs?: number }
  ): Promise<AIEngineResponse<TResponse>> {
    const controller = new AbortController();
    if (options.signal?.aborted) controller.abort();
    const abortFromCaller = (): void => controller.abort();
    options.signal?.addEventListener('abort', abortFromCaller, { once: true });
    let timeoutKind: string = 'connect';
    const requestTimeout = Math.min(
      this.config.backend.aiEngineTimeout,
      options.timeoutMs ?? this.config.backend.aiEngineTimeout
    );
    const connectTimer = setTimeout(() => {
      timeoutKind = 'connect';
      controller.abort();
    }, this.config.backend.aiEngineConnectTimeout);
    const requestTimer = setTimeout(() => {
      timeoutKind = 'request';
      controller.abort();
    }, requestTimeout);

    try {
      const response = await this.fetchLike(`${this.config.backend.aiEngineUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal
      });
      clearTimeout(connectTimer);
      if (options.signal?.aborted) {
        throw new AIEngineClientError('MODEL_CANCELLED', 'Neural model execution was cancelled.', 499);
      }
      const raw = await response.text();
      let parsed: AIEngineResponse<TResponse> | null = null;
      try {
        parsed = raw ? JSON.parse(raw) as AIEngineResponse<TResponse> : null;
      } catch {
        parsed = null;
      }

      if (!response.ok || !parsed) {
        throw this.httpError(response.status, parsed?.error?.code);
      }
      return parsed;
    } catch (error) {
      if (error instanceof AIEngineClientError) throw error;
      if (options.signal?.aborted) {
        throw new AIEngineClientError('MODEL_CANCELLED', 'Neural model execution was cancelled.', 499);
      }
      if (controller.signal.aborted) {
        const failureCode = path.startsWith('/internal/v1/models') && timeoutKind === 'request'
          ? 'MODEL_TIMEOUT'
          : 'AI_ENGINE_TIMEOUT';
        throw new AIEngineClientError(
          failureCode,
          failureCode === 'MODEL_TIMEOUT'
            ? 'Neural model execution exceeded its deadline.'
            : `AI engine ${timeoutKind} timeout.`,
          failureCode === 'MODEL_TIMEOUT' ? 504 : 408,
          false
        );
      }
      throw new AIEngineClientError('AI_ENGINE_UNAVAILABLE', 'AI engine is unavailable.', undefined, true);
    } finally {
      clearTimeout(connectTimer);
      clearTimeout(requestTimer);
      options.signal?.removeEventListener('abort', abortFromCaller);
    }
  }

  private httpError(status: number, pythonCode?: string): AIEngineClientError {
    if (pythonCode && isModelFailureCode(pythonCode)) {
      return new AIEngineClientError(pythonCode, 'Neural model execution failed.', status, status >= 500);
    }
    if (status === 400 || status === 422 || pythonCode === 'VALIDATION_ERROR') {
      return new AIEngineClientError('AI_VALIDATION_ERROR', 'AI request validation failed.', status);
    }
    if (status === 401 || status === 403) {
      return new AIEngineClientError('AI_ENGINE_AUTH_ERROR', 'AI engine authentication failed.', status);
    }
    if (status === 404 || pythonCode === 'OPERATION_NOT_FOUND') {
      return new AIEngineClientError(
        pythonCode && isModelFailureCode(pythonCode) ? pythonCode : 'AI_OPERATION_NOT_FOUND',
        'AI operation was not found.', status
      );
    }
    if (status === 429) {
      return new AIEngineClientError('AI_ENGINE_RATE_LIMITED', 'AI engine is rate limited.', status);
    }
    return new AIEngineClientError('AI_ENGINE_UNAVAILABLE', 'AI engine is unavailable.', status, status >= 500);
  }
}

function isModelFailureCode(code: string): code is Extract<AIEngineFailureCode, `MODEL_${string}`> {
  return code.startsWith('MODEL_');
}

function modelResponseError(code?: string): AIEngineClientError {
  if (code && isModelFailureCode(code)) {
    return new AIEngineClientError(code, 'Neural model execution failed.', modelHttpStatus(code));
  }
  return new AIEngineClientError('AI_ENGINE_UNAVAILABLE', 'AI engine is unavailable.');
}

function modelHttpStatus(code: AIEngineClientError['code']): number {
  if (code === 'MODEL_NOT_FOUND') return 404;
  if (code === 'MODEL_DISABLED') return 409;
  if (code === 'MODEL_INPUT_INVALID') return 422;
  if (code === 'MODEL_INPUT_TOO_LARGE') return 413;
  if (code === 'MODEL_TIMEOUT') return 504;
  if (code === 'MODEL_CANCELLED') return 499;
  return 502;
}

function mapPythonError(code: string | undefined): AIEngineFailureCode {
  if (code === 'VALIDATION_ERROR') return 'AI_VALIDATION_ERROR';
  if (code === 'OPERATION_NOT_FOUND') return 'AI_OPERATION_NOT_FOUND';
  if (code === 'SERVICE_NOT_READY') return 'AI_ENGINE_UNAVAILABLE';
  return 'AI_ENGINE_UNAVAILABLE';
}
