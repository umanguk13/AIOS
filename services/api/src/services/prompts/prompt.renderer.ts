import { createHash } from 'node:crypto';
import { PromptError } from './prompt.errors.js';
import type { PromptMessage, PromptVariable, PromptVersion, RenderedPrompt } from './prompt.types.js';
import type { PromptLimits } from './prompt.types.js';

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortJson(value));
}

export function promptVersionChecksum(version: PromptVersion): string {
  const definition = {
    version: version.version,
    messages: version.messages,
    variables: version.variables,
    ...(version.metadata === undefined ? {} : { metadata: version.metadata })
  };
  return createHash('sha256').update(canonicalJson(definition), 'utf8').digest('hex');
}

export function renderPrompt(
  promptId: string,
  version: PromptVersion,
  suppliedValues: Record<string, unknown> = {},
  limits: PromptLimits
): RenderedPrompt {
  const variables = new Map(version.variables.map((variable) => [variable.name, variable]));
  if (!suppliedValues || typeof suppliedValues !== 'object' || Array.isArray(suppliedValues) || ![Object.prototype, null].includes(Object.getPrototypeOf(suppliedValues))) {
    throw new PromptError('PROMPT_VARIABLE_INVALID', 'Prompt variables must be a plain object.');
  }

  for (const name of Object.keys(suppliedValues)) {
    if (!variables.has(name)) throw new PromptError('PROMPT_UNKNOWN_VARIABLE', `Unknown prompt variable '${name}'.`);
  }

  const values = new Map<string, unknown>();
  for (const variable of version.variables) {
    const provided = Object.hasOwn(suppliedValues, variable.name) && suppliedValues[variable.name] !== undefined;
    const value = provided ? suppliedValues[variable.name] : variable.defaultValue;
    if (!provided && variable.defaultValue === undefined && variable.required) {
      throw new PromptError('PROMPT_VARIABLE_MISSING', `Required prompt variable '${variable.name}' is missing.`);
    }
    if (value !== undefined && !matchesPromptVariableType(variable.type, value)) throw new PromptError('PROMPT_VARIABLE_INVALID', `Prompt variable '${variable.name}' must be ${variable.type}.`);
    values.set(variable.name, value);
  }

  const used = new Set<string>();
  const messages = version.messages.map((message) => ({
    role: message.role,
    content: renderTemplate(message.content, values, used)
  }));
  const renderedBytes = messages.reduce((total, message) => total + Buffer.byteLength(message.content, 'utf8'), 0);
  if (renderedBytes > limits.maxRenderedBytes) throw new PromptError('PROMPT_SIZE_LIMIT_EXCEEDED', 'Rendered prompt exceeds the configured size limit.');
  return {
    promptId,
    version: version.version,
    messages,
    checksum: version.checksum ?? promptVersionChecksum(version),
    variablesUsed: [...used]
  };
}

export function validatePromptTemplate(message: PromptMessage, declaredVariables: Set<string>): void {
  renderTemplate(message.content, new Map([...declaredVariables].map((name) => [name, ''])), new Set(), true);
}

function renderTemplate(template: string, values: Map<string, unknown>, used: Set<string>, validateOnly = false): string {
  let output = '';
  let cursor = 0;
  while (cursor < template.length) {
    const open = template.indexOf('{{', cursor);
    const strayClose = template.indexOf('}}', cursor);
    if (strayClose >= 0 && (open < 0 || strayClose < open)) throw new PromptError('PROMPT_TEMPLATE_INVALID', 'Prompt template contains an unmatched closing delimiter.');
    if (open < 0) {
      output += template.slice(cursor);
      break;
    }
    const escaped = open > cursor && template[open - 1] === '\\';
    output += template.slice(cursor, escaped ? open - 1 : open);
    const close = template.indexOf('}}', open + 2);
    if (close < 0) throw new PromptError('PROMPT_TEMPLATE_INVALID', 'Prompt template contains an unmatched opening delimiter.');
    const name = template.slice(open + 2, close);
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) throw new PromptError('PROMPT_TEMPLATE_INVALID', 'Prompt template contains an invalid variable expression.');
    if (escaped) output += `{{${name}}}`;
    else {
      if (!values.has(name)) throw new PromptError('PROMPT_TEMPLATE_INVALID', `Template variable '${name}' is not declared.`);
      used.add(name);
      const value = values.get(name);
      output += validateOnly || value === undefined ? '' : stringifyValue(value);
    }
    cursor = close + 2;
  }
  return output;
}

function stringifyValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return canonicalJson(value);
}

export function matchesPromptVariableType(type: PromptVariable['type'], value: unknown): boolean {
  if (type === 'string') return typeof value === 'string';
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (type === 'boolean') return typeof value === 'boolean';
  return isJsonValue(value, new Set());
}

function isJsonValue(value: unknown, ancestors: Set<object>): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || ancestors.has(value)) return false;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return false;
  ancestors.add(value);
  const valid = (Array.isArray(value) ? value : Object.values(value)).every((item) => isJsonValue(item, ancestors));
  ancestors.delete(value);
  return valid;
}

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJson);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0).map(([key, item]) => [key, sortJson(item)]));
  }
  return value;
}