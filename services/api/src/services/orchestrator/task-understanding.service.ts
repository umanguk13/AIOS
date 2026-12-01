import type {
  TaskCapabilitySuggestion,
  TaskContextReference,
  TaskContextReferenceType,
  TaskConstraintType,
  TaskIntentCategory,
  TaskRiskClassification,
  TaskUnderstandingConstraint,
  TaskUnderstandingEntity,
  TaskUnderstandingOutcome,
  TaskUnderstandingResult,
  TaskUnderstandingWarning
} from '@aios/shared-types';
import { AppError } from '../../errors/app-error.js';
import type { Logger } from '../../logging/logger.js';

const MAX_INPUT_CHARACTERS = 10_000;
const MAX_OUTPUT_CHARACTERS = 16_384;
const MAX_ITEMS = 20;
const MAX_QUESTIONS = 5;
const MAX_FIELD_CHARACTERS = 1_000;

class InvalidModelOutputError extends Error {}

export interface AvailableTaskContextReference {
  type: TaskContextReferenceType;
  identifier: string;
}

export interface TaskUnderstandingInput {
  requestId: string;
  content: string;
  clarificationContext?: string;
  signal?: AbortSignal;
  timeoutMs: number;
  availableContextReferences?: readonly AvailableTaskContextReference[];
}

export interface TaskUnderstandingProviderInput {
  requestId: string;
  content: string;
  clarificationContext?: string;
  signal?: AbortSignal;
  timeoutMs: number;
  availableContextReferences: readonly AvailableTaskContextReference[];
}

export interface TaskUnderstandingProvider {
  understand(input: TaskUnderstandingProviderInput): Promise<unknown>;
}

export class TaskUnderstandingService {
  constructor(
    private readonly provider?: TaskUnderstandingProvider,
    private readonly logger?: Logger,
    private readonly maxInputCharacters = MAX_INPUT_CHARACTERS,
    private readonly providerTimeoutMs = 10_000
  ) {}

  async understand(input: TaskUnderstandingInput): Promise<TaskUnderstandingResult> {
    validateInput(input, this.maxInputCharacters);
    const availableReferences = input.availableContextReferences ?? [];
    const deterministic = deterministicUnderstanding(input.requestId, input.content, availableReferences);

    if (!this.provider) {
      this.logger?.info('task_understanding.provider_skipped', {
        requestId: input.requestId,
        mode: 'DETERMINISTIC',
        providerAttempted: false,
        providerOutputAccepted: false,
        fallbackOccurred: false
      });
      return deterministic;
    }
    if (input.signal?.aborted) throw new AppError(499, 'ORCHESTRATION_CANCELLED', 'The orchestration request was cancelled.');

    const providerStartedAt = Date.now();
    this.logger?.info('task_understanding.provider_attempted', {
      requestId: input.requestId,
      mode: 'MODEL_ASSISTED',
      providerAttempted: true
    });
    try {
      const modelOutput = await this.provider.understand({
        requestId: input.requestId,
        content: input.content,
        clarificationContext: input.clarificationContext,
        timeoutMs: Math.min(input.timeoutMs, this.providerTimeoutMs),
        ...(input.signal ? { signal: input.signal } : {}),
        availableContextReferences: availableReferences
      });
      if (input.signal?.aborted) throw new AppError(499, 'ORCHESTRATION_CANCELLED', 'The orchestration request was cancelled.');
      const normalized = normalizeModelOutput(modelOutput, input, availableReferences);
      const result = mergeSafetySignals(normalized, deterministic, input);
      this.logger?.info('task_understanding.provider_completed', {
        requestId: input.requestId,
        mode: result.understandingMethod,
        providerAttempted: true,
        providerOutputAccepted: true,
        fallbackOccurred: false,
        warningCodes: result.warnings,
        providerLatencyMs: Date.now() - providerStartedAt
      });
      return result;
    } catch (error) {
      if (input.signal?.aborted || (error instanceof AppError && error.code === 'ORCHESTRATION_CANCELLED')) throw error;
      const warning: TaskUnderstandingWarning = isTimeout(error) ? 'MODEL_PROVIDER_TIMEOUT'
        : isInvalidModelOutput(error) ? 'MODEL_OUTPUT_INVALID'
          : 'MODEL_PROVIDER_ERROR';
      const providerLatencyMs = Date.now() - providerStartedAt;
      this.logger?.warn('task_understanding.provider_fallback', {
        requestId: input.requestId,
        mode: 'DETERMINISTIC_FALLBACK',
        providerAttempted: true,
        providerOutputAccepted: false,
        fallbackOccurred: true,
        warningCode: warning,
        providerLatencyMs
      });
      return {
        ...deterministic,
        clarificationRequired: true,
        clarificationQuestions: deterministic.clarificationQuestions.length
          ? deterministic.clarificationQuestions
          : ['I could not reliably interpret your request. Please restate the complete request and intended outcome.'],
        understandingMethod: 'DETERMINISTIC_FALLBACK',
        warnings: uniqueWarnings([...deterministic.warnings, warning])
      };
    }
  }
}

