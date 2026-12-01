import type { TaskIntentCategory } from '@aios/shared-types';
import { TASK_TYPES, type TaskType } from '../orchestrator/capability-router.js';

export const AGENT_CONTRACT_VERSION = '1.0' as const;

export const AGENT_STATUSES = ['DRAFT', 'VALIDATING', 'ACTIVE', 'DISABLED', 'DEPRECATED'] as const;
export type AgentStatus = typeof AGENT_STATUSES[number];

export const AGENT_CATEGORIES = ['SUPERVISOR', 'SPECIALIST', 'CRITIC'] as const;
export type AgentCategory = typeof AGENT_CATEGORIES[number];

export const AGENT_PERMISSION_IDENTIFIERS = Object.freeze([
  'conversation.read',
  'knowledge.read',
  'knowledge.write',
  'files.read',
  'files.write',
  'browser.read',
  'browser.interact',
  'terminal.execute',
  'workflow.execute',
  'agent.execute',
  'agent.activate'
] as const);
export type AgentPermission = typeof AGENT_PERMISSION_IDENTIFIERS[number];

export const AGENT_CAPABILITY_IDS = [
  'task.conversation',
  'task.text.generation',
  'task.text.analysis',
  'task.classification',
  'task.regression',
  'task.anomaly.detection',
  'task.image.classification',
  'task.clustering',
  'task.forecasting',
  'task.embedding.generation'
] as const;
export type AgentCapabilityId = typeof AGENT_CAPABILITY_IDS[number];
export type AgentOperation = Exclude<TaskType, 'UNKNOWN'>;

export const AGENT_EXECUTION_STATES = [
  'QUEUED',
  'VALIDATING',
  'AUTHORIZING',
  'RUNNING',
  'SUCCEEDED',
  'PARTIAL',
  'FAILED',
  'NEEDS_CLARIFICATION',
  'BLOCKED',
  'CANCELLED',
  'TIMED_OUT'
] as const;
export type AgentExecutionState = typeof AGENT_EXECUTION_STATES[number];

export const AGENT_OUTCOMES = [
  'SUCCEEDED',
  'PARTIAL',
  'FAILED',
  'NEEDS_CLARIFICATION',
  'BLOCKED',
  'CANCELLED'
] as const;
export type AgentOutcome = typeof AGENT_OUTCOMES[number];

export const AGENT_ERROR_CATEGORIES = [
  'VALIDATION',
  'AUTHORIZATION',
  'CAPABILITY',
  'RESOURCE',
  'TIMEOUT',
  'PROVIDER',
  'INTERNAL',
  'CANCELLED'
] as const;
export type AgentErrorCategory = typeof AGENT_ERROR_CATEGORIES[number];

export type AgentJsonValue = null | boolean | number | string | AgentJsonValue[] | { [key: string]: AgentJsonValue };

export interface AgentJsonSchema {
  type: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null';
  enum?: readonly AgentJsonValue[];
  properties?: Readonly<Record<string, AgentJsonSchema>>;
  required?: readonly string[];
  additionalProperties?: boolean;
  items?: AgentJsonSchema;
  maxLength?: number;
  maxItems?: number;
  maxProperties?: number;
  minimum?: number;
  maximum?: number;
}

export interface AgentCapabilityLimits {
  maxInputBytes: number;
  maxOutputBytes: number;
  timeoutMs: number;
}

export interface AgentCapability {
  capabilityId: AgentCapabilityId;
  operation: AgentOperation;
  inputSchema: AgentJsonSchema;
  outputSchema: AgentJsonSchema;
  requiredPermissions: readonly AgentPermission[];
  limits: AgentCapabilityLimits;
  contractVersion: typeof AGENT_CONTRACT_VERSION;
}

export interface AgentModelConfiguration {
  providerPreference?: readonly string[];
  modelPreference?: string;
  routingPolicyRef?: string;
  generation?: {
    temperature?: number;
    maxTokens?: number;
  };
  timeoutMs?: number;
  resourceBudgetRef?: string;
}

export interface AgentDefinition {
  agentId: string;
  name: string;
  description: string;
  version: string;
  category: AgentCategory;
  status: AgentStatus;
  owner: {
    scope: 'PLATFORM' | 'USER' | 'TENANT';
    ownerId?: string;
  };
  metadata?: Readonly<Record<string, AgentJsonValue>>;
  supportedTaskTypes: readonly AgentOperation[];
  supportedIntents: readonly TaskIntentCategory[];
  capabilities: readonly AgentCapability[];
  requestedPermissions: readonly AgentPermission[];
  dependencies: readonly string[];
  modelConfiguration?: AgentModelConfiguration;
  createdAt: string;
  updatedAt: string;
}

export interface AgentContextReference {
  type: 'CONVERSATION' | 'TASK' | 'FILE' | 'DOCUMENT' | 'BROWSER' | 'TERMINAL' | 'WORKFLOW' | 'AGENT' | 'OTHER';
  referenceId: string;
}

