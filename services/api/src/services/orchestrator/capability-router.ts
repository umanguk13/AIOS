import { AppError } from '../../errors/app-error.js';
import type { NeuralModelDescriptor } from '../ai-engine/ai-engine.types.js';
import { AI_CAPABILITIES, type AICapability } from './ai-capability.js';

export const TASK_TYPES = [
  'CONVERSATION',
  'TEXT_GENERATION',
  'TEXT_ANALYSIS',
  'CLASSIFICATION',
  'REGRESSION',
  'ANOMALY_DETECTION',
  'IMAGE_CLASSIFICATION',
  'CLUSTERING',
  'FORECASTING',
  'EMBEDDING_GENERATION',
  'UNKNOWN'
] as const;

export type TaskType = typeof TASK_TYPES[number];
export const ROUTING_VERSION = 'deterministic-rule-v1';
export const ROUTING_POLICY_VERSION = 'capability-policy-v1';

export interface TaskClassification {
  taskType: TaskType;
  confidence: number;
  reasonCode: string;
}

export interface TaskClassificationRequest {
  message: string;
  taskHint?: string;
  trustedInternalRequest?: boolean;
}

export interface TaskClassifier {
  classify(request: TaskClassificationRequest): TaskClassification;
}

export class DeterministicTaskClassifier implements TaskClassifier {
  classify(request: TaskClassificationRequest): TaskClassification {
    if (request.taskHint !== undefined) {
      if (request.trustedInternalRequest !== true) {
        throw new AppError(403, 'ROUTING_POLICY_DENIED', 'Task hints are restricted to trusted internal callers.');
      }
      if (!/^[A-Z][A-Z0-9_]{0,63}$/.test(request.taskHint)) {
        throw new AppError(400, 'ROUTING_INVALID_REQUEST', 'The internal task hint is invalid.');
      }
      if (!isTaskType(request.taskHint)) {
        throw new AppError(422, 'ROUTING_UNSUPPORTED_TASK', 'The internal task hint is not a supported task type.');
      }
      return { taskType: request.taskHint, confidence: 1, reasonCode: 'TRUSTED_TASK_HINT' };
    }

    const message = request.message.trim().toLowerCase();
    if (!message) throw new AppError(400, 'ROUTING_INVALID_REQUEST', 'A non-empty message is required for task classification.');

    if (/\b(explain|define|describe|what is|what are|how does|how do|teach me about)\b/.test(message)) {
      return { taskType: 'TEXT_ANALYSIS', confidence: 0.85, reasonCode: 'EDUCATIONAL_OR_EXPLANATORY_INTENT' };
    }
    if (/\b(embedding|embeddings|vectorize|vectorise)\b/.test(message)
      && /\b(generate|create|make|produce|encode|embed)\b/.test(message)) {
      return { taskType: 'EMBEDDING_GENERATION', confidence: 0.95, reasonCode: 'EXPLICIT_EMBEDDING_OPERATION' };
    }
    if (/\b(classify|classification|categorize|categorise|label)\b/.test(message)
      && /\b(image|images|picture|pictures|photo|photos)\b/.test(message)) {
      return { taskType: 'IMAGE_CLASSIFICATION', confidence: 0.95, reasonCode: 'EXPLICIT_IMAGE_CLASSIFICATION' };
    }
    if (/\b(detect|find|identify|flag|run)\b/.test(message)
      && /\b(anomal(?:y|ies)|outliers?)\b/.test(message)
      && /\b(data|dataset|readings?|sensors?|measurements?|values?)\b/.test(message)) {
      return { taskType: 'ANOMALY_DETECTION', confidence: 0.95, reasonCode: 'EXPLICIT_ANOMALY_DETECTION' };
    }
    if (/\b(predict|forecast|project)\b/.test(message)
      && /\b(next|future|upcoming|tomorrow|week|month|quarter|year|sales|revenue|demand|values?)\b/.test(message)) {
      return { taskType: 'FORECASTING', confidence: 0.85, reasonCode: 'FORECAST_OPERATION' };
    }
    if (/\b(cluster|clustering|group)\b/.test(message)
      && /\b(data|dataset|records?|points?|items?)\b/.test(message)) {
      return { taskType: 'CLUSTERING', confidence: 0.85, reasonCode: 'CLUSTERING_OPERATION' };
    }
    if (/\b(regress|regression|estimate|calculate)\b/.test(message)
      && /\b(data|dataset|target|value|price|amount|score)\b/.test(message)) {
      return { taskType: 'REGRESSION', confidence: 0.85, reasonCode: 'REGRESSION_OPERATION' };
    }
    if (/\b(classify|categorize|categorise|label)\b/.test(message)
      && /\b(data|dataset|text|records?|items?)\b/.test(message)) {
      return { taskType: 'CLASSIFICATION', confidence: 0.85, reasonCode: 'CLASSIFICATION_OPERATION' };
    }
    if (/\b(summarize|summarise|summary|analyze|analyse|review|compare)\b/.test(message)) {
      return { taskType: 'TEXT_ANALYSIS', confidence: 0.85, reasonCode: 'TEXT_ANALYSIS_OPERATION' };
    }
    if (/\b(write|draft|generate|compose|create)\b/.test(message)
      && /\b(email|letter|story|report|paragraph|post|response|text|content)\b/.test(message)) {
      return { taskType: 'TEXT_GENERATION', confidence: 0.85, reasonCode: 'TEXT_GENERATION_OPERATION' };
    }
    if (/\b(anomaly|outlier|forecast|predict|classify|classification|regression|cluster|embedding)\b/.test(message)) {
      return { taskType: 'UNKNOWN', confidence: 0, reasonCode: 'AMBIGUOUS_SPECIALIZED_TERMS' };
    }
    return { taskType: 'UNKNOWN', confidence: 0, reasonCode: 'NO_TASK_RULE_MATCH' };
  }
}

