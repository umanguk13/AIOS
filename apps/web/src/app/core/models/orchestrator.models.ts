import { ConversationMessageResult } from './conversation.models';
import type { TaskUnderstandingResult } from '@aios/shared-types';

export interface OrchestrationRequest {
  conversationId: string;
  content: string;
  clarificationId?: string;
  choice?: AssistantChoice;
}

export interface AssistantChoice { provider: string; model: string }
export interface AssistantOptions { choices: AssistantChoice[]; progressStreaming:boolean; tokenStreaming:boolean; cancellation:string }

export interface OrchestrationUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  cachedTokens?: number;
  reasoningTokens?: number;
}

export interface OrchestrationCost {
  value: number | null;
  currency: string | null;
  type: 'estimated' | 'actual' | 'unavailable';
}

export interface OrchestrationContextBudget {
  estimator: 'utf8-byte-upper-bound';
  estimatedInputTokens: number;
  reservedOutputTokens: number;
  contextLimitTokens: number;
  historyMessageCount: number;
  memoryCount: number;
  historyReduced: boolean;
  memoryReduced: boolean;
  modelContextLimitTokens: number | null;
  modelOutputLimitTokens: number | null;
}

export interface OrchestrationRoutingMetadata {
  requestedTask: string;
  selectedCapability: 'LLM' | 'NEURAL_MODEL' | 'EMBEDDING';
  actualCapability: 'LLM' | 'NEURAL_MODEL' | 'EMBEDDING';
  routingVersion: string;
  fallbackUsed: boolean;
  reasonCode: string;
  reason: string;
  fallbackReason?: string;
}

export interface OrchestrationExecutionResponse {
  executionId: string;
  requestId: string;
  conversationId: string;
  capability: 'LLM' | 'NEURAL_MODEL' | 'EMBEDDING';
  state: 'COMPLETED';
  startedAt: string;
  completedAt: string;
  provider?: string;
  model?: string;
  fallbackUsed: boolean;
  routing?: OrchestrationRoutingMetadata;
  usage?: OrchestrationUsage;
  cost: OrchestrationCost;
  latencyMs?: number;
  contextBudget?: OrchestrationContextBudget;
}

export interface OrchestrationResponse extends ConversationMessageResult {
  execution: OrchestrationExecutionResponse;
  taskUnderstanding: TaskUnderstandingResult;
}