export interface AgentRequest {
  requestId: string;
  agentId: string;
  capabilityId: AgentCapabilityId;
  contractVersion: typeof AGENT_CONTRACT_VERSION;
  taskId?: string;
  correlationRef?: string;
  taskDescription: string;
  input: AgentJsonValue;
  contextReferences: readonly AgentContextReference[];
  deadline: string;
  resourceBudgetRef: string;
  authorizationContextRef: string;
}

export interface AgentError {
  code: string;
  category: AgentErrorCategory;
  retryable: boolean;
  userMessage: string;
  diagnosticRef: string;
}

export interface AgentResponse {
  requestId: string;
  agentId: string;
  contractVersion: typeof AGENT_CONTRACT_VERSION;
  status: AgentOutcome;
  result: AgentJsonValue;
  warnings: readonly string[];
  evidenceReferences: readonly AgentContextReference[];
  completedAt: string;
  durationMs: number;
  error?: AgentError;
}

export interface AgentAuthorizationService {
  authorize(
    agentId: string,
    requiredPermissions: readonly AgentPermission[],
    authorizationContextRef: string,
    resourceReferences?: readonly AgentContextReference[]
  ): boolean;
}

export interface AgentDefinitionActivationAuthorizer {
  authorizeActivation(definition: AgentDefinition): boolean;
}

export const AGENT_PLAN_STATUSES = ['DRAFT', 'VALIDATING', 'READY', 'REJECTED', 'CANCELLED'] as const;
export type AgentPlanStatus = typeof AGENT_PLAN_STATUSES[number];

export interface AgentPlanStep {
  stepId: string;
  agentId: string;
  capabilityId: AgentCapabilityId;
  dependsOn: readonly string[];
  input: AgentJsonValue;
  requiredPermissions: readonly AgentPermission[];
  resourceReferences?: readonly AgentContextReference[];
}

export interface AgentPlan {
  planId: string;
  taskId: string;
  contractVersion: typeof AGENT_CONTRACT_VERSION;
  objective: string;
  selectedAgents: readonly { agentId: string; version: string }[];
  steps: readonly AgentPlanStep[];
  requiredCapabilities: readonly AgentCapabilityId[];
  requiredPermissions: readonly AgentPermission[];
  expectedOutputs: readonly string[];
  validationRequirements: readonly string[];
  resourceEstimate?: {
    maxDurationMs: number;
    maxInputBytes: number;
    maxOutputBytes?: number;
    estimatedTokens?: number;
  };
  status: AgentPlanStatus;
}

export type AgentContractErrorCode =
  | 'AGENT_DEFINITION_INVALID'
  | 'AGENT_NOT_FOUND'
  | 'AGENT_DISABLED'
  | 'AGENT_CONTRACT_UNSUPPORTED'
  | 'AGENT_CAPABILITY_UNSUPPORTED'
  | 'AGENT_PERMISSION_DENIED'
  | 'AGENT_REQUEST_INVALID'
  | 'AGENT_RESPONSE_INVALID'
  | 'AGENT_PLAN_INVALID'
  | 'AGENT_PLAN_REJECTED'
  | 'AGENT_REGISTRATION_CONFLICT';

export class AgentContractError extends Error {
  constructor(readonly code: AgentContractErrorCode, message: string) {
    super(message);
    this.name = 'AgentContractError';
  }
}

const OPERATION_CAPABILITY: Readonly<Record<AgentOperation, AgentCapabilityId>> = {
  CONVERSATION: 'task.conversation',
  TEXT_GENERATION: 'task.text.generation',
  TEXT_ANALYSIS: 'task.text.analysis',
  CLASSIFICATION: 'task.classification',
  REGRESSION: 'task.regression',
  ANOMALY_DETECTION: 'task.anomaly.detection',
  IMAGE_CLASSIFICATION: 'task.image.classification',
  CLUSTERING: 'task.clustering',
  FORECASTING: 'task.forecasting',
  EMBEDDING_GENERATION: 'task.embedding.generation'
};

const INTENTS: readonly TaskIntentCategory[] = [
  'CONVERSATION', 'KNOWLEDGE', 'RESEARCH', 'CODING',
  'FILE_APPLICATION_OPERATIONS', 'DATA_ANALYSIS', 'WORKFLOW', 'OTHER_UNKNOWN'
];
const TASK_OPERATIONS = TASK_TYPES.filter((task): task is AgentOperation => task !== 'UNKNOWN');
const MAX_JSON_BYTES = 65_536;
const MAX_JSON_DEPTH = 16;
const MAX_JSON_NODES = 5_000;
const MAX_SCHEMA_DEPTH = 8;
const MAX_COLLECTION_ITEMS = 100;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const SENSITIVE_KEY = /(?:api[_-]?key|credential|password|secret|(?:access|refresh)[_-]?token)/i;
const SAFE_AGENT_ERROR_MESSAGES: Readonly<Record<AgentErrorCategory, string>> = {
  VALIDATION: 'The agent request could not be validated.',
  AUTHORIZATION: 'The agent is not authorized for this request.',
  CAPABILITY: 'The requested agent capability is unavailable.',
  RESOURCE: 'The request exceeds an available resource limit.',
  TIMEOUT: 'The agent request timed out.',
  PROVIDER: 'The requested provider is temporarily unavailable.',
  INTERNAL: 'The agent encountered an internal error.',
  CANCELLED: 'The agent request was cancelled.'
};

