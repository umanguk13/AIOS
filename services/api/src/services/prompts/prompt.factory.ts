import { resolve } from 'node:path';
import type { ApiConfig } from '../../config/env.js';
import { loadPromptDirectory } from './prompt.loader.js';

export function createConfiguredPromptManager(config: ApiConfig) {
  return loadPromptDirectory(resolve(process.cwd(), config.backend.promptRootDir), {
    maxDefinitionBytes: config.backend.promptMaxDefinitionBytes,
    maxMessageBytes: config.backend.promptMaxMessageBytes,
    maxVariables: config.backend.promptMaxVariables,
    maxRenderedBytes: config.backend.promptMaxRenderedBytes
  });
}