import { randomUUID } from 'node:crypto';
import type { SendConversationMessageInput, SendConversationMessageResult } from '../conversations/conversation.types.js';
import type { AICapability } from './ai-capability.js';

export const ORCHESTRATION_STATES = [
  'RECEIVED',
  'VALIDATING',
  'AUTHORIZING',
  'LOADING_CONTEXT',
  'AWAITING_CLARIFICATION',
  'RESOLVING_PROMPT',
  'RESOLVING_MODEL',
  'EXECUTING_LLM',
  'FALLBACK_EXECUTION',
  'VALIDATING_RESPONSE',
  'PERSISTING',
  'COMPLETED',
  'FAILED',
  'TIMEOUT',
  'CANCELLED'
] as const;

export type OrchestrationState = typeof ORCHESTRATION_STATES[number];
export type OrchestrationFailureState = Extract<OrchestrationState, 'FAILED' | 'TIMEOUT' | 'CANCELLED'>;
export type OrchestrationCostType = 'estimated' | 'actual' | 'unavailable';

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
  type: OrchestrationCostType;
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

export interface OrchestrationExecutionStrategy {
  readonly mode: 'NON_STREAMING';
  execute(input: SendConversationMessageInput): Promise<SendConversationMessageResult>;
}

export interface OrchestrationExecution {
  executionId: string;
  requestId: string;
  userId: string;
  projectId: string | null;
  conversationId: string;
  capability: AICapability;
  idempotencyKey: string;
  state: OrchestrationState;
  startedAt: string;
  completedAt?: string;
  provider?: string;
  model?: string;
  fallbackUsed: boolean;
  routing?: OrchestrationRoutingMetadata;
  usage?: OrchestrationUsage;
  cost: OrchestrationCost;
  latencyMs?: number;
  contextBudget?: OrchestrationContextBudget;
  failure?: {
    code: string;
    stage: OrchestrationState;
    retryable: boolean;
    fallbackEligible: boolean;
  };
}

export interface OrchestrationRoutingMetadata {
  requestedTask: string;
  selectedCapability: AICapability;
  actualCapability: AICapability;
  routingVersion: string;
  fallbackUsed: boolean;
  reasonCode: string;
  reason: string;
  fallbackReason?: string;
}

export type PublicOrchestrationExecution = Pick<
  OrchestrationExecution,
  | 'executionId'
  | 'requestId'
  | 'conversationId'
  | 'capability'
  | 'state'
  | 'startedAt'
  | 'completedAt'
  | 'provider'
  | 'model'
  | 'fallbackUsed'
  | 'routing'
  | 'usage'
  | 'cost'
  | 'latencyMs'
  | 'contextBudget'
>;

const TERMINAL_STATES = new Set<OrchestrationState>(['COMPLETED', 'FAILED', 'TIMEOUT', 'CANCELLED']);
const NEXT_STATES: Partial<Record<OrchestrationState, readonly OrchestrationState[]>> = {
  RECEIVED: ['VALIDATING'],
  VALIDATING: ['AUTHORIZING'],
  AUTHORIZING: ['LOADING_CONTEXT'],
  LOADING_CONTEXT: ['AWAITING_CLARIFICATION', 'RESOLVING_PROMPT', 'COMPLETED'],
  AWAITING_CLARIFICATION: ['COMPLETED'],
  RESOLVING_PROMPT: ['RESOLVING_MODEL'],
  RESOLVING_MODEL: ['EXECUTING_LLM'],
  EXECUTING_LLM: ['FALLBACK_EXECUTION', 'VALIDATING_RESPONSE'],
  FALLBACK_EXECUTION: ['EXECUTING_LLM', 'VALIDATING_RESPONSE'],
  VALIDATING_RESPONSE: ['PERSISTING'],
  PERSISTING: ['COMPLETED']
};

export class OrchestrationStateMachine {
  private currentState: OrchestrationState = 'RECEIVED';

  get state(): OrchestrationState {
    return this.currentState;
  }

  transition(next: OrchestrationState): void {
    if (TERMINAL_STATES.has(this.currentState)) throw new Error(`Cannot transition from terminal state ${this.currentState}.`);
    if (next === 'FAILED' || next === 'TIMEOUT' || next === 'CANCELLED') {
      this.currentState = next;
      return;
    }
    if (!NEXT_STATES[this.currentState]?.includes(next)) {
      throw new Error(`Invalid orchestration transition: ${this.currentState} -> ${next}.`);
    }
    this.currentState = next;
  }
}

export function createExecutionId(): string {
  return randomUUID();
}

export function isTerminalState(state: OrchestrationState): boolean {
  return TERMINAL_STATES.has(state);
}