function validateInput(input: TaskUnderstandingInput, maxInputCharacters: number): void {
  if (!input.requestId || input.requestId.length > 128) {
    throw AppError.validation('Task understanding requires a bounded requestId.');
  }
  if (typeof input.content !== 'string' || !input.content.trim() || input.content.length > maxInputCharacters) {
    throw AppError.validation(`Task understanding content must contain 1-${maxInputCharacters} characters.`);
  }
  if (input.clarificationContext !== undefined
    && (typeof input.clarificationContext !== 'string' || !input.clarificationContext.trim()
      || input.clarificationContext.length > 50_000)) {
    throw AppError.validation('Clarification context must be bounded conversation data.');
  }
  if (!Number.isSafeInteger(input.timeoutMs) || input.timeoutMs < 1) {
    throw AppError.validation('Task understanding timeoutMs must be a positive safe integer.');
  }
  if (input.availableContextReferences
    && (input.availableContextReferences.length > MAX_ITEMS
      || input.availableContextReferences.some((reference) =>
        !isReferenceType(reference.type) || !isBoundedString(reference.identifier, 1, 128)))) {
    throw AppError.validation('Available task context references are invalid or exceed the configured limit.');
  }
}

function deterministicUnderstanding(
  requestId: string,
  content: string,
  availableReferences: readonly AvailableTaskContextReference[]
): TaskUnderstandingResult {
  const intent = classifyIntent(content);
  const contextReferences = extractContextReferences(content, availableReferences);
  const sensitiveAction = identifySensitiveAction(content);
  const constraints = extractExplicitConstraints(content);
  const entities = extractEntities(content);
  for (const entity of entities) {
    constraints.push({
      type: 'TARGET_RESOURCE',
      value: entity.value,
      provenance: entity.provenance,
      evidence: entity.evidence
    });
  }
  if (sensitiveAction) {
    constraints.push({
      type: 'REQUIRED_CONFIRMATION',
      value: 'Explicit authorization and confirmation are required before any sensitive action.',
      provenance: 'INFERRED',
      evidence: sensitiveAction.evidence
    });
  }
  if (contextReferences.some((reference) => reference.resolution === 'UNRESOLVED')) {
    constraints.push({
      type: 'MISSING_INFORMATION',
      value: 'The referenced prior context is not available to this request.',
      provenance: 'INFERRED',
      evidence: contextReferences.find((reference) => reference.resolution === 'UNRESOLVED')?.evidence ?? null
    });
  }

  const ambiguous = intent === 'OTHER_UNKNOWN' || contextReferences.some((reference) => reference.resolution === 'UNRESOLVED');
  const clarificationQuestions: string[] = [];
  if (contextReferences.some((reference) => reference.resolution === 'UNRESOLVED')) {
    clarificationQuestions.push('Which file, task, or earlier result are you referring to?');
  } else if (intent === 'OTHER_UNKNOWN') {
    clarificationQuestions.push('Could you clarify what you would like me to do?');
  }
  if (sensitiveAction) clarificationQuestions.push('What exact action and target do you mean? A separate approval process is required before any sensitive operation.');

  const warnings: TaskUnderstandingWarning[] = ['CONFIDENCE_UNAVAILABLE'];
  if (ambiguous) warnings.push('AMBIGUOUS_REQUEST');
  if (contextReferences.some((reference) => reference.resolution === 'UNRESOLVED')) warnings.push('UNRESOLVED_CONTEXT_REFERENCE');
  if (sensitiveAction) warnings.push('SENSITIVE_ACTION_REQUIRES_CONFIRMATION');

  return {
    schemaVersion: '1.0',
    requestId,
    intent,
    entities,
    constraints,
    contextReferences,
    requestedOutcome: { value: null, provenance: 'UNKNOWN', evidence: null },
    suggestedCapability: suggestedCapability(intent, content),
    clarificationRequired: ambiguous || Boolean(sensitiveAction),
    clarificationQuestions: uniqueStrings(clarificationQuestions).slice(0, MAX_QUESTIONS),
    riskClassification: sensitiveAction?.risk ?? (intent === 'OTHER_UNKNOWN' ? 'UNKNOWN' : 'LOW'),
    confidence: null,
    understandingMethod: 'DETERMINISTIC',
    warnings: uniqueWarnings(warnings)
  };
}

