import { PromptError } from './prompt.errors.js';
import { matchesPromptVariableType, promptVersionChecksum, validatePromptTemplate } from './prompt.renderer.js';
import { DEFAULT_PROMPT_LIMITS, type PromptDefinition, type PromptLimits, type PromptVariable, type PromptVersion } from './prompt.types.js';

const PROMPT_ID_PATTERN = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/;
const VARIABLE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const SECRET_KEY_PATTERN = /secret|api.?key|credential|password|authorization|token/i;

export function validatePromptDefinition(value: unknown, limits: PromptLimits = DEFAULT_PROMPT_LIMITS): PromptDefinition {
  const raw = asRecord(value, 'Prompt definition must be an object.');
  assertKeys(raw, ['id', 'name', 'description', 'category', 'tags', 'variables', 'versions', 'activeVersion', 'enabled', 'metadata'], 'prompt definition');
  const id = requiredString(raw.id, 'Prompt ID is required.');
  if (!PROMPT_ID_PATTERN.test(id)) throw schemaError('Prompt ID must use stable dotted lowercase identifiers.');
  const name = requiredString(raw.name, 'Prompt name is required.');
  if (!name.trim()) throw schemaError('Prompt name is required.');
  if (typeof raw.enabled !== 'boolean') throw schemaError('Prompt enabled must be a boolean.');
  const description = optionalString(raw.description, 'Prompt description must be a string.');
  const category = optionalString(raw.category, 'Prompt category must be a string.');
  if (category !== undefined && !category.trim()) throw schemaError('Prompt category must be non-empty.');
  const tags = raw.tags === undefined ? undefined : validateTags(raw.tags);
  const variables = validateVariables(raw.variables, limits);
  if (!Array.isArray(raw.versions) || !raw.versions.length) throw schemaError('Prompt definitions require at least one version.');
  const versions = raw.versions.map((version) => validateVersion(version, limits));
  const versionNames = new Set<string>();
  for (const version of versions) {
    if (versionNames.has(version.version)) throw schemaError(`Duplicate prompt version '${version.version}'.`);
    versionNames.add(version.version);
  }
  const activeVersions = versions.filter((version) => version.status === 'active');
  if (activeVersions.length > 1) throw schemaError('A prompt may have only one active version.');
  const activeVersion = optionalString(raw.activeVersion, 'activeVersion must be a version string.');
  if (activeVersion !== activeVersions[0]?.version) throw schemaError('activeVersion must identify the sole active prompt version.');
  validateMetadata(raw.metadata, 'Prompt metadata');

  const definition: PromptDefinition = {
    id,
    name,
    ...(description === undefined ? {} : { description }),
    ...(category === undefined ? {} : { category }),
    ...(tags === undefined ? {} : { tags }),
    variables,
    versions,
    ...(activeVersion === undefined ? {} : { activeVersion }),
    enabled: raw.enabled,
    ...(raw.metadata === undefined ? {} : { metadata: cloneJson(raw.metadata as Record<string, unknown>) })
  };
  if (byteLengthJson(definition) > limits.maxDefinitionBytes) throw new PromptError('PROMPT_SIZE_LIMIT_EXCEEDED', 'Prompt definition exceeds the configured size limit.');
  return definition;
}

export class PromptRegistry {
  private readonly definitions = new Map<string, PromptDefinition>();

  constructor(private readonly limits: PromptLimits = DEFAULT_PROMPT_LIMITS) {}

  register(value: unknown): PromptDefinition {
    const definition = validatePromptDefinition(value, this.limits);
    if (this.definitions.has(definition.id)) throw schemaError(`Prompt '${definition.id}' is already registered.`);
    this.definitions.set(definition.id, cloneJson(definition));
    return cloneJson(definition);
  }

  addVersion(promptId: string, value: unknown): PromptVersion {
    const current = this.require(promptId);
    const version = validateVersion(value, this.limits);
    if (version.status !== 'draft') throw schemaError('New prompt versions must be registered as drafts.');
    if (current.versions.some((existing) => existing.version === version.version)) throw schemaError(`Prompt version '${version.version}' already exists.`);
    const updated = validatePromptDefinition({ ...current, versions: [...current.versions, version] }, this.limits);
    this.definitions.set(promptId, updated);
    return cloneJson(version);
  }

  get(id: string): PromptDefinition { return cloneJson(this.require(id)); }

