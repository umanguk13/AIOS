import { AppError } from '../../errors/app-error.js';
import { AIEngineClient } from './ai-engine.client.js';
import { AIEngineClientError } from './ai-engine.errors.js';
import type {
  AIRequestContext,
  NeuralModelDescriptor,
  NeuralModelExecutionRequest,
  NeuralModelExecutionResult
} from './ai-engine.types.js';

export interface NeuralModelExecutor {
  execute(request: NeuralModelExecutionRequest): Promise<NeuralModelExecutionResult>;
  getModel(modelId: string, context: AIRequestContext): Promise<NeuralModelDescriptor>;
  listModels(requestId: string): Promise<NeuralModelDescriptor[]>;
}

export class RegisteredNeuralModelExecutor implements NeuralModelExecutor {
  constructor(private readonly client: AIEngineClient) {}

  getModel(modelId: string, context: AIRequestContext): Promise<NeuralModelDescriptor> {
    return this.client.getNeuralModel(modelId, context.requestId);
  }

  listModels(requestId: string): Promise<NeuralModelDescriptor[]> {
    return this.client.listNeuralModels(requestId);
  }

  async execute(request: NeuralModelExecutionRequest): Promise<NeuralModelExecutionResult> {
    try {
      validateRequest(request);
      const descriptor = await this.client.getNeuralModel(request.modelId, request.requestId, {
        executionId: request.executionId,
        signal: request.signal,
        timeoutMs: request.timeoutMs
      });
      if (descriptor.status !== 'ENABLED' || !descriptor.capabilities.includes(request.operation)) {
        throw new AppError(409, 'MODEL_DISABLED', 'Neural model is not enabled for this operation.');
      }
      let inputBytes: number;
      try {
        inputBytes = Buffer.byteLength(JSON.stringify(request.input), 'utf8');
      } catch {
        throw new AppError(422, 'MODEL_INPUT_INVALID', 'Neural model input must be JSON-compatible.');
      }
      if (inputBytes > descriptor.maxInputBytes) {
        throw new AppError(413, 'MODEL_INPUT_TOO_LARGE', 'Neural model input exceeds its configured size limit.');
      }
      const result = await this.client.executeNeuralModel({
        ...request,
        timeoutMs: Math.min(request.timeoutMs ?? descriptor.timeoutMs, descriptor.timeoutMs)
      });
      if (Buffer.byteLength(JSON.stringify(result.result), 'utf8') > descriptor.maxOutputBytes) {
        throw new AppError(502, 'MODEL_OUTPUT_INVALID', 'Neural model output exceeds its configured size limit.');
      }
      return result;
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error instanceof AIEngineClientError) {
        if (error.code.startsWith('MODEL_')) {
          throw new AppError(error.statusCode ?? modelStatus(error.code), error.code, error.message);
        }
        throw new AppError(error.statusCode ?? 503, error.code, error.message);
      }
      throw new AppError(503, 'AI_ENGINE_UNAVAILABLE', 'AI engine is unavailable.');
    }
  }
}

function validateRequest(request: NeuralModelExecutionRequest): void {
  const requestIdPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
  if (!/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(request.modelId)
    || !requestIdPattern.test(request.requestId)
    || !requestIdPattern.test(request.executionId)
    || request.operation !== 'predict'
    || (request.timeoutMs !== undefined && (!Number.isSafeInteger(request.timeoutMs) || request.timeoutMs < 1))) {
    throw new AppError(422, 'MODEL_INPUT_INVALID', 'Neural model execution request is invalid.');
  }
}

function modelStatus(code: AIEngineClientError['code']): number {
  if (code === 'MODEL_NOT_FOUND') return 404;
  if (code === 'MODEL_DISABLED') return 409;
  if (code === 'MODEL_INPUT_INVALID') return 422;
  if (code === 'MODEL_INPUT_TOO_LARGE') return 413;
  if (code === 'MODEL_TIMEOUT') return 504;
  if (code === 'MODEL_CANCELLED') return 499;
  return 502;
}