function classifyIntent(content: string): TaskIntentCategory {
  const message = content.toLowerCase();
  if (/^\s*[?!.,;]+\s*$/.test(message)
    || /\b(?:do it|go ahead|same as before)\b/i.test(message)
    || (/\bcontinue\b/i.test(message) && !/\b(?:this|the current)\s+conversation\b/i.test(message))) {
    return 'OTHER_UNKNOWN';
  }
  if (/\b(?:workflow|multi-step|step by step|first\b.*\bthen\b|automate|sequence of tasks|plan and)\b/i.test(message)) {
    return 'WORKFLOW';
  }
  if (/\b(?:delete|remove|erase|purge|move|rename|open|close|create|edit|save|upload|download|launch|close)\b/i.test(message)
    && /\b(?:file|document|folder|directory|app|application|desktop|window|editor)\b/i.test(message)) {
    return 'FILE_APPLICATION_OPERATIONS';
  }
  if (/\b(?:dataset|data analysis|analyze the data|analyse the data|statistics|statistical|predict|forecast|classify|regression|cluster|anomaly|outlier)\b/i.test(message)) {
    return 'DATA_ANALYSIS';
  }
  if (/\b(?:that file|that document|the previous task|the earlier result|the prior conversation|use it|compare it|continue the previous)\b/i.test(message)) {
    return 'OTHER_UNKNOWN';
  }
  if (/\b(?:research|investigate|find sources|gather information|look up|current sources|citations|literature review)\b/i.test(message)) {
    return 'RESEARCH';
  }
  if (/\b(?:summarize|summarise|review|compare|explain what .* says?|what does .* say|describe .* document|read .* document|outline .* document)\b/i.test(message)
    || (/\b(?:document|knowledge base|manual|report|article|paper|guide|file contents)\b/i.test(message)
      && /\b(?:summarize|summarise|explain|review|compare|describe|what does)\b/i.test(message))) {
    return 'KNOWLEDGE';
  }
  if (/\b(?:code|coding|program|programming|debug|bug|implement|refactor|compile|typescript|javascript|python|repository|repo|function|class|module|server|frontend|backend)\b/i.test(message)) {
    return 'CODING';
  }
  if (/\b(?:that file|that document|the previous task|the earlier result|the prior conversation|use it|compare it|continue the previous)\b/i.test(message)) {
    return 'OTHER_UNKNOWN';
  }
  return 'CONVERSATION';
}

