import { createHash } from 'node:crypto';
import {
  AGENT_CAPABILITY_IDS,
  type AgentCapabilityId,
  type AgentContextReference,
  type AgentJsonValue,
  type AgentPlan
} from '../agents/agent.contract.js';
import type {
  AuthorizationOutcome,
  AuthorizationReasonCode
} from '../authorization/authorization.service.js';

export const SUPERVISOR_PLANNING_SCHEMA_VERSION = '1.0' as const;
export const SUPERVISOR_PLANNING_PLAN_VERSION = '1.0' as const;
export const MAX_SPECIALIST_STEPS = 8;
export const MAX_DELEGATION_DEPTH = 1;
export const MAX_PLANNING_DURATION_MS = 120_000;
export const MAX_PLANNING_INPUT_BYTES = 32_768;
export const MAX_PLANNING_OUTPUT_BYTES = 32_768;
export const MAX_SPECIALIST_OUTPUT_HANDOFFS = 32;
export const SPECIALIST_FAILURE_BEHAVIOR = 'STOP_REMAINING_STEPS_ON_FAILURE' as const;

export const SUPERVISOR_PLANNING_STATUSES = [
  'VALIDATING',
  'READY_FOR_LATER_EXECUTION',
  'APPROVAL_REQUIRED',
  'NEEDS_CLARIFICATION',
  'REJECTED',
  'INDETERMINATE'
] as const;
export type SupervisorPlanningStatus = typeof SUPERVISOR_PLANNING_STATUSES[number];

export const SUPERVISOR_PLANNING_TRANSITIONS: Readonly<
Record<'DRAFT' | 'VALIDATING', readonly SupervisorPlanningStatus[]>
> = Object.freeze({
  DRAFT: ['VALIDATING'],
  VALIDATING: [
    'READY_FOR_LATER_EXECUTION',
    'APPROVAL_REQUIRED',
    'NEEDS_CLARIFICATION',
    'REJECTED',
    'INDETERMINATE'
  ]
});

export type PlanningResourceReference = Pick<AgentContextReference, 'referenceId'>
  & { type: 'CONVERSATION' | 'TASK' | 'DOCUMENT' };

export type SupervisorObjective =
  | { kind: 'BOUNDED_TEXT'; text: string }
  | { kind: 'RESOURCE'; reference: PlanningResourceReference };

export interface SpecialistTaskDefinition {
  taskId: string;
  description: string;
  capabilityId?: AgentCapabilityId;
  dependsOn: readonly string[];
  input: AgentJsonValue;
  resourceReferences: readonly PlanningResourceReference[];
  expectedOutput: string;
}

export interface TaskDependency {
  taskId: string;
  dependsOnTaskId: string;
}

export interface SpecialistOutputHandoff {
  fromTaskId: string;
  outputKey: string;
  toTaskId: string;
  inputKey: string;
}

export interface SupervisorPlanningConstraints {
  maxSpecialistSteps: number;
  maxDelegationDepth: typeof MAX_DELEGATION_DEPTH;
  maxDurationMs: number;
  maxInputBytes: number;
  maxOutputBytes: number;
}

export interface SupervisorPlanningRequest {
  schemaVersion: typeof SUPERVISOR_PLANNING_SCHEMA_VERSION;
  requestId: string;
  idempotencyReference: string;
  objective: SupervisorObjective;
  specialistTasks: readonly SpecialistTaskDefinition[];
  outputHandoffs?: readonly SpecialistOutputHandoff[];
  permittedCapabilityIds: readonly AgentCapabilityId[];
  conversationReference?: string;
  taskReference?: string;
  deadline: string;
  constraints: SupervisorPlanningConstraints;
}

export type SupervisorPlanningRequestErrorCode =
  | 'SUPERVISOR_PLANNING_SCHEMA_UNSUPPORTED'
  | 'SUPERVISOR_PLANNING_REQUEST_INVALID'
  | 'SUPERVISOR_PLANNING_LIMIT_EXCEEDED'
  | 'SUPERVISOR_PLANNING_DEPENDENCY_INVALID';

