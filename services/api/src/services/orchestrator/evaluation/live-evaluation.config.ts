import type { ApiConfig } from '../../../config/env.js';

export type LiveEvaluationConfigurationErrorCode =
  | 'LIVE_EVALUATION_DISABLED'
  | 'LIVE_PROVIDER_UNSUPPORTED'
  | 'LIVE_PROVIDER_MISSING'
  | 'LIVE_MODEL_MISSING'
  | 'LIVE_CREDENTIAL_MISSING';

export class LiveEvaluationConfigurationError extends Error {
  constructor(readonly code: LiveEvaluationConfigurationErrorCode, message: string) {
    super(message);
    this.name = 'LiveEvaluationConfigurationError';
  }
}

export interface LiveEvaluationProviderSettings {
  provider: 'openai' | 'anthropic';
  model: string;
  retries: number;
  fallbackAttempts: number;
}

export function resolveLiveEvaluationProviderSettings(
  config: ApiConfig,
  environment: NodeJS.ProcessEnv = process.env
): LiveEvaluationProviderSettings {
  if (!config.backend.taskUnderstandingLiveEvaluationEnabled) {
    throw new LiveEvaluationConfigurationError(
      'LIVE_EVALUATION_DISABLED',
      'Live evaluation is disabled. Set TASK_UNDERSTANDING_LIVE_EVALUATION_ENABLED=true to opt in.'
    );
  }

  const provider = environment.LLM_DEFAULT_PROVIDER?.trim();
  if (provider !== 'openai' && provider !== 'anthropic') {
    throw new LiveEvaluationConfigurationError(
      provider ? 'LIVE_PROVIDER_UNSUPPORTED' : 'LIVE_PROVIDER_MISSING',
      'Live evaluation requires LLM_DEFAULT_PROVIDER to explicitly select openai or anthropic.'
    );
  }
  if (config.backend.llmDefaultProvider !== provider) {
    throw new LiveEvaluationConfigurationError(
      'LIVE_PROVIDER_MISSING',
      'The configured LLM default provider does not match the explicitly selected live provider.'
    );
  }

  const model = provider === 'openai'
    ? config.backend.openaiDefaultModel
    : config.backend.anthropicDefaultModel;
  if (!model.trim() || environment[provider === 'openai' ? 'OPENAI_DEFAULT_MODEL' : 'ANTHROPIC_DEFAULT_MODEL']?.trim() !== model) {
    throw new LiveEvaluationConfigurationError(
      'LIVE_MODEL_MISSING',
      'Live evaluation requires an explicit provider-specific default model.'
    );
  }
  const apiKey = provider === 'openai' ? config.backend.openaiApiKey : config.backend.anthropicApiKey;
  if (!apiKey.trim()) {
    throw new LiveEvaluationConfigurationError(
      'LIVE_CREDENTIAL_MISSING',
      'Live evaluation requires credentials for the selected provider.'
    );
  }
  const retries = provider === 'openai' ? config.backend.openaiMaxRetries : config.backend.anthropicMaxRetries;
  return {
    provider,
    model,
    retries,
    fallbackAttempts: config.backend.llmFallbackEnabled
      ? Math.min(config.backend.llmMaxFallbackAttempts, 1)
      : 0
  };
}