export function validateAgentDefinition(value: unknown): AgentDefinition {
  if (!isRecord(value)) invalidDefinition();
  assertKeys(value, [
    'agentId', 'name', 'description', 'version', 'category', 'status', 'owner',
    'metadata', 'supportedTaskTypes', 'supportedIntents', 'capabilities',
    'requestedPermissions', 'dependencies', 'modelConfiguration', 'createdAt', 'updatedAt'
  ], invalidDefinition);
  if (!isIdentifier(value.agentId) || !isString(value.name, 1, 120)
    || !isString(value.description, 1, 2_000) || typeof value.version !== 'string'
    || !SEMVER.test(value.version) || !oneOf(value.category, ['SUPERVISOR', 'SPECIALIST', 'CRITIC'])
    || !oneOf(value.status, AGENT_STATUSES) || !isIsoDate(value.createdAt) || !isIsoDate(value.updatedAt)) {
    invalidDefinition();
  }
  if (!isRecord(value.owner) || !oneOf(value.owner.scope, ['PLATFORM', 'USER', 'TENANT'])
    || (value.owner.ownerId !== undefined && !isIdentifier(value.owner.ownerId))
    || (value.owner.scope !== 'PLATFORM' && !isIdentifier(value.owner.ownerId))) invalidDefinition();
  if (value.metadata !== undefined) {
    if (!isRecord(value.metadata) || !isJsonValue(value.metadata) || serializedBytes(value.metadata) > 8_192
      || containsSensitiveKey(value.metadata)) invalidDefinition();
  }

  const taskTypes = validateUniqueValues(value.supportedTaskTypes, TASK_OPERATIONS, invalidDefinition);
  validateUniqueValues(value.supportedIntents, INTENTS, invalidDefinition);
  const permissions = validateUniqueValues(value.requestedPermissions, AGENT_PERMISSION_IDENTIFIERS, invalidDefinition);
  const dependencies = validateUniqueIdentifiers(value.dependencies, invalidDefinition);
  if (dependencies.includes(value.agentId)) invalidDefinition();
  if (!Array.isArray(value.capabilities) || value.capabilities.length === 0 || value.capabilities.length > 32) invalidDefinition();
  const capabilities = value.capabilities.map((capability) => validateCapability(capability));
  if (new Set(capabilities.map((capability) => capability.capabilityId)).size !== capabilities.length) invalidDefinition();
  const declaredPermissions = new Set(permissions);
  if (capabilities.some((capability) =>
    !taskTypes.includes(capability.operation) || capability.requiredPermissions.some((permission) => !declaredPermissions.has(permission)))) {
    invalidDefinition();
  }
  if (value.modelConfiguration !== undefined) validateModelConfiguration(value.modelConfiguration);

  return value as unknown as AgentDefinition;
}

export function validateAgentRequest(
  value: unknown,
  registry: AgentRegistryLookup,
  authorization: AgentAuthorizationService,
  now = Date.now()
): AgentRequest {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'requestId', 'agentId', 'capabilityId', 'contractVersion', 'taskId', 'correlationRef',
    'taskDescription', 'input', 'contextReferences', 'deadline', 'resourceBudgetRef', 'authorizationContextRef'
  ])) invalid('AGENT_REQUEST_INVALID', 'Agent request does not match the supported contract.');
  if (value.contractVersion !== AGENT_CONTRACT_VERSION) {
    invalid('AGENT_CONTRACT_UNSUPPORTED', 'Agent request contract version is not supported.');
  }
  if (!isIdentifier(value.requestId) || !isIdentifier(value.agentId)
    || !isCapabilityId(value.capabilityId)
    || (value.taskId !== undefined && !isIdentifier(value.taskId))
    || (value.correlationRef !== undefined && !isIdentifier(value.correlationRef))
    || (value.taskId === undefined && value.correlationRef === undefined)
    || !isString(value.taskDescription, 1, 10_000)
    || !isIdentifier(value.resourceBudgetRef) || !isIdentifier(value.authorizationContextRef)
    || !isIsoDate(value.deadline) || Date.parse(value.deadline) <= now
    || !isContextReferences(value.contextReferences)
    || !isJsonValue(value.input) || serializedBytes(value.input) > MAX_JSON_BYTES) {
    invalid('AGENT_REQUEST_INVALID', 'Agent request fields are invalid or exceed configured limits.');
  }

  const definition = registry.get(value.agentId);
  if (!definition) invalid('AGENT_NOT_FOUND', 'Agent is not registered.');
  if (definition.status !== 'ACTIVE') invalid('AGENT_DISABLED', 'Agent is not active.');
  const capability = definition.capabilities.find((item) => item.capabilityId === value.capabilityId);
  if (!capability) invalid('AGENT_CAPABILITY_UNSUPPORTED', 'Agent does not declare the requested capability.');
  if (Date.parse(value.deadline) - now > capability.limits.timeoutMs) {
    invalid('AGENT_REQUEST_INVALID', 'Agent request deadline exceeds the declared capability timeout.');
  }
  if (serializedBytes(value.input) > capability.limits.maxInputBytes || containsSensitiveKey(value.input)) {
    invalid('AGENT_REQUEST_INVALID', 'Agent input exceeds the declared limit or contains credential fields.');
  }
  validateAgainstSchema(value.input, capability.inputSchema, 'AGENT_REQUEST_INVALID');
  if (!authorization.authorize(
    definition.agentId,
    capability.requiredPermissions,
    value.authorizationContextRef,
    value.contextReferences as AgentContextReference[]
  )) {
    invalid('AGENT_PERMISSION_DENIED', 'Agent permissions are not authorized for this request.');
  }
  return value as unknown as AgentRequest;
}