  getVersion(id: string, version: string): PromptVersion {
    const found = this.require(id).versions.find((item) => item.version === version);
    if (!found) throw new PromptError('PROMPT_VERSION_NOT_FOUND', `Prompt version '${version}' was not found.`);
    return cloneJson(found);
  }

  getActiveVersion(id: string): PromptVersion {
    const definition = this.require(id);
    if (!definition.enabled) throw new PromptError('PROMPT_DISABLED', `Prompt '${id}' is disabled.`);
    if (!definition.activeVersion) throw new PromptError('PROMPT_NO_ACTIVE_VERSION', `Prompt '${id}' has no active version.`);
    return this.getVersion(id, definition.activeVersion);
  }

  activateVersion(id: string, versionName: string): PromptVersion {
    const current = this.require(id);
    if (!current.enabled) throw new PromptError('PROMPT_DISABLED', `Prompt '${id}' is disabled.`);
    const target = current.versions.find((version) => version.version === versionName);
    if (!target) throw new PromptError('PROMPT_VERSION_NOT_FOUND', `Prompt version '${versionName}' was not found.`);
    if (target.status === 'archived') throw new PromptError('PROMPT_VERSION_ARCHIVED', 'Archived prompt versions cannot be activated.');
    if (target.status === 'deprecated') throw new PromptError('PROMPT_VERSION_DEPRECATED', 'Deprecated prompt versions cannot be reactivated.');
    if (target.status === 'active') return cloneJson(target);

    const versions = current.versions.map((version) => ({
      ...version,
      status: version.version === versionName ? 'active' as const : version.status === 'active' ? 'deprecated' as const : version.status
    }));
    const updated = validatePromptDefinition({ ...current, versions, activeVersion: versionName }, this.limits);
    this.definitions.set(id, updated);
    return this.getVersion(id, versionName);
  }

  has(id: string): boolean { return this.definitions.has(id); }
  list(): PromptDefinition[] { return [...this.definitions.values()].map(cloneJson); }

  private require(id: string): PromptDefinition {
    const definition = this.definitions.get(id);
    if (!definition) throw new PromptError('PROMPT_NOT_FOUND', `Prompt '${id}' was not found.`);
    return definition;
  }
}

function validateVersion(value: unknown, limits: PromptLimits): PromptVersion {
  const raw = asRecord(value, 'Prompt version must be an object.');
  assertKeys(raw, ['version', 'status', 'messages', 'variables', 'metadata', 'createdAt', 'updatedAt', 'checksum'], 'prompt version');
  const version = requiredString(raw.version, 'Prompt version is required.');
  if (!SEMVER_PATTERN.test(version)) throw schemaError('Prompt version must use semantic versioning (MAJOR.MINOR.PATCH).');
  if (!['draft', 'active', 'deprecated', 'archived'].includes(raw.status as string)) throw schemaError('Prompt version has an invalid status.');
  const variables = validateVariables(raw.variables, limits);
  if (!Array.isArray(raw.messages) || !raw.messages.length) throw schemaError('Prompt versions require at least one message.');
  if (raw.messages.length > 100) throw new PromptError('PROMPT_SIZE_LIMIT_EXCEEDED', 'Prompt version contains too many messages.');
  const names = new Set(variables.map((item) => item.name));
  const messages = raw.messages.map((value): PromptVersion['messages'][number] => {
    const message = asRecord(value, 'Prompt message must be an object.');
    assertKeys(message, ['role', 'content'], 'prompt message');
    if (!['system', 'user', 'assistant'].includes(message.role as string)) throw schemaError('Prompt message role is invalid.');
    if (typeof message.content !== 'string' || !message.content.length) throw schemaError('Prompt message content is required.');
    if (Buffer.byteLength(message.content, 'utf8') > limits.maxMessageBytes) throw new PromptError('PROMPT_SIZE_LIMIT_EXCEEDED', 'Prompt message exceeds the configured size limit.');
    const normalized = { role: message.role as PromptVersion['messages'][number]['role'], content: message.content };
    validatePromptTemplate(normalized, names);
    return normalized;
  });
  validateMetadata(raw.metadata, 'Prompt version metadata');
  const createdAt = optionalDate(raw.createdAt, 'createdAt');
  const updatedAt = optionalDate(raw.updatedAt, 'updatedAt');
  const normalized: PromptVersion = {
    version,
    status: raw.status as PromptVersion['status'],
    messages,
    variables,
    ...(raw.metadata === undefined ? {} : { metadata: cloneJson(raw.metadata as Record<string, unknown>) }),
    ...(createdAt === undefined ? {} : { createdAt }),
    ...(updatedAt === undefined ? {} : { updatedAt })
  };
  const checksum = promptVersionChecksum(normalized);
  if (raw.checksum !== undefined && raw.checksum !== checksum) throw schemaError(`Prompt checksum does not match version '${version}'.`);
  normalized.checksum = checksum;
  return normalized;
}

