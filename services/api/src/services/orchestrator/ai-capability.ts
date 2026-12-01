import { AppError } from '../../errors/app-error.js';

export const AI_CAPABILITIES = ['LLM', 'NEURAL_MODEL', 'EMBEDDING'] as const;
export type AICapability = typeof AI_CAPABILITIES[number];
export const FUTURE_AI_CAPABILITIES = ['RETRIEVAL'] as const;
export type FutureAICapability = typeof FUTURE_AI_CAPABILITIES[number];

export interface CapabilityResolutionContext {
  requestedCapability?: AICapability;
  trustedInternalRequest?: boolean;
}

export class AICapabilityResolver {
  resolve(context: CapabilityResolutionContext = {}): AICapability {
    const requested = context.requestedCapability ?? 'LLM';
    if (requested === 'NEURAL_MODEL' && context.trustedInternalRequest !== true) {
      throw new AppError(403, 'AI_CAPABILITY_FORBIDDEN', 'Neural model capability requires an internal trusted request.');
    }
    if (requested !== 'LLM' && requested !== 'NEURAL_MODEL' && requested !== 'EMBEDDING') {
      throw new AppError(400, 'AI_CAPABILITY_UNSUPPORTED', 'Requested AI capability is not supported.');
    }
    return requested;
  }
}

export interface AICapabilityExecution<TInput, TOutput, TMetadata> {
  capability: AICapability;
  operation: string;
  input: TInput;
  output: TOutput;
  metadata: TMetadata;
}

export interface AICapabilityFailure {
  code: string;
  message: string;
  retryable: boolean;
}

export type AICapabilityResult<TInput, TOutput, TMetadata> =
  | AICapabilityExecution<TInput, TOutput, TMetadata>
  | {
      capability: AICapability;
      operation: string;
      input: TInput;
      error: AICapabilityFailure;
      metadata: TMetadata;
    };
