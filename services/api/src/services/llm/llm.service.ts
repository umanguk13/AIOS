import { AppError } from '../../errors/app-error.js';
import { LLMError } from './llm.errors.js';
import { LLMProviderRegistry } from './llm.registry.js';
import type { LLMRequest, LLMResponse } from './llm.types.js';
import { LLMProviderRouter } from './llm.router.js';
import { LLMRoutingEngine } from './router/llm-routing-engine.js';
import { createDefaultLLMRoutingConfiguration } from './router/llm-routing-rules.js';
import type { Logger } from '../../logging/logger.js';
import { randomUUID } from 'node:crypto';
import { PromptManager } from '../prompts/prompt.manager.js';
import type { GenerateFromPromptInput } from '../prompts/prompt.types.js';

export interface AssistantChoice { provider: 'test'; model: 'test-model' }

export class LLMService {
  constructor(
    private readonly registry: LLMProviderRegistry,
    private readonly defaultProvider = 'test',
    private readonly defaultModel = 'test-model',
    private readonly router = new LLMProviderRouter(registry, {
      primaryProvider: defaultProvider,
      fallbackEnabled: false,
      maxFallbackAttempts: 0
    }),
    private readonly routingEngine = new LLMRoutingEngine(registry, createDefaultLLMRoutingConfiguration(registry, defaultProvider, defaultModel)),
    private readonly logger?: Logger,
    private readonly promptManager = new PromptManager()
  ) {}

  async generateFromPrompt(input: GenerateFromPromptInput): Promise<LLMResponse> {
    const rendered = this.promptManager.render(input.promptId, input.variables, input.version);
    return this.generate({
      requestId: input.requestId ?? randomUUID(),
      userId: input.userId,
      projectId: input.projectId,
      conversationId: input.conversationId,
      provider: input.provider,
      model: input.model,
      operation: input.operation,
      messages: rendered.messages,
      parameters: input.parameters,
      routing: input.routingPreferences,
      metadata: {
        ...input.metadata,
        promptId: rendered.promptId,
        promptVersion: rendered.version,
        promptChecksum: rendered.checksum
      }
    });
  }

  async generate(request: LLMRequest): Promise<LLMResponse> {
    validateRequest(request);
    if (request.signal?.aborted) throw new LLMError('LLM_CANCELLED', 'LLM request was cancelled.');
    if (request.signal?.aborted === false && request.timeoutMs !== undefined && request.timeoutMs < 1) {
      throw new LLMError('LLM_TIMEOUT', 'LLM request deadline has expired.', true);
    }
    request.onStage?.('RESOLVING_MODEL');
    const decision = this.routingEngine.route(request);
    request.onStage?.('EXECUTING_LLM');
    const { onStage, ...providerRequest } = request;
    const fallbackModels: Record<string, string> = {};
    for (const candidate of decision.candidates) {
      if (candidate.provider !== decision.provider && fallbackModels[candidate.provider] === undefined) {
        fallbackModels[candidate.provider] = candidate.model;
      }
    }
    const normalizedRequest: LLMRequest = {
      ...providerRequest,
      provider: decision.provider,
      model: decision.model,
      fallbackModels
    };

    this.logger?.info('LLM route selected', {
      requestId: request.requestId,
      operation: decision.context.operation,
      selectedProvider: decision.provider,
      selectedModel: decision.model,
      modelContextWindowTokens: decision.contextWindow ?? null,
      modelMaxOutputTokens: decision.maxOutputTokens ?? null,
      modelLimitsConfigured: decision.contextWindow !== undefined && decision.maxOutputTokens !== undefined,
      ruleId: decision.ruleId,
      candidateCount: decision.candidateCount,
      routingLatencyMs: decision.routingLatencyMs,
      ...(typeof request.metadata?.executionId === 'string' ? { executionId: request.metadata.executionId } : {}),
      ...promptAuditMetadata(normalizedRequest.metadata)
    });

    try {
      const response = await this.router.generate(normalizedRequest, () => onStage?.('FALLBACK_EXECUTION'));
      validateResponse(response, normalizedRequest.requestId, this.registry);
      return {
        ...response,
        metadata: {
          ...response.metadata,
          ...promptAuditMetadata(normalizedRequest.metadata),
          selectedContextWindow: decision.contextWindow ?? null,
          selectedMaxOutputTokens: decision.maxOutputTokens ?? null,
          modelLimitsConfigured: decision.contextWindow !== undefined && decision.maxOutputTokens !== undefined,
          routingRuleId: decision.ruleId,
          routingReason: decision.reason,
          selectedProvider: decision.provider,
          selectedModel: decision.model,
          candidateCount: decision.candidateCount,
          routingLatencyMs: decision.routingLatencyMs
        }
      };
    } catch (error) {
      if (error instanceof LLMError) throw error;
      throw new LLMError('LLM_PROVIDER_ERROR', 'LLM provider generation failed.', false);
    }
  }