export function validateAgentResponse(
  value: unknown,
  request: AgentRequest,
  registry: AgentRegistryLookup
): AgentResponse {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'requestId', 'agentId', 'contractVersion', 'status', 'result', 'warnings',
    'evidenceReferences', 'completedAt', 'durationMs', 'error'
  ])) invalid('AGENT_RESPONSE_INVALID', 'Agent response does not match the supported contract.');
  if (value.contractVersion !== AGENT_CONTRACT_VERSION) {
    invalid('AGENT_CONTRACT_UNSUPPORTED', 'Agent response contract version is not supported.');
  }
  if (value.requestId !== request.requestId || value.agentId !== request.agentId
    || !oneOf(value.status, AGENT_OUTCOMES) || !isJsonValue(value.result)
    || serializedBytes(value.result) > MAX_JSON_BYTES
    || !isWarningArray(value.warnings)
    || !isContextReferences(value.evidenceReferences)
    || !isIsoDate(value.completedAt) || !isSafeInteger(value.durationMs, 0, 86_400_000)
    || (value.error !== undefined && !isAgentError(value.error))) {
    invalid('AGENT_RESPONSE_INVALID', 'Agent response fields are invalid or exceed configured limits.');
  }
  const definition = registry.get(request.agentId);
  if (!definition || definition.status !== 'ACTIVE') {
    invalid('AGENT_DISABLED', 'Agent is no longer active.');
  }
  const capability = definition.capabilities.find((item) => item.capabilityId === request.capabilityId);
  if (!capability) invalid('AGENT_CAPABILITY_UNSUPPORTED', 'Agent does not declare the requested capability.');
  if (value.durationMs > capability.limits.timeoutMs || Date.parse(value.completedAt) > Date.parse(request.deadline)) {
    invalid('AGENT_RESPONSE_INVALID', 'Agent response exceeded the request deadline or capability timeout.');
  }
  if ((value.status === 'FAILED' || value.status === 'BLOCKED') && value.error === undefined) {
    invalid('AGENT_RESPONSE_INVALID', 'Failed and blocked agent responses require a safe error contract.');
  }
  if ((value.status === 'SUCCEEDED' || value.status === 'CANCELLED') && value.error !== undefined) {
    invalid('AGENT_RESPONSE_INVALID', 'This agent response status cannot include an error.');
  }
  if (serializedBytes(value.result) > capability.limits.maxOutputBytes) {
    invalid('AGENT_RESPONSE_INVALID', 'Agent response exceeds the declared output limit.');
  }
  validateAgainstSchema(value.result, capability.outputSchema, 'AGENT_RESPONSE_INVALID');
  return value as unknown as AgentResponse;
}

export function validateAgentError(value: unknown): AgentError {
  if (!isAgentError(value)) invalid('AGENT_RESPONSE_INVALID', 'Agent error does not match the supported contract.');
  return value;
}

export function validateAgentPlan(
  value: unknown,
  registry: AgentRegistryLookup,
  authorization: AgentAuthorizationService,
  authorizationContextRef: string
): AgentPlan {
  const plan = validateAgentPlanStructure(value, registry, authorizationContextRef);
  for (const step of plan.steps) {
    if (!authorization.authorize(
      step.agentId,
      step.requiredPermissions,
      authorizationContextRef,
      (step.resourceReferences ?? []) as AgentContextReference[]
    )) {
      invalid('AGENT_PERMISSION_DENIED', 'Plan permissions are not authorized.');
    }
  }
  return { ...plan, status: 'READY' };
}

