import { performance } from 'node:perf_hooks';
import { LLMError } from '../llm.errors.js';
import type { LLMProviderRegistry } from '../llm.registry.js';
import type { LLMRequest, LLMRoutingCapability } from '../llm.types.js';
import { getRoutingOperation, type LLMRouteDecision, type LLMRoutingConfiguration, type LLMRoutingContext } from './llm-routing.types.js';
import { LLMRoutingPolicy } from './llm-routing-policy.js';
import { estimateInputTokens } from '../token-estimator.js';

export class LLMRoutingEngine {
  private readonly policy: LLMRoutingPolicy;

  constructor(private readonly registry: LLMProviderRegistry, configuration: LLMRoutingConfiguration) {
    this.policy = new LLMRoutingPolicy(registry, configuration);
  }

  supportsLocalAssistantChoice(maxTokens: number): boolean {
    return this.policy.generateCandidates({
      provider: 'test', model: 'test-model', requiredCapabilities: ['chat'], estimatedInputTokens: 0, maxTokens
    }).length > 0;
  }

  route(request: LLMRequest): LLMRouteDecision {
    const startedAt = performance.now();
    const context = createRoutingContext(request);
    if (request.provider && !this.registry.has(request.provider)) {
      this.registry.get(request.provider);
    }
    const catalog = this.policy.configuration.catalog;
    if (request.routing?.preferredProvider && !this.registry.has(request.routing.preferredProvider)) {
      throw new LLMError('LLM_PROVIDER_NOT_FOUND', `Preferred provider '${request.routing.preferredProvider}' is not configured.`);
    }
    if (request.routing?.preferredModel && !catalog.some((profile) => profile.model === request.routing?.preferredModel)) {
      throw new LLMError('LLM_MODEL_NOT_FOUND', `Preferred model '${request.routing.preferredModel}' is not configured.`);
    }
    if (request.model && !catalog.some((profile) => profile.model === request.model)) {
      throw new LLMError('LLM_MODEL_NOT_FOUND', `Model '${request.model}' is not configured.`);
    }
    const requestedModelProfile = request.model ? catalog.find((profile) => profile.model === request.model) : undefined;
    if (request.provider && requestedModelProfile && requestedModelProfile.provider !== request.provider) {
      throw new LLMError('LLM_MODEL_NOT_FOUND', `Model '${request.model}' is not configured for provider '${request.provider}'.`);
    }

    const candidates = this.policy.generateCandidates({
      provider: request.provider,
      model: request.model,
      requiredCapabilities: context.requiredCapabilities,
      estimatedInputTokens: context.estimatedInputTokens,
      maxTokens: context.maxTokens
    });
    if (!candidates.length) this.throwNoCandidate(context, request.model);

    const operationTarget = this.policy.configuration.operations?.[context.operation];
    const scored = candidates.map((profile) => ({
      profile,
      score: this.policy.score(
        profile,
        request.routing,
        operationTarget,
        profile.provider === this.policy.configuration.defaultRoute.provider && profile.model === this.policy.configuration.defaultRoute.model
      ),
      order: catalog.indexOf(profile)
    })).sort((left, right) => right.score - left.score || left.order - right.order);
    const selected = scored[0];
    const selectedIsDefault = selected.profile.provider === this.policy.configuration.defaultRoute.provider
      && selected.profile.model === this.policy.configuration.defaultRoute.model;
    const preferencesAffectedSelection = Boolean(request.routing)
      && selected.score > this.policy.score(selected.profile, undefined, operationTarget, selectedIsDefault);
    const selectedMatchesOperation = operationTarget?.provider === selected.profile.provider
      && (!operationTarget.model || operationTarget.model === selected.profile.model);
    const ruleId = request.provider ? 'explicit-provider'
      : request.model ? 'explicit-model'
        : preferencesAffectedSelection ? 'routing-preference'
          : selectedMatchesOperation ? `operation.${context.operation}`
            : 'default';
    const routingLatencyMs = Math.max(0, performance.now() - startedAt);
    return {
      provider: selected.profile.provider,
      model: request.model ?? selected.profile.model,
      ...(selected.profile.contextWindow === undefined ? {} : { contextWindow: selected.profile.contextWindow }),
      ...(selected.profile.maxOutputTokens === undefined ? {} : { maxOutputTokens: selected.profile.maxOutputTokens }),
      reason: routeReason(ruleId, context.operation, selected.profile.provider, selected.profile.model),
      ruleId,
      candidates: scored.map(({ profile, score }) => ({ provider: profile.provider, model: profile.model, score })),
      candidateCount: scored.length,
      routingLatencyMs,
      context
    };
  }

  private throwNoCandidate(context: LLMRoutingContext, requestedModel?: string): never {
    const profiles = this.policy.configuration.catalog.filter((profile) => profile.enabled
      && (!context.requestedProvider || profile.provider === context.requestedProvider)
      && (!requestedModel || profile.model === requestedModel));
    if (requestedModel) throw new LLMError('LLM_MODEL_NOT_FOUND', `Model '${requestedModel}' is not available for this route.`);
    if (profiles.length > 0 && !profiles.some((profile) => context.requiredCapabilities.every((capability) => profile.capabilities[capability]))) {
      throw new LLMError('LLM_UNSUPPORTED_CAPABILITY', 'No configured provider supports all required capabilities.');
    }
    if (context.maxTokens !== undefined && profiles.some((profile) => profile.maxOutputTokens !== undefined && context.maxTokens! > profile.maxOutputTokens)) {
      throw new LLMError('LLM_OUTPUT_LIMIT_EXCEEDED', 'Requested output exceeds the configured model output limit.');
    }
    if (profiles.some((profile) => profile.contextWindow !== undefined && context.estimatedInputTokens + (context.maxTokens ?? 0) > profile.contextWindow)) {
      throw new LLMError('LLM_CONTEXT_LIMIT_EXCEEDED', 'Estimated request size exceeds the configured model context window.');
    }
    throw new LLMError('LLM_MODEL_NOT_FOUND', 'No enabled model is configured for the requested provider.');
  }
}

function createRoutingContext(request: LLMRequest): LLMRoutingContext {
  const inputCharacterCount = request.messages.reduce((total, message) => total + message.content.length, 0);
  return {
    requestId: request.requestId,
    operation: getRoutingOperation(request),
    requestedProvider: request.provider,
    requestedModel: request.model,
    requiredCapabilities: [...new Set<LLMRoutingCapability>(['chat', ...(request.requiredCapabilities ?? [])])],
    messageCount: request.messages.length,
    inputCharacterCount,
    estimatedInputTokens: estimateInputTokens(request.messages),
    maxTokens: request.parameters?.maxTokens,
    temperature: request.parameters?.temperature,
    topP: request.parameters?.topP,
    metadata: request.metadata
  };
}

function routeReason(ruleId: string, operation: string, provider: string, model: string): string {
  if (ruleId.startsWith('operation.')) return `Configured operation '${operation}' selected ${provider}/${model}.`;
  if (ruleId === 'explicit-provider') return `Explicit provider selected ${provider}/${model}.`;
  if (ruleId === 'explicit-model') return `Explicit model selected ${provider}/${model}.`;
  if (ruleId === 'routing-preference') return `Routing preferences selected ${provider}/${model}.`;
  return `Configured default selected ${provider}/${model}.`;
}