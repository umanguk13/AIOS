import type { LLMProviderCapabilities, LLMRequest, LLMRoutingCapability } from '../llm.types.js';

export type LLMTaskIntent = 'general' | 'reasoning' | 'coding' | 'summarization' | 'classification' | 'structured-output';
export type LLMRoutingTier = 'low' | 'medium' | 'high' | 'standard' | 'advanced';

export interface LLMModelProfile {
  provider: string;
  model: string;
  capabilities: LLMProviderCapabilities;
  contextWindow?: number;
  maxOutputTokens?: number;
  costTier?: 'low' | 'medium' | 'high';
  latencyTier?: 'low' | 'medium' | 'high';
  qualityTier?: 'standard' | 'advanced';
  enabled: boolean;
}

export interface LLMRouteTarget {
  provider: string;
  model?: string;
}

export interface LLMRoutingRules {
  defaultRoute: LLMRouteTarget;
  defaultPriority?: 'quality' | 'latency' | 'cost';
  operations?: Partial<Record<LLMTaskIntent | string, LLMRouteTarget>>;
}

export interface LLMRoutingConfiguration extends LLMRoutingRules {
  catalog: LLMModelProfile[];
}

export interface LLMRoutingContext {
  requestId: string;
  operation: string;
  requestedProvider?: string;
  requestedModel?: string;
  requiredCapabilities: LLMRoutingCapability[];
  messageCount: number;
  inputCharacterCount: number;
  estimatedInputTokens: number;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  metadata?: Record<string, unknown>;
}

export interface LLMRouteCandidate {
  provider: string;
  model: string;
  score: number;
}

export interface LLMRouteDecision {
  provider: string;
  model: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  reason: string;
  ruleId: string;
  candidates: LLMRouteCandidate[];
  candidateCount: number;
  routingLatencyMs: number;
  context: LLMRoutingContext;
}

export function getRoutingOperation(request: LLMRequest): string {
  const metadataOperation = request.metadata?.operation;
  return request.operation ?? (typeof metadataOperation === 'string' ? metadataOperation : 'general');
}