export function validateAgentPlanStructure(
  value: unknown,
  registry: AgentRegistryLookup,
  authorizationContextRef: string
): AgentPlan {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'planId', 'taskId', 'contractVersion', 'objective', 'selectedAgents', 'steps',
    'requiredCapabilities', 'requiredPermissions', 'expectedOutputs', 'validationRequirements',
    'resourceEstimate', 'status'
  ])) invalid('AGENT_PLAN_INVALID', 'Agent plan does not match the supported contract.');
  if (value.status === 'REJECTED') invalid('AGENT_PLAN_REJECTED', 'Rejected plans cannot be made ready.');
  if (!isIdentifier(authorizationContextRef)) {
    invalid('AGENT_PLAN_INVALID', 'A trusted authorization context reference is required.');
  }
  if (value.contractVersion !== AGENT_CONTRACT_VERSION) {
    invalid('AGENT_CONTRACT_UNSUPPORTED', 'Agent plan contract version is not supported.');
  }
  if (!isIdentifier(value.planId) || !isIdentifier(value.taskId) || !isString(value.objective, 1, 2_000)
    || !oneOf(value.status, ['DRAFT', 'VALIDATING'])
    || !isStringArray(value.expectedOutputs, 50, 500)
    || !isStringArray(value.validationRequirements, 50, 500)
    || !Array.isArray(value.selectedAgents) || value.selectedAgents.length === 0 || value.selectedAgents.length > 32
    || !Array.isArray(value.steps) || value.steps.length === 0 || value.steps.length > 100) {
    invalid('AGENT_PLAN_INVALID', 'Agent plan fields are invalid or exceed configured limits.');
  }
  validateResourceEstimate(value.resourceEstimate);
  const selected = new Map<string, string>();
  for (const reference of value.selectedAgents) {
    if (!isRecord(reference) || !hasOnlyKeys(reference, ['agentId', 'version'])
      || !isIdentifier(reference.agentId) || typeof reference.version !== 'string' || !SEMVER.test(reference.version)
      || selected.has(reference.agentId)) invalid('AGENT_PLAN_INVALID', 'Plan agent references are invalid or duplicated.');
    selected.set(reference.agentId, reference.version);
    const definition = registry.get(reference.agentId);
    if (!definition) invalid('AGENT_NOT_FOUND', 'Plan references an unknown agent.');
    if (definition.status !== 'ACTIVE') invalid('AGENT_DISABLED', 'Plan references an inactive agent.');
    if (definition.version !== reference.version) invalid('AGENT_PLAN_INVALID', 'Plan agent version is not compatible with the registry.');
  }

  const stepIds = new Set<string>();
  const declaredCapabilities = new Set<AgentCapabilityId>();
  const permissions = new Set<AgentPermission>();
  const steps: AgentPlanStep[] = [];
  for (const rawStep of value.steps) {
    if (!isRecord(rawStep) || !hasOnlyKeys(rawStep, [
      'stepId', 'agentId', 'capabilityId', 'dependsOn', 'input', 'requiredPermissions', 'resourceReferences'
    ])
      || !isIdentifier(rawStep.stepId) || stepIds.has(rawStep.stepId)
      || !isIdentifier(rawStep.agentId) || !isCapabilityId(rawStep.capabilityId)
      || !isStringArray(rawStep.dependsOn, 100, 128)
      || !isJsonValue(rawStep.input) || serializedBytes(rawStep.input) > MAX_JSON_BYTES) {
      invalid('AGENT_PLAN_INVALID', 'Plan steps are invalid or exceed configured limits.');
    }
    if (rawStep.resourceReferences !== undefined && !isContextReferences(rawStep.resourceReferences)) {
      invalid('AGENT_PLAN_INVALID', 'Plan step resource references are invalid.');
    }
    stepIds.add(rawStep.stepId);
    if (!selected.has(rawStep.agentId)) invalid('AGENT_PLAN_INVALID', 'Plan step agent is not in the selected-agent set.');
    const definition = registry.get(rawStep.agentId);
    if (!definition || definition.status !== 'ACTIVE') invalid('AGENT_DISABLED', 'Plan step agent is not active.');
    const capability = definition.capabilities.find((item) => item.capabilityId === rawStep.capabilityId);
    if (!capability) invalid('AGENT_CAPABILITY_UNSUPPORTED', 'Plan step capability is not declared by its agent.');
    const stepPermissions = validateUniqueValues(rawStep.requiredPermissions, AGENT_PERMISSION_IDENTIFIERS, () =>
      invalid('AGENT_PLAN_INVALID', 'Plan step permissions are invalid.'));
    if (!sameSet(stepPermissions, capability.requiredPermissions)
      || stepPermissions.some((permission) => !definition.requestedPermissions.includes(permission))) {
      invalid('AGENT_PERMISSION_DENIED', 'Plan step permissions differ from the trusted capability declaration.');
    }
    validateAgainstSchema(rawStep.input, capability.inputSchema, 'AGENT_PLAN_INVALID');
    if (serializedBytes(rawStep.input) > capability.limits.maxInputBytes || containsSensitiveKey(rawStep.input)) {
      invalid('AGENT_PLAN_INVALID', 'Plan step input exceeds the declared limit or contains credential fields.');
    }
    capability.requiredPermissions.forEach((permission) => permissions.add(permission));
    declaredCapabilities.add(capability.capabilityId);
    steps.push(rawStep as unknown as AgentPlanStep);
  }
  for (const selectedAgentId of selected.keys()) {
    if (!steps.some((step) => step.agentId === selectedAgentId)) {
      invalid('AGENT_PLAN_INVALID', 'Every selected agent must have at least one plan step.');
    }
  }
  validateDependencies(steps, stepIds);

  const requiredCapabilities = validateUniqueValues(value.requiredCapabilities, AGENT_CAPABILITY_IDS, () =>
    invalid('AGENT_PLAN_INVALID', 'Plan capabilities are invalid.'));
  const requiredPermissions = validateUniqueValues(value.requiredPermissions, AGENT_PERMISSION_IDENTIFIERS, () =>
    invalid('AGENT_PLAN_INVALID', 'Plan permissions are invalid.'));
  if (!sameSet(requiredCapabilities, [...declaredCapabilities]) || !sameSet(requiredPermissions, [...permissions])) {
    invalid('AGENT_PLAN_INVALID', 'Plan-level capabilities and permissions must exactly match its steps.');
  }
  return { ...value, status: 'VALIDATING' } as unknown as AgentPlan;
}