export interface CapabilityRoutingPolicy {
  taskType: TaskType;
  allowedCapabilities: readonly AICapability[];
  defaultCapability: AICapability;
  minimumConfidence: number;
  fallbackCapability?: AICapability;
  allowedModelTypes: readonly string[];
  enabled: boolean;
}

const policyRows: Record<TaskType, CapabilityRoutingPolicy> = {
  CONVERSATION: { taskType: 'CONVERSATION', allowedCapabilities: ['LLM'], defaultCapability: 'LLM', minimumConfidence: 0, allowedModelTypes: [], enabled: true },
  TEXT_GENERATION: { taskType: 'TEXT_GENERATION', allowedCapabilities: ['LLM'], defaultCapability: 'LLM', minimumConfidence: 0.7, allowedModelTypes: [], enabled: true },
  TEXT_ANALYSIS: { taskType: 'TEXT_ANALYSIS', allowedCapabilities: ['LLM'], defaultCapability: 'LLM', minimumConfidence: 0.7, allowedModelTypes: [], enabled: true },
  CLASSIFICATION: { taskType: 'CLASSIFICATION', allowedCapabilities: ['NEURAL_MODEL', 'LLM'], defaultCapability: 'NEURAL_MODEL', minimumConfidence: 0.7, fallbackCapability: 'LLM', allowedModelTypes: ['CLASSIFIER', 'CNN'], enabled: true },
  REGRESSION: { taskType: 'REGRESSION', allowedCapabilities: ['NEURAL_MODEL', 'LLM'], defaultCapability: 'NEURAL_MODEL', minimumConfidence: 0.7, fallbackCapability: 'LLM', allowedModelTypes: ['REGRESSOR'], enabled: true },
  ANOMALY_DETECTION: { taskType: 'ANOMALY_DETECTION', allowedCapabilities: ['NEURAL_MODEL', 'LLM'], defaultCapability: 'NEURAL_MODEL', minimumConfidence: 0.7, fallbackCapability: 'LLM', allowedModelTypes: ['ANOMALY_DETECTOR', 'AUTOENCODER'], enabled: true },
  IMAGE_CLASSIFICATION: { taskType: 'IMAGE_CLASSIFICATION', allowedCapabilities: ['NEURAL_MODEL', 'LLM'], defaultCapability: 'NEURAL_MODEL', minimumConfidence: 0.7, fallbackCapability: 'LLM', allowedModelTypes: ['CLASSIFIER', 'CNN'], enabled: true },
  CLUSTERING: { taskType: 'CLUSTERING', allowedCapabilities: ['NEURAL_MODEL', 'LLM'], defaultCapability: 'NEURAL_MODEL', minimumConfidence: 0.7, fallbackCapability: 'LLM', allowedModelTypes: ['CLUSTERER'], enabled: true },
  FORECASTING: { taskType: 'FORECASTING', allowedCapabilities: ['NEURAL_MODEL', 'LLM'], defaultCapability: 'NEURAL_MODEL', minimumConfidence: 0.7, fallbackCapability: 'LLM', allowedModelTypes: ['FORECASTER', 'REGRESSOR'], enabled: true },
  EMBEDDING_GENERATION: { taskType: 'EMBEDDING_GENERATION', allowedCapabilities: ['EMBEDDING', 'LLM'], defaultCapability: 'EMBEDDING', minimumConfidence: 0.7, fallbackCapability: 'LLM', allowedModelTypes: [], enabled: true },
  UNKNOWN: { taskType: 'UNKNOWN', allowedCapabilities: ['LLM'], defaultCapability: 'LLM', minimumConfidence: 0.7, allowedModelTypes: [], enabled: true }
};

