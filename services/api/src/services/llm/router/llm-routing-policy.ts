import type { LLMProviderRegistry } from '../llm.registry.js';
import type { LLMRoutingPreferences } from '../llm.types.js';
import { LLMError } from '../llm.errors.js';
import type { LLMModelProfile, LLMRouteCandidate, LLMRoutingConfiguration } from './llm-routing.types.js';

export interface ScoredLLMModel {
  profile: LLMModelProfile;
  candidate: LLMRouteCandidate;
  configurationIndex: number;
}

export class LLMRoutingPolicy {
  constructor(
    private readonly registry: LLMProviderRegistry,
    readonly configuration: LLMRoutingConfiguration
  ) {
    validateConfiguration(registry, configuration);
  }

  generateCandidates(filters: {
    provider?: string;
    model?: string;
    requiredCapabilities: string[];
    estimatedInputTokens: number;
    maxTokens?: number;
  }): LLMModelProfile[] {
    return this.configuration.catalog.filter((profile) => {
      if (!profile.enabled || (filters.provider && profile.provider !== filters.provider) || (filters.model && profile.model !== filters.model)) return false;
      const provider = this.registry.get(profile.provider);
      if (filters.requiredCapabilities.some((capability) => !provider.capabilities[capability as keyof typeof provider.capabilities])) return false;
      if (filters.requiredCapabilities.some((capability) => !profile.capabilities[capability as keyof typeof profile.capabilities])) return false;
      if (profile.contextWindow !== undefined && filters.estimatedInputTokens + (filters.maxTokens ?? 0) > profile.contextWindow) return false;
      if (filters.maxTokens !== undefined && profile.maxOutputTokens !== undefined && filters.maxTokens > profile.maxOutputTokens) return false;
      return true;
    });
  }

  score(
    profile: LLMModelProfile,
    preferences: LLMRoutingPreferences | undefined,
    operationTarget: { provider: string; model?: string } | undefined,
    isDefault: boolean
  ): number {
    let score = 0;
    if (preferences?.preferredModel === profile.model) score += 30;
    if (preferences?.preferredProvider === profile.provider) score += 25;
    if (operationTarget?.provider === profile.provider && (!operationTarget.model || operationTarget.model === profile.model)) score += 15;
    if (isDefault) score += 5;

    const priority = preferences?.priority ?? this.configuration.defaultPriority;
    if (priority === 'quality') score += profile.qualityTier === 'advanced' ? 25 : profile.qualityTier === 'standard' ? 12 : 0;
    if (priority === 'latency') score += profile.latencyTier === 'low' ? 25 : profile.latencyTier === 'medium' ? 12 : 0;
    if (priority === 'cost') score += profile.costTier === 'low' ? 25 : profile.costTier === 'medium' ? 12 : 0;
    return Math.max(0, Math.min(100, score));
  }
}

function validateConfiguration(registry: LLMProviderRegistry, configuration: LLMRoutingConfiguration): void {
  const modelIds = new Set<string>();
  const modelNames = new Set<string>();
  for (const profile of configuration.catalog) {
    if (!profile || typeof profile !== 'object' || typeof profile.enabled !== 'boolean' || !profile.capabilities || typeof profile.capabilities !== 'object') {
      throw configurationError('Model catalog entries require enabled and capability declarations.');
    }
    if (typeof profile.provider !== 'string' || typeof profile.model !== 'string') throw configurationError('Model catalog provider and model IDs must be strings.');
    if (!registry.has(profile.provider)) throw configurationError(`Unknown provider '${profile.provider}' in model catalog.`);
    if (!profile.model || !profile.model.trim()) throw configurationError('Model catalog entries require a model ID.');
    const modelId = `${profile.provider}:${profile.model}`;
    if (modelNames.has(profile.model)) throw configurationError(`Duplicate model ID '${profile.model}'.`);
    modelNames.add(profile.model);
    if (profile.enabled) modelIds.add(modelId);
    const actualCapabilities = registry.get(profile.provider).capabilities;
    if (Object.keys(profile.capabilities).length !== Object.keys(actualCapabilities).length) {
      throw configurationError(`Invalid capability declaration for '${modelId}'.`);
    }
    for (const capability of Object.keys(actualCapabilities) as Array<keyof typeof actualCapabilities>) {
      if (typeof profile.capabilities[capability] !== 'boolean' || (profile.capabilities[capability] && !actualCapabilities[capability])) {
        throw configurationError(`Invalid capability '${capability}' for '${modelId}'.`);
      }
    }
    for (const limit of [profile.contextWindow, profile.maxOutputTokens]) {
      if (limit !== undefined && (!Number.isFinite(limit) || limit <= 0)) throw configurationError(`Invalid model limit for '${modelId}'.`);
    }
    if (!['low', 'medium', 'high', undefined].includes(profile.costTier) || !['low', 'medium', 'high', undefined].includes(profile.latencyTier) || !['standard', 'advanced', undefined].includes(profile.qualityTier)) {
      throw configurationError(`Invalid qualitative tier for '${modelId}'.`);
    }
  }

  validateTarget(registry, modelIds, configuration.defaultRoute, 'default route');
  for (const [operation, target] of Object.entries(configuration.operations ?? {})) {
    if (!target) throw configurationError(`Invalid operation route '${operation}'.`);
    validateTarget(registry, modelIds, target, `operation '${operation}'`);
  }
  if (configuration.defaultPriority !== undefined && !['quality', 'latency', 'cost'].includes(configuration.defaultPriority)) {
    throw configurationError('Invalid default routing priority.');
  }
}

function validateTarget(registry: LLMProviderRegistry, modelIds: Set<string>, target: { provider: string; model?: string }, label: string): void {
  if (!target || typeof target !== 'object') throw configurationError(`Invalid target in ${label}.`);
  if (!target.provider || !registry.has(target.provider)) throw configurationError(`Unknown provider in ${label}.`);
  if (target.model && !modelIds.has(`${target.provider}:${target.model}`)) throw configurationError(`Unknown or disabled model '${target.model}' in ${label}.`);
}

function configurationError(message: string) {
  return new LLMError('LLM_ROUTING_CONFIGURATION_INVALID', message);
}