export function updateAgentPlanStatus(plan: AgentPlan, status: AgentPlanStatus): AgentPlan {
  const transitions: Readonly<Record<AgentPlanStatus, readonly AgentPlanStatus[]>> = {
    DRAFT: ['VALIDATING', 'CANCELLED'],
    VALIDATING: ['REJECTED', 'CANCELLED'],
    READY: ['CANCELLED'],
    REJECTED: [],
    CANCELLED: []
  };
  if (!oneOf(plan.status, AGENT_PLAN_STATUSES) || !oneOf(status, AGENT_PLAN_STATUSES)
    || !transitions[plan.status].includes(status)) {
    invalid('AGENT_PLAN_INVALID', `Invalid agent plan status transition: ${plan.status} -> ${status}.`);
  }
  return { ...plan, status };
}

export interface AgentRegistryLookup {
  get(agentId: string): AgentDefinition | undefined;
}

function validateCapability(value: unknown): AgentCapability {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'capabilityId', 'operation', 'inputSchema', 'outputSchema', 'requiredPermissions', 'limits', 'contractVersion'
  ]) || !isCapabilityId(value.capabilityId)
    || !isOperation(value.operation) || OPERATION_CAPABILITY[value.operation] !== value.capabilityId
    || value.contractVersion !== AGENT_CONTRACT_VERSION
    || !isRecord(value.limits) || !hasOnlyKeys(value.limits, ['maxInputBytes', 'maxOutputBytes', 'timeoutMs'])
    || !isSafeInteger(value.limits.maxInputBytes, 1, MAX_JSON_BYTES)
    || !isSafeInteger(value.limits.maxOutputBytes, 1, MAX_JSON_BYTES)
    || !isSafeInteger(value.limits.timeoutMs, 1, 120_000)) invalidDefinition();
  const requiredPermissions = validateUniqueValues(value.requiredPermissions, AGENT_PERMISSION_IDENTIFIERS, invalidDefinition);
  validateSchema(value.inputSchema);
  validateSchema(value.outputSchema);
  return value as unknown as AgentCapability;
}

function validateModelConfiguration(value: unknown): void {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'providerPreference', 'modelPreference', 'routingPolicyRef', 'generation', 'timeoutMs', 'resourceBudgetRef'
  ])) invalidDefinition();
  if (value.providerPreference !== undefined && !isStringArray(value.providerPreference, 10, 128)) invalidDefinition();
  for (const key of ['modelPreference', 'routingPolicyRef', 'resourceBudgetRef'] as const) {
    if (value[key] !== undefined && !isIdentifier(value[key])) invalidDefinition();
  }
  if (value.timeoutMs !== undefined && !isSafeInteger(value.timeoutMs, 1, 120_000)) invalidDefinition();
  if (value.generation !== undefined) {
    const generation = value.generation;
    if (!isRecord(generation) || !hasOnlyKeys(generation, ['temperature', 'maxTokens'])
      || (generation.temperature !== undefined
        && (typeof generation.temperature !== 'number' || !Number.isFinite(generation.temperature)
          || generation.temperature < 0 || generation.temperature > 2))
      || (generation.maxTokens !== undefined && !isSafeInteger(generation.maxTokens, 1, 100_000))) invalidDefinition();
  }
}