function extractEntities(content: string): TaskUnderstandingEntity[] {
  const entities: TaskUnderstandingEntity[] = [];
  const patterns: Array<{ name: string; regex: RegExp }> = [
    { name: 'file', regex: /\b([A-Za-z0-9_./\\-]*[A-Za-z0-9_-]\.[A-Za-z0-9]{1,10})\b/i },
    { name: 'resource', regex: /\b(?:project|repository|repo|application|app)\s+(?:named|called)?\s*["']?([A-Za-z0-9_.-]{2,100})/i }
  ];
  for (const pattern of patterns) {
    const match = pattern.regex.exec(content);
    if (match?.[1]) {
      const evidence = match[0].trim();
      entities.push({ name: pattern.name, value: match[1], provenance: 'EXPLICIT', evidence });
    }
  }
  return entities;
}

function extractExplicitConstraints(content: string): TaskUnderstandingConstraint[] {
  const constraints: TaskUnderstandingConstraint[] = [];
  const patterns: Array<{ type: TaskConstraintType; regex: RegExp }> = [
    { type: 'OUTPUT_FORMAT', regex: /\b(?:as|in)\s+(JSON|CSV|XML|YAML|Markdown|HTML|table|bullet points|plain text)\b/i },
    { type: 'DEADLINE', regex: /\b(?:by|before|within|no later than)\s+[^,.!?;]{1,80}/i },
    { type: 'SCOPE', regex: /\b(?:only|all|entire|whole|limited to|across)\s+[^,.!?;]{1,80}/i },
    { type: 'USER_RESTRICTION', regex: /\b(?:do not|don't|never|without|must not|mustn't)\s+[^.!?;]{1,120}/i }
  ];
  for (const { type, regex } of patterns) {
    const match = regex.exec(content);
    if (match?.[0]) {
      constraints.push({
        type,
        value: match[0].trim(),
        provenance: 'EXPLICIT',
        evidence: match[0].trim()
      });
    }
  }
  return constraints;
}

function extractContextReferences(
  content: string,
  availableReferences: readonly AvailableTaskContextReference[]
): TaskContextReference[] {
  const pattern = /\b(?:that\s+(?:file|document|result|task)|the\s+(?:previous|earlier|prior)\s+(?:task|result|conversation)|use\s+it|compare\s+it|continue\s+(?:it|the\s+previous\s+task)|(?:in|continue|use)\s+(?:this|the current)\s+conversation)\b/ig;
  const references: TaskContextReference[] = [];
  for (const match of content.matchAll(pattern)) {
    const evidence = match[0];
    const referenceType = /\bfile\b/i.test(evidence) ? 'FILE'
      : /\bdocument\b/i.test(evidence) ? 'DOCUMENT'
        : /\btask\b/i.test(evidence) ? 'TASK'
          : /\bconversation\b/i.test(evidence) ? 'CONVERSATION' : 'OTHER';
    const canResolve = /\b(?:this|current)\s+conversation\b/i.test(evidence)
      && availableReferences.some((reference) => reference.type === 'CONVERSATION');
    const resolved = canResolve
      ? availableReferences.find((reference) => reference.type === 'CONVERSATION')
      : undefined;
    references.push({
      type: referenceType,
      identifier: resolved?.identifier ?? null,
      resolution: resolved ? 'RESOLVED' : 'UNRESOLVED',
      provenance: 'EXPLICIT',
      evidence
    });
  }
  return references;
}

function identifySensitiveAction(content: string): { evidence: string; risk: TaskRiskClassification } | undefined {
  const pattern = /\b(?:delete|remove|erase|purge|send|email|message|publish|post|share|upload|submit|purchase|buy|pay|order|transfer|change|reset|rotate|revoke|grant)\b[^.!?;]{0,120}/ig;
  for (const match of content.matchAll(pattern)) {
    const evidence = match[0].trim();
    const prefix = content.slice(Math.max(0, (match.index ?? 0) - 24), match.index);
    if (/\b(?:not|never|don't|do not|must not|mustn't)\s*$/i.test(prefix)) continue;
    const credentialAction = /\b(?:password|credential|secret|api key|token|access key|private key|session cookie|oauth)\b/i.test(evidence);
    const financialAction = /\b(?:purchase|buy|pay|order|transfer)\b/i.test(evidence);
    const externalAction = /\b(?:send|email|message|publish|post|share|upload|submit)\b/i.test(evidence);
    const destructiveAction = /\b(?:delete|remove|erase|purge|revoke|reset|rotate|grant)\b/i.test(evidence);
    const likelyChangeOnly = /\bchange\b/i.test(evidence) && !/\b(?:password|credential|secret|api key|token|access key|private key|email|account|billing|permission|role|setting|settings)\b/i.test(evidence);
    if (!credentialAction && !financialAction && !externalAction && !destructiveAction && !likelyChangeOnly) continue;
    if (likelyChangeOnly) continue;
    return {
      evidence,
      risk: credentialAction || financialAction ? 'CRITICAL' : 'HIGH'
    };
  }
  return undefined;
}

function suggestedCapability(intent: TaskIntentCategory, content: string): TaskCapabilitySuggestion {
  if (intent === 'OTHER_UNKNOWN') return 'UNKNOWN';
  if (/\b(?:generate|create|make|produce)\s+(?:text\s+)?embeddings?\b/i.test(content)) return 'EMBEDDING';
  if (intent === 'DATA_ANALYSIS' && /\b(?:predict|forecast|classify|regression|cluster|anomaly|outlier)\b/i.test(content)) {
    return 'NEURAL_MODEL';
  }
  return 'LLM';
}

function normalizeModelOutput(
  output: unknown,
  input: TaskUnderstandingInput,
  availableReferences: readonly AvailableTaskContextReference[]
): TaskUnderstandingResult {
  let value = output;
  if (typeof output === 'string') {
    if (output.length > MAX_OUTPUT_CHARACTERS) throw invalidModelOutput();
    try {
      value = JSON.parse(output) as unknown;
    } catch {
      throw invalidModelOutput();
    }
  } else {
    try {
      const serialized = JSON.stringify(output);
      if (!serialized || serialized.length > MAX_OUTPUT_CHARACTERS) throw invalidModelOutput();
    } catch (error) {
      if (isInvalidModelOutput(error)) throw error;
      throw invalidModelOutput();
    }
  }
  if (!isRecord(value)) throw invalidModelOutput();
  if (Object.keys(value).some((key) => ![
    'intent', 'entities', 'constraints', 'contextReferences', 'requestedOutcome',
    'suggestedCapability', 'clarificationRequired', 'clarificationQuestions',
    'riskClassification', 'confidence'
  ].includes(key))) throw invalidModelOutput();

  const intent = enumValue(value.intent, [
    'CONVERSATION', 'KNOWLEDGE', 'RESEARCH', 'CODING', 'FILE_APPLICATION_OPERATIONS',
    'DATA_ANALYSIS', 'WORKFLOW', 'OTHER_UNKNOWN'
  ] as const);
  const suggested = enumValue(value.suggestedCapability, ['LLM', 'NEURAL_MODEL', 'EMBEDDING', 'UNKNOWN'] as const);
  const risk = enumValue(value.riskClassification, ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN'] as const);
  if (!intent || !suggested || !risk || typeof value.clarificationRequired !== 'boolean') throw invalidModelOutput();

  const entities = normalizeEntities(value.entities, input.content);
  const constraints = normalizeConstraints(value.constraints, input.content);
  const contextReferences = normalizeContextReferences(value.contextReferences, input.content, availableReferences);
  const requestedOutcome = normalizeOutcome(value.requestedOutcome, input.content);
  const clarificationQuestions = normalizeQuestions(value.clarificationQuestions);
  if (value.clarificationRequired && !clarificationQuestions.length) throw invalidModelOutput();
  const confidenceValid = value.confidence === undefined || value.confidence === null
    || (typeof value.confidence === 'number' && Number.isFinite(value.confidence) && value.confidence >= 0 && value.confidence <= 1);
  if (!confidenceValid) throw invalidModelOutput();

  return {
    schemaVersion: '1.0',
    requestId: input.requestId,
    intent,
    entities,
    constraints,
    contextReferences,
    requestedOutcome,
    suggestedCapability: suggested,
    clarificationRequired: value.clarificationRequired,
    clarificationQuestions,
    riskClassification: risk,
    confidence: null,
    understandingMethod: 'MODEL_ASSISTED',
    warnings: ['CONFIDENCE_UNAVAILABLE']
  };
}

function normalizeEntities(value: unknown, source: string): TaskUnderstandingEntity[] {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) throw invalidModelOutput();
  return value.map((item) => {
    if (!isRecord(item)
      || !hasOnlyKeys(item, ['name', 'value', 'provenance', 'evidence'])
      || !isBoundedString(item.name, 1, 100)
      || !isBoundedString(item.value, 1, MAX_FIELD_CHARACTERS)
      || !isProvenance(item.provenance)
      || !isBoundedString(item.evidence, 1, MAX_FIELD_CHARACTERS)
      || !containsEvidence(source, item.evidence)
      || !containsEvidence(source, item.value)) throw invalidModelOutput();
    return {
      name: item.name,
      value: item.value,
      provenance: item.provenance,
      evidence: item.evidence
    };
  });
}

function normalizeConstraints(value: unknown, source: string): TaskUnderstandingConstraint[] {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) throw invalidModelOutput();
  const types: readonly TaskConstraintType[] = [
    'OUTPUT_FORMAT', 'DEADLINE', 'SCOPE', 'TARGET_RESOURCE', 'USER_RESTRICTION',
    'REQUIRED_CONFIRMATION', 'MISSING_INFORMATION'
  ];
  return value.map((item) => {
    if (!isRecord(item) || !hasOnlyKeys(item, ['type', 'value', 'provenance', 'evidence'])) {
      throw invalidModelOutput();
    }
    const type = enumValue(item.type, types);
    if (!type
      || !(item.value === null || isBoundedString(item.value, 1, MAX_FIELD_CHARACTERS))
      || !isProvenance(item.provenance)
      || !(item.evidence === null || isBoundedString(item.evidence, 1, MAX_FIELD_CHARACTERS))) throw invalidModelOutput();
    if (item.provenance === 'EXPLICIT'
      && (!item.evidence || !containsEvidence(source, item.evidence) || !item.value || !containsEvidence(source, item.value))) {
      throw invalidModelOutput();
    }
    if (item.provenance === 'INFERRED' && (!item.evidence || !containsEvidence(source, item.evidence))) {
      throw invalidModelOutput();
    }
    return {
      type,
      value: item.value,
      provenance: item.provenance,
      evidence: item.evidence
    };
  });
}

function normalizeContextReferences(
  value: unknown,
  source: string,
  availableReferences: readonly AvailableTaskContextReference[]
): TaskContextReference[] {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) throw invalidModelOutput();
  const types: readonly TaskContextReferenceType[] = ['CONVERSATION', 'TASK', 'FILE', 'DOCUMENT', 'OTHER'];
  return value.map((item) => {
    if (!isRecord(item) || !hasOnlyKeys(item, ['type', 'identifier', 'resolution', 'provenance', 'evidence'])) {
      throw invalidModelOutput();
    }
    const type = enumValue(item.type, types);
    if (!type
      || !(item.identifier === null || isBoundedString(item.identifier, 1, 128))
      || (item.resolution !== 'RESOLVED' && item.resolution !== 'UNRESOLVED')
      || !isProvenance(item.provenance)
      || !isBoundedString(item.evidence, 1, MAX_FIELD_CHARACTERS)
      || !containsEvidence(source, item.evidence)) throw invalidModelOutput();

    const resolved = item.resolution === 'RESOLVED' && isBoundedString(item.identifier, 1, 128)
      ? availableReferences.find((reference) => reference.type === type && reference.identifier === item.identifier)
      : undefined;
    return {
      type,
      identifier: resolved?.identifier ?? null,
      resolution: resolved ? 'RESOLVED' : 'UNRESOLVED',
      provenance: item.provenance,
      evidence: item.evidence
    };
  });
}

