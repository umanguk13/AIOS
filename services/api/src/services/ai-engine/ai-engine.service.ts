import { AppError } from '../../errors/app-error.js';
import { AIEngineClient } from './ai-engine.client.js';
import { AIEngineClientError } from './ai-engine.errors.js';
import type { AIRequestContext, TestInferenceData } from './ai-engine.types.js';

export class AIEngineService {
  constructor(private readonly client: AIEngineClient) {}

  async executeTestInference(numbers: number[], context: AIRequestContext): Promise<TestInferenceData> {
    try {
      return await this.client.executeTestInference(numbers, context);
    } catch (error) {
      if (error instanceof AIEngineClientError) {
        throw new AppError(error.statusCode ?? statusFor(error.code), error.code, error.message);
      }
      throw new AppError(503, 'AI_ENGINE_UNAVAILABLE', 'AI engine is unavailable.');
    }
  }
}

function statusFor(code: AIEngineClientError['code']): number {
  if (code === 'AI_VALIDATION_ERROR') return 422;
  if (code === 'AI_ENGINE_AUTH_ERROR') return 502;
  if (code === 'AI_OPERATION_NOT_FOUND') return 404;
  if (code === 'AI_ENGINE_TIMEOUT') return 504;
  if (code === 'AI_ENGINE_RATE_LIMITED') return 429;
  return 503;
}
