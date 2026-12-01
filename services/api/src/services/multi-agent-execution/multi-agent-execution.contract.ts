import type { AgentJsonValue } from '../agents/agent.contract.js';
import {
  MAX_PLANNING_DURATION_MS,
  MAX_PLANNING_INPUT_BYTES,
  MAX_PLANNING_OUTPUT_BYTES,
  MAX_SPECIALIST_STEPS,
  SUPERVISOR_PLANNING_PLAN_VERSION,
  type SupervisorPlanningResult
} from '../supervisor-planning/supervisor-planning.contract.js';

export const MULTI_AGENT_EXECUTION_SCHEMA_VERSION = '1.0' as const;

export const MULTI_AGENT_RUN_STATES = [
  'PENDING',
  'RUNNING',
  'CANCELLING',
  'WAITING_FOR_APPROVAL',
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'FAILED',
  'CANCELLED',
  'BUDGET_EXCEEDED',
  'INTERRUPTED'
] as const;
export type MultiAgentRunState = typeof MULTI_AGENT_RUN_STATES[number];

export const MULTI_AGENT_STEP_STATES = [
  'PENDING',
  'RUNNING',
  'WAITING_FOR_APPROVAL',
  'COMPLETED',
  'FAILED',
  'SKIPPED',
  'CANCELLED'
] as const;
export type MultiAgentStepState = typeof MULTI_AGENT_STEP_STATES[number];

export interface MultiAgentExecutionBudget {
  maxSteps: number;
  maxDurationMs: number;
  maxInputBytes: number;
  maxOutputBytes: number;
}

export interface MultiAgentExecutionRequest {
  schemaVersion: typeof MULTI_AGENT_EXECUTION_SCHEMA_VERSION;
  runId: string;
  requestId: string;
  idempotencyKey: string;
  planVersion: typeof SUPERVISOR_PLANNING_PLAN_VERSION;
  plan: SupervisorPlanningResult;
  deadline: string;
  budget: MultiAgentExecutionBudget;
  conversationReference?: string;
  taskReference?: string;
}

export interface MultiAgentStepResult {
  stepId: string;
  agentId: string;
  agentVersion: string;
  capabilityId: string;
  status: MultiAgentStepState;
  invocationReference: string | null;
  outputReference: string | null;
  authorizationDecisionReference: string | null;
  inputBytes: number;
  outputBytes: number;
  errorCode: string | null;
}

export interface MultiAgentExecutionResult {
  schemaVersion: typeof MULTI_AGENT_EXECUTION_SCHEMA_VERSION;
  runId: string;
  planId: string;
  planVersion: typeof SUPERVISOR_PLANNING_PLAN_VERSION;
  status: MultiAgentRunState;
  steps: readonly MultiAgentStepResult[];
  startedAt: string | null;
  completedAt: string | null;
  errorCode: string | null;
  replayed: boolean;
}

export interface MultiAgentCancellationResult {
  requested: boolean;
  confirmed: boolean;
  run: MultiAgentExecutionResult;
}

export type MultiAgentExecutionErrorCode =
  | 'MULTI_AGENT_SCHEMA_UNSUPPORTED'
  | 'MULTI_AGENT_REQUEST_INVALID'
  | 'MULTI_AGENT_PLAN_INVALID'
  | 'MULTI_AGENT_AUTHENTICATION_REQUIRED'
  | 'MULTI_AGENT_OWNERSHIP_DENIED'
  | 'MULTI_AGENT_RUN_NOT_FOUND'
  | 'MULTI_AGENT_IDEMPOTENCY_CONFLICT'
  | 'MULTI_AGENT_INVALID_TRANSITION'
  | 'MULTI_AGENT_BUDGET_EXCEEDED'
  | 'MULTI_AGENT_OUTPUT_INVALID'
  | 'MULTI_AGENT_OUTPUT_UNAVAILABLE'
  | 'MULTI_AGENT_STEP_INVOCATION_FAILED'
  | 'MULTI_AGENT_CANCELLED'
  | 'MULTI_AGENT_RECOVERY_INTERRUPTED'
  | 'MULTI_AGENT_STORAGE_UNAVAILABLE';

export class MultiAgentExecutionError extends Error {
  constructor(readonly code: MultiAgentExecutionErrorCode) {
    super(code);
    this.name = 'MultiAgentExecutionError';
  }
}