function validateSchema(value: unknown, depth = 0): asserts value is AgentJsonSchema {
  if (depth > MAX_SCHEMA_DEPTH || !isRecord(value) || !oneOf(value.type, [
    'object', 'array', 'string', 'number', 'integer', 'boolean', 'null'
  ])) invalidDefinition();
  if (!hasOnlyKeys(value, [
    'type', 'enum', 'properties', 'required', 'additionalProperties', 'items',
    'maxLength', 'maxItems', 'maxProperties', 'minimum', 'maximum'
  ])) invalidDefinition();
  if (value.enum !== undefined
    && (!Array.isArray(value.enum) || value.enum.length === 0 || value.enum.length > 50
      || value.enum.some((item) => !isJsonValue(item) || serializedBytes(item) > 1_024))) invalidDefinition();
  if (value.type === 'object') {
    if (value.properties !== undefined) {
      if (!isRecord(value.properties) || Object.keys(value.properties).length > MAX_COLLECTION_ITEMS) invalidDefinition();
      for (const schema of Object.values(value.properties)) validateSchema(schema, depth + 1);
    }
    if (value.required !== undefined
      && (!Array.isArray(value.required) || value.required.some((item) => !isIdentifier(item))
        || new Set(value.required).size !== value.required.length
        || value.required.some((item) => !isRecord(value.properties) || !Object.hasOwn(value.properties, item)))) invalidDefinition();
    if (value.additionalProperties !== undefined && typeof value.additionalProperties !== 'boolean') invalidDefinition();
    if (value.maxProperties !== undefined && !isSafeInteger(value.maxProperties, 0, MAX_COLLECTION_ITEMS)) invalidDefinition();
  } else if (value.type === 'array') {
    if (!value.items) invalidDefinition();
    validateSchema(value.items, depth + 1);
    if (value.maxItems !== undefined && !isSafeInteger(value.maxItems, 0, MAX_COLLECTION_ITEMS)) invalidDefinition();
  } else if (value.type === 'string') {
    if (value.maxLength !== undefined && !isSafeInteger(value.maxLength, 0, MAX_JSON_BYTES)) invalidDefinition();
  } else if (value.type === 'number' || value.type === 'integer') {
    if ((value.minimum !== undefined && (typeof value.minimum !== 'number' || !Number.isFinite(value.minimum)))
      || (value.maximum !== undefined && (typeof value.maximum !== 'number' || !Number.isFinite(value.maximum)))
      || (value.minimum !== undefined && value.maximum !== undefined && value.minimum > value.maximum)) invalidDefinition();
  } else if (value.maxItems !== undefined || value.maxLength !== undefined || value.maxProperties !== undefined
    || value.minimum !== undefined || value.maximum !== undefined || value.items !== undefined
    || value.properties !== undefined || value.required !== undefined || value.additionalProperties !== undefined) {
    invalidDefinition();
  }
}

function validateAgainstSchema(value: unknown, schema: AgentJsonSchema, code: AgentContractErrorCode): void {
  validateValue(value, schema, code, 0);
}

function validateValue(value: unknown, schema: AgentJsonSchema, code: AgentContractErrorCode, depth: number): void {
  const matches = schema.type === 'object' ? isRecord(value)
    : schema.type === 'array' ? Array.isArray(value)
      : schema.type === 'null' ? value === null
        : schema.type === 'integer' ? typeof value === 'number' && Number.isSafeInteger(value)
          : typeof value === schema.type;
  if (!matches || depth > MAX_SCHEMA_DEPTH) invalid(code, 'Structured value does not match the declared capability schema.');
  if (schema.enum && !schema.enum.some((item) => deepEqual(item, value))) {
    invalid(code, 'Structured value does not match the declared capability schema.');
  }
  if (schema.type === 'object') {
    const object = value as Record<string, unknown>;
    const properties = schema.properties ?? {};
    if (Object.keys(object).length > (schema.maxProperties ?? MAX_COLLECTION_ITEMS)
      || Object.keys(object).some((key) => schema.additionalProperties === false && !Object.hasOwn(properties, key))
      || (schema.required ?? []).some((key) => !Object.hasOwn(object, key))) {
      invalid(code, 'Structured value does not match the declared capability schema.');
    }
    for (const [key, childSchema] of Object.entries(properties)) {
      if (Object.hasOwn(object, key)) validateValue(object[key], childSchema, code, depth + 1);
    }
  } else if (schema.type === 'array') {
    const array = value as unknown[];
    if (array.length > (schema.maxItems ?? MAX_COLLECTION_ITEMS)) {
      invalid(code, 'Structured value does not match the declared capability schema.');
    }
    array.forEach((item) => validateValue(item, schema.items as AgentJsonSchema, code, depth + 1));
  } else if (schema.type === 'string' && (value as string).length > (schema.maxLength ?? MAX_JSON_BYTES)) {
    invalid(code, 'Structured value does not match the declared capability schema.');
  } else if ((schema.type === 'number' || schema.type === 'integer')
    && ((schema.minimum !== undefined && (value as number) < schema.minimum)
      || (schema.maximum !== undefined && (value as number) > schema.maximum))) {
    invalid(code, 'Structured value does not match the declared capability schema.');
  }
}

function validateDependencies(steps: readonly AgentPlanStep[], stepIds: ReadonlySet<string>): void {
  const graph = new Map(steps.map((step) => [step.stepId, step.dependsOn]));
  for (const step of steps) {
    if (new Set(step.dependsOn).size !== step.dependsOn.length
      || step.dependsOn.some((dependency) => !stepIds.has(dependency) || dependency === step.stepId)) {
      invalid('AGENT_PLAN_INVALID', 'Plan step dependencies are missing, duplicated, or self-referential.');
    }
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (stepId: string): void => {
    if (visiting.has(stepId)) invalid('AGENT_PLAN_INVALID', 'Plan dependencies contain a cycle.');
    if (visited.has(stepId)) return;
    visiting.add(stepId);
    for (const dependency of graph.get(stepId) ?? []) visit(dependency);
    visiting.delete(stepId);
    visited.add(stepId);
  };
  for (const stepId of graph.keys()) visit(stepId);
}

function validateResourceEstimate(value: unknown): void {
  if (value === undefined) return;
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'maxDurationMs', 'maxInputBytes', 'maxOutputBytes', 'estimatedTokens'
  ])
    || !isSafeInteger(value.maxDurationMs, 1, 600_000)
    || !isSafeInteger(value.maxInputBytes, 1, MAX_JSON_BYTES)
    || (value.maxOutputBytes !== undefined && !isSafeInteger(value.maxOutputBytes, 1, MAX_JSON_BYTES))
    || (value.estimatedTokens !== undefined && !isSafeInteger(value.estimatedTokens, 1, 1_000_000))) {
    invalid('AGENT_PLAN_INVALID', 'Plan resource estimate is invalid.');
  }
}