export class SupervisorPlanningRequestError extends Error {
  constructor(readonly code: SupervisorPlanningRequestErrorCode) {
    super(code);
    this.name = 'SupervisorPlanningRequestError';
  }
}

export type SupervisorPlanningIssueCode =
  | 'PLANNING_IDENTITY_UNAVAILABLE'
  | 'PLANNING_RESOURCE_UNAVAILABLE'
  | 'PLANNING_CATALOG_UNAVAILABLE'
  | 'PLANNING_OBJECTIVE_NOT_OWNED'
  | 'PLANNING_RESOURCE_NOT_OWNED'
  | 'PLANNING_NEEDS_CLARIFICATION'
  | 'PLANNING_NO_SUITABLE_SPECIALIST'
  | 'PLANNING_CAPABILITY_UNAVAILABLE'
  | 'PLANNING_CATALOG_CHANGED'
  | 'PLANNING_AUTHORIZATION_DENIED'
  | 'PLANNING_AUTHORIZATION_INDETERMINATE'
  | 'PLANNING_APPROVAL_REQUIRED'
  | 'PLANNING_BUDGET_EXCEEDED'
  | 'PLANNING_DEADLINE_EXCEEDED'
  | 'PLANNING_PLAN_INVALID'
  | 'PLANNING_HANDOFF_INVALID';

export interface SupervisorPlanningIssue {
  code: SupervisorPlanningIssueCode;
  taskId?: string;
}

export interface SpecialistAssignment {
  taskId: string;
  stepId: string;
  agentId: string;
  agentVersion: string;
  capabilityId: AgentCapabilityId;
  adapterType: 'DETERMINISTIC_TEST';
  expectedOutput: string;
  failureBehavior: typeof SPECIALIST_FAILURE_BEHAVIOR;
  resourceBudget: {
    inputBytes: number;
    maxInputBytes: number;
    maxOutputBytes: number;
    maxDurationMs: number;
  };
  dependsOn: readonly string[];
  requiredPermissions: readonly string[];
  authorization: {
    outcome: AuthorizationOutcome;
    decisionReference: string | null;
    reasonCodes: readonly AuthorizationReasonCode[];
  };
}

export interface PlanValidationResult {
  structurallyValid: boolean;
  authorizationEvaluated: boolean;
  readyForLaterExecution: boolean;
}

export interface SupervisorPlanningResult {
  schemaVersion: typeof SUPERVISOR_PLANNING_SCHEMA_VERSION;
  planVersion: typeof SUPERVISOR_PLANNING_PLAN_VERSION;
  planId: string;
  requestId: string;
  principalReference: string | null;
  status: SupervisorPlanningStatus;
  plan: AgentPlan | null;
  assignments: readonly SpecialistAssignment[];
  dependencies: readonly TaskDependency[];
  outputHandoffs: readonly SpecialistOutputHandoff[];
  validation: PlanValidationResult;
  issues: readonly SupervisorPlanningIssue[];
  clarificationQuestions: readonly string[];
  createdAt: string;
}

export interface SupervisorPlannerInput {
  objective: SupervisorObjective;
  specialistTasks: readonly SpecialistTaskDefinition[];
  permittedCapabilityIds: readonly AgentCapabilityId[];
}

export interface SupervisorPlanningStrategy {
  decompose(input: SupervisorPlannerInput): readonly SpecialistTaskDefinition[];
}

export class DeterministicSupervisorPlanningStrategy implements SupervisorPlanningStrategy {
  decompose(input: SupervisorPlannerInput): readonly SpecialistTaskDefinition[] {
    return structuredClone(input.specialistTasks);
  }
}