export const DEFAULT_CAPABILITY_POLICIES: Readonly<Record<TaskType, CapabilityRoutingPolicy>> = policyRows;

export interface CapabilityRoutingRequest extends TaskClassificationRequest {
  requestId: string;
  executionId: string;
  allowedCapabilities?: readonly AICapability[];
}

export interface CapabilityRoutingDecision {
  capability: AICapability;
  taskType: TaskType;
  confidence: number;
  reasonCode: string;
  reason: string;
  policy: string;
  modelId?: string;
  modelVersion?: string;
  fallbackCapability?: AICapability;
  fallbackUsed: boolean;
  fallbackReason?: string;
  routingVersion: string;
}

export interface CapabilityRoutingMetrics {
  total: number;
  llm: number;
  neuralModel: number;
  embedding: number;
  unknown: number;
  fallback: number;
  lowConfidence: number;
  routingLatencyMs: number;
  modelNotFound: number;
  disabledModel: number;
}

export class CapabilityPolicyEngine {
  constructor(private readonly policies: Readonly<Record<TaskType, CapabilityRoutingPolicy>> = DEFAULT_CAPABILITY_POLICIES) {}

  get(taskType: TaskType): CapabilityRoutingPolicy {
    const policy = this.policies[taskType];
    if (!policy || !policy.enabled) {
      throw new AppError(403, 'ROUTING_POLICY_DENIED', 'Capability routing policy is unavailable for this task.');
    }
    return policy;
  }
}

export class CapabilityRouter {
  private readonly totals: CapabilityRoutingMetrics = {
    total: 0, llm: 0, neuralModel: 0, embedding: 0, unknown: 0,
    fallback: 0, lowConfidence: 0, routingLatencyMs: 0, modelNotFound: 0, disabledModel: 0
  };

  constructor(
    private readonly classifier: TaskClassifier = new DeterministicTaskClassifier(),
    private readonly policyEngine: CapabilityPolicyEngine = new CapabilityPolicyEngine()
  ) {}

  classify(request: TaskClassificationRequest): TaskClassification {
    return this.classifier.classify(request);
  }

