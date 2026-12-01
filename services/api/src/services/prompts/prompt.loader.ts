import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { PromptError } from './prompt.errors.js';
import { PromptManager } from './prompt.manager.js';
import { PromptRegistry, validatePromptDefinition } from './prompt.registry.js';
import { DEFAULT_PROMPT_LIMITS, type PromptDefinition, type PromptLimits } from './prompt.types.js';

export function loadPromptDirectory(rootDirectory: string, limits: PromptLimits = DEFAULT_PROMPT_LIMITS): PromptManager {
  if (Object.values(limits).some((value) => !Number.isSafeInteger(value) || value <= 0)) {
    throw new PromptError('PROMPT_LOAD_FAILED', 'Prompt size limits must be positive safe integers.');
  }
  const root = resolve(rootDirectory);
  let rootStat;
  try { rootStat = statSync(root); }
  catch { throw new PromptError('PROMPT_PATH_INVALID', 'Configured prompt directory is unavailable.'); }
  if (!rootStat.isDirectory()) throw new PromptError('PROMPT_PATH_INVALID', 'Configured prompt root must be a directory.');

  const files: string[] = [];
  discoverJsonFiles(root, root, files);
  if (!files.length) throw new PromptError('PROMPT_LOAD_FAILED', 'Configured prompt directory contains no prompt definitions.');

  const definitions: PromptDefinition[] = files.map((file) => {
    let source: string;
    try {
      const fileStat = lstatSync(file);
      if (!fileStat.isFile() || fileStat.isSymbolicLink()) throw new PromptError('PROMPT_PATH_INVALID', 'Prompt definitions must be regular files.');
      const size = fileStat.size;
      if (size > limits.maxDefinitionBytes) throw new PromptError('PROMPT_SIZE_LIMIT_EXCEEDED', 'Prompt definition exceeds the configured size limit.');
      source = readFileSync(file, 'utf8');
    } catch (error) {
      if (error instanceof PromptError) throw error;
      throw new PromptError('PROMPT_LOAD_FAILED', 'Prompt definition could not be read.');
    }
    let parsed: unknown;
    try { parsed = JSON.parse(source) as unknown; }
    catch { throw new PromptError('PROMPT_LOAD_FAILED', 'Prompt definition contains invalid JSON.'); }
    return validatePromptDefinition(parsed, limits);
  });

  const registry = new PromptRegistry(limits);
  for (const definition of definitions) registry.register(definition);
  return new PromptManager(registry, limits);
}

function discoverJsonFiles(root: string, directory: string, files: string[]): void {
  let entries;
  try { entries = readdirSync(directory, { withFileTypes: true }); }
  catch { throw new PromptError('PROMPT_LOAD_FAILED', 'Prompt directory could not be discovered.'); }
  for (const entry of entries.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
    const path = resolve(directory, entry.name);
    const relativePath = relative(root, path);
    if (relativePath.startsWith(`..${sep}`) || relativePath === '..' || isAbsolute(relativePath)) {
      throw new PromptError('PROMPT_PATH_INVALID', 'Prompt path resolves outside the configured root.');
    }
    if (entry.isSymbolicLink()) throw new PromptError('PROMPT_PATH_INVALID', 'Prompt directories may not contain symbolic links.');
    if (entry.isDirectory()) discoverJsonFiles(root, path, files);
    else if (entry.isFile() && path.toLowerCase().endsWith('.json')) files.push(path);
  }
}