export function parseSupervisorPlanningRequest(value: unknown): SupervisorPlanningRequest {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'schemaVersion', 'requestId', 'idempotencyReference', 'objective', 'specialistTasks',
    'outputHandoffs', 'permittedCapabilityIds', 'conversationReference', 'taskReference', 'deadline', 'constraints'
  ])) invalid('SUPERVISOR_PLANNING_REQUEST_INVALID');
  if (value.schemaVersion !== SUPERVISOR_PLANNING_SCHEMA_VERSION) {
    invalid('SUPERVISOR_PLANNING_SCHEMA_UNSUPPORTED');
  }
  if (!isIdentifier(value.requestId)
    || !isString(value.idempotencyReference, 8, 128)
    || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value.idempotencyReference)
    || !isObjective(value.objective)
    || !isStringArray(value.permittedCapabilityIds, 1, AGENT_CAPABILITY_IDS.length, AGENT_CAPABILITY_IDS)
    || (value.conversationReference !== undefined && !isIdentifier(value.conversationReference))
    || (value.taskReference !== undefined && !isIdentifier(value.taskReference))
    || !isUtcDate(value.deadline)
    || !isConstraints(value.constraints)
    || !Array.isArray(value.specialistTasks)
    || value.specialistTasks.length < 1
    || value.specialistTasks.length > MAX_SPECIALIST_STEPS
    || value.specialistTasks.length > value.constraints.maxSpecialistSteps) {
    invalid('SUPERVISOR_PLANNING_REQUEST_INVALID');
  }
  if (serializedBytes(value) > 96_000) invalid('SUPERVISOR_PLANNING_LIMIT_EXCEEDED');

  const taskIds = new Set<string>();
  const tasks = value.specialistTasks;
  for (const task of tasks) {
    if (!isRecord(task) || !hasOnlyKeys(task, [
      'taskId', 'description', 'capabilityId', 'dependsOn', 'input', 'resourceReferences', 'expectedOutput'
    ])
      || !isIdentifier(task.taskId) || taskIds.has(task.taskId)
      || !isString(task.description, 1, 1_000)
      || (task.capabilityId !== undefined && !isOneOf(task.capabilityId, AGENT_CAPABILITY_IDS))
      || !isStringArray(task.dependsOn, 0, MAX_SPECIALIST_STEPS, undefined, 128)
      || !isPlanningJson(task.input)
      || serializedBytes(task.input) > MAX_PLANNING_INPUT_BYTES
      || !isPlanningResourceReferences(task.resourceReferences)
      || !isString(task.expectedOutput, 1, 500)) {
      invalid('SUPERVISOR_PLANNING_REQUEST_INVALID');
    }
    if (task.capabilityId !== undefined && !value.permittedCapabilityIds.includes(task.capabilityId)) {
      invalid('SUPERVISOR_PLANNING_REQUEST_INVALID');
    }
    taskIds.add(task.taskId);
  }
  assertDependencies(tasks as readonly Record<string, unknown>[], taskIds);
  const taskById = new Map((tasks as readonly SpecialistTaskDefinition[]).map((task) => [task.taskId, task]));
  const outputHandoffs = value.outputHandoffs ?? [];
  if (!Array.isArray(outputHandoffs) || outputHandoffs.length > MAX_SPECIALIST_OUTPUT_HANDOFFS) {
    invalid('SUPERVISOR_PLANNING_LIMIT_EXCEEDED');
  }
  const targets = new Set<string>();
  for (const rawHandoff of outputHandoffs) {
    if (!isRecord(rawHandoff) || !hasOnlyKeys(rawHandoff, [
      'fromTaskId', 'outputKey', 'toTaskId', 'inputKey'
    ]) || !isIdentifier(rawHandoff.fromTaskId) || !isIdentifier(rawHandoff.toTaskId)
      || rawHandoff.fromTaskId === rawHandoff.toTaskId
      || !isSafeHandoffKey(rawHandoff.outputKey) || !isSafeHandoffKey(rawHandoff.inputKey)) {
      invalid('SUPERVISOR_PLANNING_REQUEST_INVALID');
    }
    const source = taskById.get(rawHandoff.fromTaskId);
    const target = taskById.get(rawHandoff.toTaskId);
    const targetInput = isRecord(target?.input) ? target.input : null;
    const targetKey = `${rawHandoff.toTaskId}:${rawHandoff.inputKey}`;
    if (!source || !target || !target.dependsOn.includes(source.taskId)
      || !targetInput || Object.hasOwn(targetInput, rawHandoff.inputKey)
      || targets.has(targetKey)) {
      invalid('SUPERVISOR_PLANNING_DEPENDENCY_INVALID');
    }
    targets.add(targetKey);
  }

  const allResources = [
    ...(value.objective.kind === 'RESOURCE' ? [value.objective.reference] : []),
    ...(value.conversationReference
      ? [{ type: 'CONVERSATION' as const, referenceId: value.conversationReference }]
      : []),
    ...(value.taskReference ? [{ type: 'TASK' as const, referenceId: value.taskReference }] : []),
    ...tasks.flatMap((task) => task.resourceReferences)
  ];
  if (new Set(allResources.map((reference) => `${reference.type}:${reference.referenceId}`)).size > 20) {
    invalid('SUPERVISOR_PLANNING_LIMIT_EXCEEDED');
  }
  const aggregateInputBytes = tasks.reduce((total, task) =>
    total + serializedBytes(isRecord(task) ? task.input : null), 0);
  if (aggregateInputBytes > value.constraints.maxInputBytes) {
    invalid('SUPERVISOR_PLANNING_LIMIT_EXCEEDED');
  }
  return {
    ...value,
    outputHandoffs: [...outputHandoffs].sort((left, right) =>
      left.fromTaskId.localeCompare(right.fromTaskId)
      || left.outputKey.localeCompare(right.outputKey)
      || left.toTaskId.localeCompare(right.toTaskId)
      || left.inputKey.localeCompare(right.inputKey))
  } as unknown as SupervisorPlanningRequest;
}