function validateUniqueIdentifiers(value: unknown, fail: () => never): string[] {
  if (!Array.isArray(value) || value.length > MAX_COLLECTION_ITEMS
    || value.some((item) => !isIdentifier(item)) || new Set(value).size !== value.length) fail();
  return value as string[];
}

function validateUniqueValues<const T extends readonly string[]>(
  value: unknown,
  allowed: T,
  fail: () => never
): T[number][] {
  if (!Array.isArray(value) || value.length > MAX_COLLECTION_ITEMS
    || value.some((item) => !allowed.includes(item as T[number])) || new Set(value).size !== value.length) fail();
  return value as T[number][];
}

function isAgentError(value: unknown): value is AgentError {
  return isRecord(value) && hasOnlyKeys(value, ['code', 'category', 'retryable', 'userMessage', 'diagnosticRef'])
    && typeof value.code === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(value.code)
    && oneOf(value.category, AGENT_ERROR_CATEGORIES) && typeof value.retryable === 'boolean'
    && value.userMessage === SAFE_AGENT_ERROR_MESSAGES[value.category]
    && isIdentifier(value.diagnosticRef);
}

function isContextReferences(value: unknown): value is AgentContextReference[] {
  return Array.isArray(value) && value.length <= 20 && value.every((reference) =>
    isRecord(reference) && hasOnlyKeys(reference, ['type', 'referenceId'])
    && oneOf(reference.type, ['CONVERSATION', 'TASK', 'FILE', 'DOCUMENT', 'BROWSER', 'TERMINAL', 'WORKFLOW', 'AGENT', 'OTHER'])
    && isIdentifier(reference.referenceId));
}

function isStringArray(value: unknown, maxItems: number, maxCharacters: number): value is string[] {
  return Array.isArray(value) && value.length <= maxItems
    && value.every((item) => isString(item, 1, maxCharacters));
}

function isWarningArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 50
    && value.every((item) => typeof item === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(item));
}

function isJsonValue(value: unknown, depth = 0, budget = { nodes: 0 }): value is AgentJsonValue {
  budget.nodes += 1;
  if (depth > MAX_JSON_DEPTH || budget.nodes > MAX_JSON_NODES) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'string') return value.length <= MAX_JSON_BYTES;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= MAX_COLLECTION_ITEMS
    && value.every((item) => isJsonValue(item, depth + 1, budget));
  if (!isRecord(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= MAX_COLLECTION_ITEMS
    && entries.every(([key, item]) => isString(key, 1, 256) && isJsonValue(item, depth + 1, budget));
}

function containsSensitiveKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsSensitiveKey);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, item]) => SENSITIVE_KEY.test(key) || containsSensitiveKey(item));
}

function serializedBytes(value: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(value), 'utf8');
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

function deepEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function sameSet(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((item) => right.includes(item));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function assertKeys(value: Record<string, unknown>, keys: readonly string[], fail: () => never): void {
  if (!hasOnlyKeys(value, keys)) fail();
}

function isString(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.length <= max;
}

function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && IDENTIFIER.test(value);
}

function isCapabilityId(value: unknown): value is AgentCapabilityId {
  return (AGENT_CAPABILITY_IDS as readonly unknown[]).includes(value);
}

function isOperation(value: unknown): value is AgentOperation {
  return (TASK_OPERATIONS as readonly unknown[]).includes(value);
}

function isSafeInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if (!match) return false;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return false;
  const date = new Date(timestamp);
  return date.getUTCFullYear() === Number(match[1])
    && date.getUTCMonth() + 1 === Number(match[2])
    && date.getUTCDate() === Number(match[3])
    && date.getUTCHours() === Number(match[4])
    && date.getUTCMinutes() === Number(match[5])
    && date.getUTCSeconds() === Number(match[6])
    && date.getUTCMilliseconds() === Number((match[7] ?? '').padEnd(3, '0') || 0);
}

function oneOf<const T extends readonly string[]>(value: unknown, values: T): value is T[number] {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function invalidDefinition(): never {
  invalid('AGENT_DEFINITION_INVALID', 'Agent definition is invalid.');
}

function invalid(code: AgentContractErrorCode, message: string): never {
  throw new AgentContractError(code, message);
}
