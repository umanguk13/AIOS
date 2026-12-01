import assert from 'node:assert/strict';
import test from 'node:test';
import { loadEnv } from '../../../config/env.js';
import {
  LiveEvaluationConfigurationError,
  resolveLiveEvaluationProviderSettings
} from './live-evaluation.config.js';

function configFor(provider: 'openai' | 'anthropic', enabled = true) {
  const config = loadEnv();
  config.backend.taskUnderstandingLiveEvaluationEnabled = enabled;
  config.backend.llmDefaultProvider = provider;
  if (provider === 'openai') {
    config.backend.openaiApiKey = 'synthetic-test-key';
    config.backend.openaiDefaultModel = 'synthetic-test-model';
  } else {
    config.backend.anthropicApiKey = 'synthetic-test-key';
    config.backend.anthropicDefaultModel = 'synthetic-test-model';
  }
  return config;
}

test('live evaluation requires explicit opt-in and an explicit provider selection', () => {
  const environment = { OPENAI_DEFAULT_MODEL: 'synthetic-test-model' };
  assert.throws(
    () => resolveLiveEvaluationProviderSettings(configFor('openai', false), environment),
    (error: unknown) => error instanceof LiveEvaluationConfigurationError
      && error.code === 'LIVE_EVALUATION_DISABLED'
  );
  assert.throws(
    () => resolveLiveEvaluationProviderSettings(configFor('openai'), environment),
    (error: unknown) => error instanceof LiveEvaluationConfigurationError
      && error.code === 'LIVE_PROVIDER_MISSING'
  );
  assert.throws(
    () => resolveLiveEvaluationProviderSettings(configFor('openai'), {
      LLM_DEFAULT_PROVIDER: 'test'
    }),
    (error: unknown) => error instanceof LiveEvaluationConfigurationError
      && error.code === 'LIVE_PROVIDER_UNSUPPORTED'
  );
});

test('live evaluation rejects missing provider-specific model and credentials', () => {
  assert.throws(
    () => resolveLiveEvaluationProviderSettings(configFor('openai'), {
      LLM_DEFAULT_PROVIDER: 'openai'
    }),
    (error: unknown) => error instanceof LiveEvaluationConfigurationError
      && error.code === 'LIVE_MODEL_MISSING'
  );

  const config = configFor('openai');
  config.backend.openaiApiKey = '';
  assert.throws(
    () => resolveLiveEvaluationProviderSettings(config, {
      LLM_DEFAULT_PROVIDER: 'openai',
      OPENAI_DEFAULT_MODEL: 'synthetic-test-model'
    }),
    (error: unknown) => error instanceof LiveEvaluationConfigurationError
      && error.code === 'LIVE_CREDENTIAL_MISSING'
  );
});

test('live evaluation settings expose bounded provider retry configuration without credentials', () => {
  const config = configFor('anthropic');
  config.backend.taskUnderstandingLlmEnabled = false;
  config.backend.anthropicMaxRetries = 2;
  config.backend.llmFallbackEnabled = true;
  config.backend.llmMaxFallbackAttempts = 3;
  const settings = resolveLiveEvaluationProviderSettings(config, {
    LLM_DEFAULT_PROVIDER: 'anthropic',
    ANTHROPIC_DEFAULT_MODEL: 'synthetic-test-model'
  });
  assert.deepEqual(settings, {
    provider: 'anthropic',
    model: 'synthetic-test-model',
    retries: 2,
    fallbackAttempts: 1
  });
  assert.equal(JSON.stringify(settings).includes('synthetic-test-key'), false);
  assert.equal(config.backend.taskUnderstandingLlmEnabled, false);
});
