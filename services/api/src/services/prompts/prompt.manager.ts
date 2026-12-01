import { PromptError } from './prompt.errors.js';
import { renderPrompt } from './prompt.renderer.js';
import { PromptRegistry, validatePromptDefinition } from './prompt.registry.js';
import { DEFAULT_PROMPT_LIMITS, type PromptDefinition, type PromptLimits, type PromptVersion, type RenderedPrompt } from './prompt.types.js';

export class PromptManager {
  readonly registry: PromptRegistry;

  constructor(registry: PromptRegistry | undefined = undefined, private readonly limits: PromptLimits = DEFAULT_PROMPT_LIMITS) {
    this.registry = registry ?? new PromptRegistry(limits);
  }

  register(definition: unknown): PromptDefinition { return this.registry.register(this.validate(definition)); }
  addVersion(promptId: string, version: unknown): PromptVersion {
    const current = this.registry.get(promptId);
    this.validate({ ...current, versions: [...current.versions, version] });
    return this.registry.addVersion(promptId, version);
  }
  get(promptId: string): PromptDefinition { return this.registry.get(promptId); }
  getVersion(promptId: string, version: string): PromptVersion { return this.registry.getVersion(promptId, version); }
  getActiveVersion(promptId: string): PromptVersion { return this.registry.getActiveVersion(promptId); }
  activateVersion(promptId: string, version: string): PromptVersion { return this.registry.activateVersion(promptId, version); }
  list(): PromptDefinition[] { return this.registry.list(); }
  has(promptId: string): boolean { return this.registry.has(promptId); }

  validate(definition: unknown): PromptDefinition { return validatePromptDefinition(definition, this.limits); }

  render(promptId: string, variables: Record<string, unknown> = {}, versionName?: string): RenderedPrompt {
    const definition = this.registry.get(promptId);
    if (!definition.enabled) throw new PromptError('PROMPT_DISABLED', `Prompt '${promptId}' is disabled.`);
    const version = versionName === undefined
      ? this.registry.getActiveVersion(promptId)
      : this.registry.getVersion(promptId, versionName);
    if (version.status === 'archived') throw new PromptError('PROMPT_VERSION_ARCHIVED', 'Archived prompt versions cannot be rendered.');
    return renderPrompt(promptId, version, variables, this.limits);
  }
}