function normalizeOutcome(value: unknown, source: string): TaskUnderstandingOutcome {
  if (!isRecord(value) || !hasOnlyKeys(value, ['value', 'provenance', 'evidence'])) {
    throw invalidModelOutput();
  }
  const provenance = enumValue(value.provenance, ['EXPLICIT', 'INFERRED', 'UNKNOWN'] as const);
  if (!provenance
    || !(value.value === null || isBoundedString(value.value, 1, MAX_FIELD_CHARACTERS))
    || !(value.evidence === null || isBoundedString(value.evidence, 1, MAX_FIELD_CHARACTERS))) throw invalidModelOutput();
  if (value.provenance === 'EXPLICIT'
    && (!value.value || !value.evidence || !containsEvidence(source, value.value) || !containsEvidence(source, value.evidence))) {
    throw invalidModelOutput();
  }
  if (value.provenance === 'INFERRED' && (!value.value || !value.evidence || !containsEvidence(source, value.evidence))) {
    throw invalidModelOutput();
  }
  if (value.provenance === 'UNKNOWN' && value.value !== null) throw invalidModelOutput();
  return {
    value: value.value,
    provenance,
    evidence: value.evidence
  };
}

function normalizeQuestions(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_QUESTIONS
    || value.some((item) => !isBoundedString(item, 1, 300))) throw invalidModelOutput();
  const questions = value.filter((item): item is string => isBoundedString(item, 1, 300));
  if (questions.some((question) => /\b(?:passwords?|passphrases?|credentials?|secrets?|api[\s_-]*keys?|(?:access|refresh|auth|bearer)[\s_-]*tokens?|tokens?|private[\s_-]*keys?|system[\s_-]*prompts?|one[\s_-]*time[\s_-]*(?:codes?|passwords?)|otp|recovery[\s_-]*codes?|session[\s_-]*cookies?)\b/i.test(question))) {
    throw invalidModelOutput();
  }
  return uniqueStrings(questions);
}

