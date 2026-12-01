import type { LLMGenerationParameters, LLMMessageRole, LLMRoutingPreferences } from '../llm/llm.types.js';

export type PromptVariableType = 'string' | 'number' | 'boolean' | 'json';
export type PromptVersionStatus = 'draft' | 'active' | 'deprecated' | 'archived';
export type PromptMessageRole = Extract<LLMMessageRole, 'system' | 'user' | 'assistant'>;

export interface PromptVariable {
  name: string;
  type: PromptVariableType;
  required: boolean;
  description?: string;
  defaultValue?: unknown;
}

export interface PromptMessage {
  role: PromptMessageRole;
  content: string;
}

export interface PromptVersion {
  version: string;
  status: PromptVersionStatus;
  messages: PromptMessage[];
  variables: PromptVariable[];
  metadata?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
  checksum?: string;
}

export interface PromptDefinition {
  id: string;
  name: string;
  description?: string;
  category?: string;
  tags?: string[];
  variables: PromptVariable[];
  versions: PromptVersion[];
  activeVersion?: string;
  enabled: boolean;
  metadata?: Record<string, unknown>;
}

export interface RenderedPrompt {
  promptId: string;
  version: string;
  messages: PromptMessage[];
  checksum: string;
  variablesUsed: string[];
}

export interface GenerateFromPromptInput {
  promptId: string;
  version?: string;
  variables?: Record<string, unknown>;
  requestId?: string;
  userId?: string | null;
  projectId?: string | null;
  conversationId?: string | null;
  operation?: string;
  provider?: string;
  model?: string;
  parameters?: LLMGenerationParameters;
  routingPreferences?: LLMRoutingPreferences;
  metadata?: Record<string, unknown>;
}

export interface PromptLimits {
  maxDefinitionBytes: number;
  maxMessageBytes: number;
  maxVariables: number;
  maxRenderedBytes: number;
}

export const DEFAULT_PROMPT_LIMITS: PromptLimits = {
  maxDefinitionBytes: 65_536,
  maxMessageBytes: 16_384,
  maxVariables: 50,
  maxRenderedBytes: 65_536
};