  route(
    request: CapabilityRoutingRequest,
    models: readonly NeuralModelDescriptor[] = [],
    catalogAvailable = true,
    measuredLatencyMs = 0
  ): CapabilityRoutingDecision {
    const startedAt = Date.now();
    const classification = this.classify(request);
    const policy = this.policyEngine.get(classification.taskType);
    const allowed = request.allowedCapabilities ?? AI_CAPABILITIES;
    if (allowed.some((capability) => !AI_CAPABILITIES.includes(capability))) {
      throw new AppError(400, 'ROUTING_INVALID_REQUEST', 'Allowed capabilities contain an unsupported value.');
    }
    const modelResolution = policy.defaultCapability === 'NEURAL_MODEL'
      && classification.confidence >= policy.minimumConfidence
      ? resolveCompatibleModel(classification.taskType, policy, models)
      : { model: undefined, disabled: false };

    let decision: CapabilityRoutingDecision;
    if (allowed.length && !allowed.includes(policy.defaultCapability)) {
      if (!policy.fallbackCapability || !allowed.includes(policy.fallbackCapability)) {
        throw new AppError(403, 'ROUTING_POLICY_DENIED', 'The capability policy does not allow the requested capability set.');
      }
      decision = fallbackDecision(classification, policy, 'CAPABILITY_NOT_ALLOWED', 'Policy fallback selected an allowed capability.', allowed);
    } else if (classification.confidence < policy.minimumConfidence && policy.defaultCapability !== 'LLM') {
      decision = fallbackDecision(classification, policy, 'LOW_CONFIDENCE', 'Routing confidence was below the policy threshold.', allowed);
    } else if (policy.defaultCapability === 'NEURAL_MODEL' && !modelResolution.model) {
      const reasonCode = !catalogAvailable ? 'MODEL_CATALOG_UNAVAILABLE'
        : modelResolution.disabled ? 'MODEL_DISABLED' : 'NO_COMPATIBLE_MODEL';
      decision = fallbackDecision(
        classification,
        policy,
        reasonCode,
        !catalogAvailable ? 'Neural model catalog is unavailable.'
          : modelResolution.disabled ? 'No enabled compatible neural model is registered.' : 'No compatible neural model is registered.',
        allowed
      );
      if (catalogAvailable && modelResolution.disabled) this.totals.disabledModel += 1;
      else if (catalogAvailable) this.totals.modelNotFound += 1;
    } else {
      decision = {
        capability: policy.defaultCapability,
        taskType: classification.taskType,
        confidence: classification.confidence,
        reasonCode: classification.reasonCode,
        reason: reasonForClassification(classification),
        policy: ROUTING_POLICY_VERSION,
        ...(modelResolution.model ? { modelId: modelResolution.model.modelId, modelVersion: modelResolution.model.version } : {}),
        ...(policy.fallbackCapability ? { fallbackCapability: policy.fallbackCapability } : {}),
        fallbackUsed: false,
        routingVersion: ROUTING_VERSION
      };
    }
    this.record(decision, Math.max(Date.now() - startedAt, measuredLatencyMs));
    return decision;
  }

  recordFallback(
    decision: CapabilityRoutingDecision,
    reasonCode: string,
    reason: string
  ): CapabilityRoutingDecision {
    if (!decision.fallbackUsed) this.totals[metricKey(decision.capability)] -= 1;
    const routed = {
      ...decision,
      capability: decision.fallbackCapability ?? 'LLM',
      fallbackUsed: true,
      fallbackReason: reason,
      reasonCode,
      reason
    };
    this.totals.fallback += 1;
    this.totals[metricKey(routed.capability)] += 1;
    return routed;
  }

  getMetrics(): Readonly<CapabilityRoutingMetrics> {
    return { ...this.totals };
  }