function mergeSafetySignals(
  model: TaskUnderstandingResult,
  deterministic: TaskUnderstandingResult,
  input: TaskUnderstandingInput
): TaskUnderstandingResult {
  const contextReferences = mergeReferences(model.contextReferences, deterministic.contextReferences);
  const unresolvedReference = contextReferences.some((reference) => reference.resolution === 'UNRESOLVED');
  const sensitiveAction = identifySensitiveAction(input.content);
  const ambiguousIntent = model.intent === 'OTHER_UNKNOWN' || deterministic.intent === 'OTHER_UNKNOWN';
  const constraints = [...model.constraints, ...deterministic.constraints];
  const clarificationQuestions = [...model.clarificationQuestions, ...deterministic.clarificationQuestions];
  const warnings = [...model.warnings, ...deterministic.warnings];

  if (ambiguousIntent && !clarificationQuestions.some((question) => /clarify what you would like/i.test(question))) {
    clarificationQuestions.push('Could you clarify what you would like me to do?');
  }
  if (unresolvedReference && !clarificationQuestions.some((question) => /which file|which task|earlier result/i.test(question))) {
    clarificationQuestions.push('Which file, task, or earlier result are you referring to?');
  }
  if (sensitiveAction && !clarificationQuestions.some((question) => /exact action and target/i.test(question))) {
    clarificationQuestions.push('What exact action and target do you mean? A separate approval process is required before any sensitive operation.');
  }

  return {
    ...model,
    intent: ambiguousIntent ? 'OTHER_UNKNOWN' : model.intent,
    entities: mergeEntities(model.entities, deterministic.entities),
    constraints: mergeConstraints(constraints),
    contextReferences,
    suggestedCapability: ambiguousIntent ? 'UNKNOWN' : model.suggestedCapability,
    clarificationRequired: model.clarificationRequired || deterministic.clarificationRequired || ambiguousIntent || unresolvedReference || Boolean(sensitiveAction),
    clarificationQuestions: uniqueStrings(clarificationQuestions).slice(0, MAX_QUESTIONS),
    riskClassification: moreConservativeRisk(model.riskClassification, deterministic.riskClassification),
    confidence: null,
    understandingMethod: 'MODEL_ASSISTED',
    warnings: uniqueWarnings([...warnings, ...(ambiguousIntent ? ['AMBIGUOUS_REQUEST' as const] : [])])
  };
}