function isSafeHandoffKey(value: unknown): value is string {
  return isIdentifier(value) && !/(?:password|passwd|secret|token|credential|api.?key|private.?key|authorization)/i.test(value);
}

export function topologicallyOrderSpecialistTasks(
  tasks: readonly SpecialistTaskDefinition[]
): readonly SpecialistTaskDefinition[] {
  const byId = new Map(tasks.map((task) => [task.taskId, task]));
  const remaining = new Set(byId.keys());
  const ordered: SpecialistTaskDefinition[] = [];
  const completed = new Set<string>();
  while (remaining.size) {
    const available = [...remaining]
      .filter((taskId) => (byId.get(taskId)?.dependsOn ?? []).every((dependency) => completed.has(dependency)))
      .sort((left, right) => left.localeCompare(right));
    if (!available.length) invalid('SUPERVISOR_PLANNING_DEPENDENCY_INVALID');
    for (const taskId of available) {
      const task = byId.get(taskId);
      if (!task) invalid('SUPERVISOR_PLANNING_DEPENDENCY_INVALID');
      ordered.push(task);
      completed.add(taskId);
      remaining.delete(taskId);
    }
  }
  return ordered;
}

export function stableSupervisorPlanId(value: unknown): string {
  return `supervisor-${createHash('sha256').update(stableJson(value)).digest('hex').slice(0, 40)}`;
}

function isObjective(value: unknown): value is SupervisorObjective {
  if (!isRecord(value)) return false;
  if (value.kind === 'BOUNDED_TEXT') {
    return hasOnlyKeys(value, ['kind', 'text']) && isString(value.text, 1, 2_000);
  }
  return value.kind === 'RESOURCE'
    && hasOnlyKeys(value, ['kind', 'reference'])
    && isPlanningResourceReference(value.reference);
}