  private record(decision: CapabilityRoutingDecision, latencyMs: number): void {
    this.totals.total += 1;
    this.totals.routingLatencyMs += latencyMs;
    this.totals.llm += decision.capability === 'LLM' ? 1 : 0;
    this.totals.neuralModel += decision.capability === 'NEURAL_MODEL' ? 1 : 0;
    this.totals.embedding += decision.capability === 'EMBEDDING' ? 1 : 0;
    this.totals.unknown += decision.taskType === 'UNKNOWN' ? 1 : 0;
    this.totals.fallback += decision.fallbackUsed ? 1 : 0;
    this.totals.lowConfidence += decision.reasonCode === 'LOW_CONFIDENCE' ? 1 : 0;
  }
}

function resolveCompatibleModel(
  taskType: TaskType,
  policy: CapabilityRoutingPolicy,
  models: readonly NeuralModelDescriptor[]
): { model?: NeuralModelDescriptor; disabled: boolean } {
  const compatible = models.filter((model) =>
    model.taskType === taskType && policy.allowedModelTypes.includes(model.modelType)
  );
  const enabled = compatible.filter((model) => model.status === 'ENABLED');
  enabled.sort((left, right) => left.modelId.localeCompare(right.modelId) || left.version.localeCompare(right.version));
  return { model: enabled[0], disabled: compatible.length > 0 && enabled.length === 0 };
}

function fallbackDecision(
  classification: TaskClassification,
  policy: CapabilityRoutingPolicy,
  reasonCode: string,
  reason: string,
  allowed: readonly AICapability[] = AI_CAPABILITIES
): CapabilityRoutingDecision {
  if (!policy.fallbackCapability || !allowed.includes(policy.fallbackCapability)) {
    throw new AppError(409, 'ROUTING_NO_COMPATIBLE_MODEL', 'The task has no compatible capability and policy does not permit fallback.');
  }
  return {
    capability: policy.fallbackCapability,
    taskType: classification.taskType,
    confidence: classification.confidence,
    reasonCode,
    reason,
    policy: ROUTING_POLICY_VERSION,
    fallbackCapability: policy.fallbackCapability,
    fallbackUsed: true,
    fallbackReason: reason,
    routingVersion: ROUTING_VERSION
  };
}

function reasonForClassification(classification: TaskClassification): string {
  switch (classification.reasonCode) {
    case 'TRUSTED_TASK_HINT': return 'Trusted internal task hint was accepted.';
    case 'EDUCATIONAL_OR_EXPLANATORY_INTENT': return 'Explanatory intent is handled as text analysis.';
    case 'EXPLICIT_EMBEDDING_OPERATION': return 'Explicit embedding-generation operation matched.';
    case 'EXPLICIT_IMAGE_CLASSIFICATION': return 'Explicit image-classification operation matched.';
    case 'EXPLICIT_ANOMALY_DETECTION': return 'Explicit anomaly-detection operation matched.';
    case 'FORECAST_OPERATION': return 'Forecast operation matched.';
    case 'CLUSTERING_OPERATION': return 'Clustering operation matched.';
    case 'REGRESSION_OPERATION': return 'Regression operation matched.';
    case 'CLASSIFICATION_OPERATION': return 'Classification operation matched.';
    case 'TEXT_ANALYSIS_OPERATION': return 'Text-analysis operation matched.';
    case 'TEXT_GENERATION_OPERATION': return 'Text-generation operation matched.';
    case 'AMBIGUOUS_SPECIALIZED_TERMS': return 'Specialized terms lacked a clear execution intent.';
    default: return 'No task rule matched; safe default capability selected.';
  }
}

function isTaskType(value: string): value is TaskType {
  return (TASK_TYPES as readonly string[]).includes(value);
}

function metricKey(capability: AICapability): 'llm' | 'neuralModel' | 'embedding' {
  if (capability === 'NEURAL_MODEL') return 'neuralModel';
  if (capability === 'EMBEDDING') return 'embedding';
  return 'llm';
}