function mergeEntities(primary: TaskUnderstandingEntity[], deterministic: TaskUnderstandingEntity[]): TaskUnderstandingEntity[] {
  return uniqueBy([...primary, ...deterministic], (item) => `${item.name.toLowerCase()}:${item.value.toLowerCase()}`).slice(0, MAX_ITEMS);
}

function mergeConstraints(values: TaskUnderstandingConstraint[]): TaskUnderstandingConstraint[] {
  return uniqueBy(values, (item) =>
    `${item.type}:${item.value ?? ''}:${item.provenance}`).slice(0, MAX_ITEMS);
}

function mergeReferences(primary: TaskContextReference[], deterministic: TaskContextReference[]): TaskContextReference[] {
  const merged = uniqueBy([...primary, ...deterministic], (item) => `${item.type}:${item.evidence.toLowerCase()}`);
  return merged.map((reference) => reference.resolution === 'RESOLVED' && reference.identifier
    ? reference
    : { ...reference, identifier: null, resolution: 'UNRESOLVED' as const }).slice(0, MAX_ITEMS);
}

function moreConservativeRisk(left: TaskRiskClassification, right: TaskRiskClassification): TaskRiskClassification {
  if (left === 'UNKNOWN' || right === 'UNKNOWN') {
    const known = left === 'UNKNOWN' ? right : left;
    return known === 'HIGH' || known === 'CRITICAL' ? known : 'UNKNOWN';
  }
  const order: Record<TaskRiskClassification, number> = { UNKNOWN: 0, LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
  return order[left] >= order[right] ? left : right;
}

function uniqueWarnings(values: TaskUnderstandingWarning[]): TaskUnderstandingWarning[] {
  return [...new Set(values)];
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function uniqueBy<T>(values: T[], keyOf: (value: T) => string): T[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = keyOf(value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isReferenceType(value: unknown): value is TaskContextReferenceType {
  return value === 'CONVERSATION' || value === 'TASK' || value === 'FILE' || value === 'DOCUMENT' || value === 'OTHER';
}

function isBoundedString(value: unknown, minimum: number, maximum: number): value is string {
  return typeof value === 'string' && value.trim().length >= minimum && value.length <= maximum;
}

function isProvenance(value: unknown): value is 'EXPLICIT' | 'INFERRED' {
  return value === 'EXPLICIT' || value === 'INFERRED';
}

function containsEvidence(source: string, evidence: string): boolean {
  return source.toLowerCase().includes(evidence.toLowerCase());
}

function enumValue<const T extends readonly string[]>(value: unknown, allowed: T): T[number] | undefined {
  return typeof value === 'string' && allowed.includes(value) ? value : undefined;
}

function invalidModelOutput(): InvalidModelOutputError {
  return new InvalidModelOutputError('Task understanding provider returned invalid structured output.');
}

function isInvalidModelOutput(error: unknown): boolean {
  return error instanceof InvalidModelOutputError;
}

function isTimeout(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === 'LLM_TIMEOUT' || code === 'ORCHESTRATOR_TIMEOUT';
}