  localAssistantChoices(maxTokens: number): AssistantChoice[] {
    return this.routingEngine.supportsLocalAssistantChoice(maxTokens) ? [{ provider: 'test', model: 'test-model' }] : [];
  }

  describeAdapters() {
    return this.registry.list().filter(p => ['test', 'openai', 'anthropic'].includes(p.id)).map(provider => ({
      id: provider.id,
      isDefault: provider.id === this.defaultProvider,
      capabilities: (['chat', 'streaming', 'vision', 'toolCalling', 'structuredOutput', 'embeddings'] as const)
        .filter(name => provider.capabilities[name] === true),
      health: 'not_checked' as const
    }));
  }

  async healthCheck(providerId = this.defaultProvider) {
    const provider = this.registry.get(providerId);
    if (!provider.healthCheck) return { provider: provider.id, healthy: true };
    return provider.healthCheck();
  }
}

function promptAuditMetadata(metadata: Record<string, unknown> | undefined): Record<string, string> {
  if (!metadata) return {};
  const audit: Record<string, string> = {};
  for (const key of ['promptId', 'promptVersion', 'promptChecksum'] as const) {
    if (typeof metadata[key] === 'string') audit[key] = metadata[key];
  }
  return audit;
}

function validateRequest(request: LLMRequest): void {
  if (!request.requestId || request.requestId.length > 128) {
    throw new LLMError('LLM_INVALID_REQUEST', 'LLM requestId is required and must be bounded.');
  }
  if (!request.messages.length || request.messages.length > 100) {
    throw new LLMError('LLM_INVALID_REQUEST', 'LLM requests require between 1 and 100 messages.');
  }
  if (request.messages.some((message) => !message.content || message.content.length > 100_000)) {
    throw new LLMError('LLM_INVALID_REQUEST', 'LLM message content is invalid or too large.');
  }
  const temperature = request.parameters?.temperature;
  if (temperature !== undefined && (temperature < 0 || temperature > 2)) {
    throw new LLMError('LLM_INVALID_REQUEST', 'temperature must be between 0 and 2.');
  }
  const priority = request.routing?.priority;
  if (priority !== undefined && !['quality', 'latency', 'cost'].includes(priority)) {
    throw new LLMError('LLM_INVALID_REQUEST', 'routing priority must be quality, latency, or cost.');
  }
}

function validateResponse(response: LLMResponse, requestId: string, registry: LLMProviderRegistry): void {
  if (!response || response.requestId !== requestId || !registry.has(response.provider) || !response.model || typeof response.content !== 'string') {
    throw new LLMError('LLM_RESPONSE_INVALID', 'LLM provider returned an invalid normalized response.');
  }
  if (!Number.isFinite(response.latencyMs) || response.latencyMs < 0) {
    throw new LLMError('LLM_RESPONSE_INVALID', 'LLM provider returned invalid latency metadata.');
  }
}

export function toAppError(error: unknown): AppError {
  if (error instanceof LLMError) {
    const status = error.code === 'LLM_INVALID_REQUEST' ? 400
      : error.code === 'LLM_PROVIDER_NOT_FOUND' || error.code === 'LLM_MODEL_NOT_FOUND' ? 404
        : error.code === 'LLM_CONTEXT_LIMIT_EXCEEDED' || error.code === 'LLM_OUTPUT_LIMIT_EXCEEDED' ? 413
        : error.code === 'LLM_RATE_LIMITED' ? 429
            : error.code === 'LLM_TIMEOUT' ? 504
              : error.code === 'LLM_ROUTING_CONFIGURATION_INVALID' ? 500 : 503;
    return new AppError(status, error.code, error.message, error.details);
  }
  return new AppError(503, 'DEPENDENCY_ERROR', 'LLM service is unavailable.');
}