const RUN_TRANSITIONS: Readonly<Record<MultiAgentRunState, readonly MultiAgentRunState[]>> = Object.freeze({
  PENDING: ['RUNNING', 'FAILED', 'CANCELLED', 'BUDGET_EXCEEDED', 'INTERRUPTED'],
  RUNNING: [
    'CANCELLING', 'WAITING_FOR_APPROVAL', 'COMPLETED', 'PARTIALLY_COMPLETED',
    'FAILED', 'CANCELLED', 'BUDGET_EXCEEDED', 'INTERRUPTED'
  ],
  CANCELLING: ['CANCELLED', 'FAILED', 'INTERRUPTED'],
  WAITING_FOR_APPROVAL: ['CANCELLING', 'CANCELLED', 'INTERRUPTED'],
  COMPLETED: [],
  PARTIALLY_COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
  BUDGET_EXCEEDED: [],
  INTERRUPTED: []
});

const STEP_TRANSITIONS: Readonly<Record<MultiAgentStepState, readonly MultiAgentStepState[]>> = Object.freeze({
  PENDING: ['RUNNING', 'SKIPPED', 'CANCELLED'],
  RUNNING: ['WAITING_FOR_APPROVAL', 'COMPLETED', 'FAILED', 'CANCELLED'],
  WAITING_FOR_APPROVAL: ['CANCELLED', 'FAILED'],
  COMPLETED: [],
  FAILED: [],
  SKIPPED: [],
  CANCELLED: []
});

export function parseMultiAgentExecutionRequest(value: unknown): MultiAgentExecutionRequest {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'schemaVersion', 'runId', 'requestId', 'idempotencyKey', 'planVersion', 'plan',
    'deadline', 'budget', 'conversationReference', 'taskReference'
  ])) invalid('MULTI_AGENT_REQUEST_INVALID');
  if (value.schemaVersion !== MULTI_AGENT_EXECUTION_SCHEMA_VERSION) {
    invalid('MULTI_AGENT_SCHEMA_UNSUPPORTED');
  }
  if (!isUuid(value.runId) || !isIdentifier(value.requestId)
    || !isIdempotencyKey(value.idempotencyKey)
    || value.planVersion !== SUPERVISOR_PLANNING_PLAN_VERSION
    || !isRecord(value.plan)
    || !isUtcDate(value.deadline)
    || !isBudget(value.budget)
    || (value.conversationReference !== undefined && !isIdentifier(value.conversationReference))
    || (value.taskReference !== undefined && !isIdentifier(value.taskReference))) {
    invalid('MULTI_AGENT_REQUEST_INVALID');
  }
  if (serializedBytes(value) > 192_000) invalid('MULTI_AGENT_BUDGET_EXCEEDED');
  return value as unknown as MultiAgentExecutionRequest;
}

export function assertMultiAgentRunTransition(from: MultiAgentRunState, to: MultiAgentRunState): void {
  if (!MULTI_AGENT_RUN_STATES.includes(from) || !RUN_TRANSITIONS[from].includes(to)) {
    invalid('MULTI_AGENT_INVALID_TRANSITION');
  }
}

export function assertMultiAgentStepTransition(from: MultiAgentStepState, to: MultiAgentStepState): void {
  if (!MULTI_AGENT_STEP_STATES.includes(from) || !STEP_TRANSITIONS[from].includes(to)) {
    invalid('MULTI_AGENT_INVALID_TRANSITION');
  }
}

export function serializedAgentJsonBytes(value: AgentJsonValue): number {
  return serializedBytes(value);
}

function isBudget(value: unknown): value is MultiAgentExecutionBudget {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'maxSteps', 'maxDurationMs', 'maxInputBytes', 'maxOutputBytes'
  ])) return false;
  return isInteger(value.maxSteps, 1, MAX_SPECIALIST_STEPS)
    && isInteger(value.maxDurationMs, 1, MAX_PLANNING_DURATION_MS)
    && isInteger(value.maxInputBytes, 1, MAX_PLANNING_INPUT_BYTES)
    && isInteger(value.maxOutputBytes, 1, MAX_PLANNING_OUTPUT_BYTES);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
}

function isIdempotencyKey(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isUtcDate(value: unknown): value is string {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
    && Number.isFinite(Date.parse(value));
}

function isInteger(value: unknown, minimum: number, maximum: number): value is number {
  return Number.isSafeInteger(value) && (value as number) >= minimum && (value as number) <= maximum;
}

function serializedBytes(value: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(value), 'utf8');
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

function invalid(code: MultiAgentExecutionErrorCode): never {
  throw new MultiAgentExecutionError(code);
}