function isConstraints(value: unknown): value is SupervisorPlanningConstraints {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'maxSpecialistSteps', 'maxDelegationDepth', 'maxDurationMs', 'maxInputBytes', 'maxOutputBytes'
  ])) return false;
  return isInteger(value.maxSpecialistSteps, 1, MAX_SPECIALIST_STEPS)
    && value.maxDelegationDepth === MAX_DELEGATION_DEPTH
    && isInteger(value.maxDurationMs, 1, MAX_PLANNING_DURATION_MS)
    && isInteger(value.maxInputBytes, 1, MAX_PLANNING_INPUT_BYTES)
    && isInteger(value.maxOutputBytes, 1, MAX_PLANNING_OUTPUT_BYTES);
}

function isPlanningResourceReferences(value: unknown): value is PlanningResourceReference[] {
  return Array.isArray(value) && value.length <= 20 && value.every(isPlanningResourceReference)
    && new Set(value.map((item) => `${item.type}:${item.referenceId}`)).size === value.length;
}

function isPlanningResourceReference(value: unknown): value is PlanningResourceReference {
  return isRecord(value)
    && hasOnlyKeys(value, ['type', 'referenceId'])
    && isOneOf(value.type, ['CONVERSATION', 'TASK', 'DOCUMENT'] as const)
    && isIdentifier(value.referenceId);
}

function assertDependencies(
  tasks: readonly Record<string, unknown>[],
  taskIds: ReadonlySet<string>
): void {
  for (const task of tasks) {
    const dependencies = task.dependsOn as readonly string[];
    if (new Set(dependencies).size !== dependencies.length
      || dependencies.some((dependency) => !taskIds.has(dependency) || dependency === task.taskId)) {
      invalid('SUPERVISOR_PLANNING_DEPENDENCY_INVALID');
    }
  }
  topologicallyOrderSpecialistTasks(tasks as unknown as readonly SpecialistTaskDefinition[]);
}

function isPlanningJson(value: unknown, depth = 0, nodes = { count: 0 }): value is AgentJsonValue {
  nodes.count += 1;
  if (depth > 12 || nodes.count > 5_000) return false;
  if (value === null || typeof value === 'string') return typeof value !== 'string' || value.length <= MAX_PLANNING_INPUT_BYTES;
  if (typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 1_000
    && value.every((item) => isPlanningJson(item, depth + 1, nodes));
  if (!isRecord(value) || Object.keys(value).length > 100) return false;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  return Object.entries(value).every(([key, child]) =>
    !/(?:password|passwd|secret|token|credential|api.?key|private.?key|authorization)/i.test(key)
    && isPlanningJson(child, depth + 1, nodes));
}

function isStringArray<T extends string>(
  value: unknown,
  minimum: number,
  maximum: number,
  allowed?: readonly T[],
  maxStringLength = 128
): value is T[] {
  return Array.isArray(value) && value.length >= minimum && value.length <= maximum
    && value.every((item) => isString(item, 1, maxStringLength)
      && (!allowed || allowed.includes(item as T)))
    && new Set(value).size === value.length;
}

function isString(value: unknown, minimum: number, maximum: number): value is string {
  return typeof value === 'string' && value.trim().length >= minimum && value.length <= maximum;
}

function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
}

function isUtcDate(value: unknown): value is string {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
    && Number.isFinite(Date.parse(value));
}

function isInteger(value: unknown, minimum: number, maximum: number): value is number {
  return Number.isSafeInteger(value) && (value as number) >= minimum && (value as number) <= maximum;
}

function isOneOf<const T extends readonly string[]>(value: unknown, allowed: T): value is T[number] {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function serializedBytes(value: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(value), 'utf8');
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function invalid(code: SupervisorPlanningRequestErrorCode): never {
  throw new SupervisorPlanningRequestError(code);
}
