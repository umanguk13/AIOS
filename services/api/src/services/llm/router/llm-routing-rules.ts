import type { LLMProviderRegistry } from '../llm.registry.js';
import { LLMError } from '../llm.errors.js';
import type { LLMRoutingConfiguration, LLMModelProfile } from './llm-routing.types.js';

export function createDefaultLLMRoutingConfiguration(
  registry: LLMProviderRegistry,
  defaultProvider: string,
  defaultModel: string,
  providerModels: Record<string, string> = {}
): LLMRoutingConfiguration {
  const catalog: LLMModelProfile[] = [];
  for (const provider of registry.list()) {
    const model = providerModels[provider.id] || (provider.id === defaultProvider ? defaultModel : '');
    if (!model) continue;
    catalog.push({
      provider: provider.id,
      model,
      capabilities: { ...provider.capabilities },
      enabled: true
    });
  }
  if (!catalog.some((profile) => profile.provider === defaultProvider && profile.model === defaultModel)) {
    if (!registry.has(defaultProvider)) throw new LLMError('LLM_ROUTING_CONFIGURATION_INVALID', `Unknown default provider '${defaultProvider}'.`);
    const provider = registry.get(defaultProvider);
    catalog.push({ provider: defaultProvider, model: defaultModel, capabilities: { ...provider.capabilities }, enabled: true });
  }

  return {
    catalog,
    defaultRoute: { provider: defaultProvider, model: defaultModel },
    operations: {}
  };
}

export function createConfiguredLLMRoutingConfiguration(
  registry: LLMProviderRegistry,
  defaultProvider: string,
  defaultModel: string,
  providerModels: Record<string, string>,
  rawConfiguration: string
): LLMRoutingConfiguration {
  const defaults = createDefaultLLMRoutingConfiguration(registry, defaultProvider, defaultModel, providerModels);
  if (!rawConfiguration.trim()) return defaults;

  let overrides: { catalog?: LLMModelProfile[]; operations?: LLMRoutingConfiguration['operations']; defaultPriority?: LLMRoutingConfiguration['defaultPriority'] };
  try {
    overrides = JSON.parse(rawConfiguration) as typeof overrides;
  } catch {
    throw new LLMError('LLM_ROUTING_CONFIGURATION_INVALID', 'LLM_ROUTING_CONFIG must contain valid JSON.');
  }
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw new LLMError('LLM_ROUTING_CONFIGURATION_INVALID', 'LLM_ROUTING_CONFIG must be a JSON object.');
  }
  if (overrides.catalog !== undefined && !Array.isArray(overrides.catalog)) throw new LLMError('LLM_ROUTING_CONFIGURATION_INVALID', 'LLM_ROUTING_CONFIG catalog must be an array.');
  if (overrides.operations !== undefined && (!overrides.operations || typeof overrides.operations !== 'object' || Array.isArray(overrides.operations))) {
    throw new LLMError('LLM_ROUTING_CONFIGURATION_INVALID', 'LLM_ROUTING_CONFIG operations must be an object.');
  }
  const catalog = [...defaults.catalog];
  for (const profile of overrides.catalog ?? []) {
    if (!profile || typeof profile !== 'object') {
      catalog.push(profile);
      continue;
    }
    const existingIndex = catalog.findIndex((item) => item.provider === profile.provider && item.model === profile.model);
    if (existingIndex < 0) catalog.push(profile);
    else catalog[existingIndex] = profile;
  }
  return {
    catalog,
    defaultRoute: defaults.defaultRoute,
    defaultPriority: overrides.defaultPriority,
    operations: { ...defaults.operations, ...overrides.operations }
  };
}