function validateVariables(value: unknown, limits: PromptLimits): PromptVariable[] {
  if (!Array.isArray(value)) throw schemaError('Prompt variables must be an array.');
  if (value.length > limits.maxVariables) throw new PromptError('PROMPT_SIZE_LIMIT_EXCEEDED', 'Prompt has more variables than the configured limit.');
  const names = new Set<string>();
  return value.map((item) => {
    const raw = asRecord(item, 'Prompt variable must be an object.');
    assertKeys(raw, ['name', 'type', 'required', 'description', 'defaultValue'], 'prompt variable');
    const name = requiredString(raw.name, 'Prompt variable name is required.');
    if (!VARIABLE_PATTERN.test(name)) throw schemaError(`Prompt variable '${name}' has an invalid name.`);
    if (names.has(name)) throw schemaError(`Duplicate prompt variable '${name}'.`);
    names.add(name);
    if (!['string', 'number', 'boolean', 'json'].includes(raw.type as string)) throw schemaError(`Prompt variable '${name}' has an invalid type.`);
    if (typeof raw.required !== 'boolean') throw schemaError(`Prompt variable '${name}' must declare required.`);
    const description = optionalString(raw.description, `Prompt variable '${name}' description must be a string.`);
    if (raw.defaultValue !== undefined && !matchesPromptVariableType(raw.type as PromptVariable['type'], raw.defaultValue)) {
      throw schemaError(`Prompt variable '${name}' default value has the wrong type.`);
    }
    return {
      name,
      type: raw.type as PromptVariable['type'],
      required: raw.required,
      ...(description === undefined ? {} : { description }),
      ...(raw.defaultValue === undefined ? {} : { defaultValue: cloneJson(raw.defaultValue) })
    };
  });
}

function validateMetadata(value: unknown, label: string): void {
  if (value === undefined) return;
  if (!isRecord(value)) throw schemaError(`${label} must be a JSON object.`);
  const ancestors = new Set<object>();
  const inspect = (item: unknown): void => {
    if (Array.isArray(item)) {
      if (ancestors.has(item)) throw schemaError(`${label} must contain JSON-safe values.`);
      ancestors.add(item);
      item.forEach(inspect);
      ancestors.delete(item);
      return;
    }
    if (item && typeof item === 'object') {
      if (!Array.isArray(item) && Object.getPrototypeOf(item) !== Object.prototype && Object.getPrototypeOf(item) !== null) {
        throw schemaError(`${label} must contain JSON-safe values.`);
      }
      if (ancestors.has(item)) throw schemaError(`${label} must contain JSON-safe values.`);
      ancestors.add(item);
      for (const [key, nested] of Object.entries(item)) {
        if (SECRET_KEY_PATTERN.test(key)) throw schemaError(`${label} must not contain secret-like fields.`);
        inspect(nested);
      }
      ancestors.delete(item);
      return;
    }
    if (item !== null && typeof item !== 'string' && typeof item !== 'boolean' && (typeof item !== 'number' || !Number.isFinite(item))) {
      throw schemaError(`${label} must contain JSON-safe values.`);
    }
  };
  inspect(value);
}

function validateTags(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((tag) => typeof tag !== 'string' || !tag.trim())) throw schemaError('Prompt tags must be non-empty strings.');
  return [...value];
}

function optionalDate(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw schemaError(`Prompt ${field} must be a valid date string.`);
  return value;
}

function optionalString(value: unknown, message: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw schemaError(message);
  return value;
}

function requiredString(value: unknown, message: string): string {
  if (typeof value !== 'string') throw schemaError(message);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function asRecord(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) throw schemaError(message);
  return value;
}

function assertKeys(record: Record<string, unknown>, allowed: string[], label: string): void {
  if (Object.keys(record).some((key) => !allowed.includes(key))) throw schemaError(`${label} contains an unsupported field.`);
}

function byteLengthJson(value: unknown): number {
  try { return Buffer.byteLength(JSON.stringify(value), 'utf8'); }
  catch { throw schemaError('Prompt definition must contain JSON-safe values.'); }
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function schemaError(message: string): PromptError {
  return new PromptError('PROMPT_SCHEMA_INVALID', message);
}
