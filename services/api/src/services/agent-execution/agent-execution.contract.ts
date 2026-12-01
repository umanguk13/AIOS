import type { AgentJsonValue, AgentPlan } from '../agents/agent.contract.js';

export const AGENT_EXECUTION_REQUEST_SCHEMA_VERSION = '1.0' as const;

export const AGENT_EXECUTION_STATES = [
  'CREATED',
  'VALIDATING',
  'AUTHORIZATION_PENDING',
  'APPROVAL_REQUIRED',
  'READY',
  'RUNNING',
  'PAUSED',
  'CANCELLING',
  'CANCELLED',
  'COMPLETED',
  'FAILED',
  'EXPIRED'
] as const;
export type AgentExecutionState = typeof AGENT_EXECUTION_STATES[number];

export const AGENT_EXECUTION_STEP_STATES = [
  'PENDING',
  'VALIDATING',
  'AUTHORIZATION_PENDING',
  'APPROVAL_REQUIRED',
  'READY',
  'RUNNING',
  'COMPLETED',
  'FAILED',
  'SKIPPED',
  'CANCELLED',
  'EXPIRED'
] as const;
export type AgentExecutionStepState = typeof AGENT_EXECUTION_STEP_STATES[number];

export interface AgentExecutionBudget {
  executionUnits: number;
  maxSteps: number;
  maxDurationMs: number;
  maxRetriesPerStep: number;
  maxInputBytes: number;
  maxOutputBytes: number;
}

export interface AgentExecutionRequest {
  schemaVersion: typeof AGENT_EXECUTION_REQUEST_SCHEMA_VERSION;
  requestId: string;
  agentId: string;
  agentVersion: string;
  requestedCapability: string;
  plan: AgentPlan;
  conversationReference?: string;
  taskReference?: string;
  idempotencyKey: string;
  deadline: string;
  budget: AgentExecutionBudget;
  metadata?: Readonly<Record<string, AgentJsonValue>>;
}

export interface AgentExecutionLimits {
  maxSteps: number;
  maxDurationMs: number;
  maxRetriesPerStep: number;
  maxInputBytes: number;
  maxOutputBytes: number;
  maxExecutionUnits: number;
  maxConcurrentPerPrincipal: number;
}

export const DEFAULT_AGENT_EXECUTION_LIMITS: Readonly<AgentExecutionLimits> = Object.freeze({
  maxSteps: 20,
  maxDurationMs: 120_000,
  maxRetriesPerStep: 1,
  maxInputBytes: 32_768,
  maxOutputBytes: 32_768,
  maxExecutionUnits: 32,
  maxConcurrentPerPrincipal: 2
});

export const EXECUTION_TRANSITIONS: Readonly<Record<AgentExecutionState, readonly AgentExecutionState[]>> = Object.freeze({
  CREATED: ['VALIDATING', 'FAILED', 'CANCELLED', 'EXPIRED'],
  VALIDATING: ['AUTHORIZATION_PENDING', 'FAILED', 'CANCELLED', 'EXPIRED'],
  AUTHORIZATION_PENDING: ['APPROVAL_REQUIRED', 'READY', 'FAILED', 'CANCELLED', 'EXPIRED'],
  APPROVAL_REQUIRED: ['AUTHORIZATION_PENDING', 'FAILED', 'CANCELLED', 'EXPIRED'],
  READY: ['RUNNING', 'CANCELLED', 'FAILED', 'EXPIRED'],
  RUNNING: ['PAUSED', 'CANCELLING', 'COMPLETED', 'FAILED', 'EXPIRED'],
  PAUSED: ['AUTHORIZATION_PENDING', 'CANCELLING', 'CANCELLED', 'FAILED', 'EXPIRED'],
  CANCELLING: ['CANCELLED', 'COMPLETED', 'FAILED', 'EXPIRED'],
  CANCELLED: [],
  COMPLETED: [],
  FAILED: [],
  EXPIRED: []
});

export const STEP_TRANSITIONS: Readonly<Record<AgentExecutionStepState, readonly AgentExecutionStepState[]>> = Object.freeze({
  PENDING: ['VALIDATING', 'SKIPPED', 'CANCELLED', 'EXPIRED'],
  VALIDATING: ['AUTHORIZATION_PENDING', 'FAILED', 'SKIPPED', 'CANCELLED', 'EXPIRED'],
  AUTHORIZATION_PENDING: ['APPROVAL_REQUIRED', 'READY', 'FAILED', 'SKIPPED', 'CANCELLED', 'EXPIRED'],
  APPROVAL_REQUIRED: ['AUTHORIZATION_PENDING', 'FAILED', 'SKIPPED', 'CANCELLED', 'EXPIRED'],
  READY: ['AUTHORIZATION_PENDING', 'RUNNING', 'FAILED', 'SKIPPED', 'CANCELLED', 'EXPIRED'],
  RUNNING: ['AUTHORIZATION_PENDING', 'COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED'],
  COMPLETED: [],
  FAILED: [],
  SKIPPED: [],
  CANCELLED: [],
  EXPIRED: []
});

export type AgentExecutionErrorCode =
  | 'EXECUTION_REQUEST_INVALID'
  | 'EXECUTION_SCHEMA_UNSUPPORTED'
  | 'EXECUTION_AGENT_NOT_FOUND'
  | 'EXECUTION_AGENT_DISABLED'
  | 'EXECUTION_CAPABILITY_UNSUPPORTED'
  | 'EXECUTION_PLAN_INVALID'
  | 'EXECUTION_AUTHORIZATION_DENIED'
  | 'EXECUTION_AUTHORIZATION_INDETERMINATE'
  | 'EXECUTION_APPROVAL_REQUIRED'
  | 'EXECUTION_APPROVAL_INVALID'
  | 'EXECUTION_NOT_FOUND'
  | 'EXECUTION_OWNERSHIP_DENIED'
  | 'EXECUTION_IDEMPOTENCY_CONFLICT'
  | 'EXECUTION_LIMIT_EXCEEDED'
  | 'EXECUTION_INVALID_TRANSITION'
  | 'EXECUTION_STEP_FAILED'
  | 'EXECUTION_TIMEOUT'
  | 'EXECUTION_CANCELLED'
  | 'EXECUTION_RECOVERY_UNCERTAIN'
  | 'EXECUTION_ADAPTER_FAILURE';

export class AgentExecutionError extends Error {
  constructor(readonly code: AgentExecutionErrorCode) {
    super(code);
    this.name = 'AgentExecutionError';
  }
}

const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SENSITIVE_KEY = /(?:password|passwd|secret|token|credential|api.?key|private.?key|authorization)/i;
const MAX_METADATA_BYTES = 4_096;
const MAX_REQUEST_BYTES = 96_000;

export function parseAgentExecutionRequest(value: unknown): AgentExecutionRequest {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'schemaVersion', 'requestId', 'agentId', 'agentVersion', 'requestedCapability', 'plan',
    'conversationReference', 'taskReference', 'idempotencyKey', 'deadline', 'budget', 'metadata'
  ])) invalid('EXECUTION_REQUEST_INVALID');
  if (value.schemaVersion !== AGENT_EXECUTION_REQUEST_SCHEMA_VERSION) {
    invalid('EXECUTION_SCHEMA_UNSUPPORTED');
  }
  if (!isIdentifier(value.requestId) || !isIdentifier(value.agentId)
    || typeof value.agentVersion !== 'string' || !SEMVER.test(value.agentVersion)
    || !isIdentifier(value.requestedCapability)
    || (value.conversationReference !== undefined && !isIdentifier(value.conversationReference))
    || (value.taskReference !== undefined && !isIdentifier(value.taskReference))
    || typeof value.idempotencyKey !== 'string' || !IDEMPOTENCY_KEY.test(value.idempotencyKey)
    || !isIsoDate(value.deadline)
    || !isRecord(value.plan)
    || !isValidBudget(value.budget)
    || (value.metadata !== undefined && (!isRecord(value.metadata)
      || hasSensitiveKey(value.metadata)
      || !isJsonValue(value.metadata)
      || serializedBytes(value.metadata) > MAX_METADATA_BYTES))) {
    invalid('EXECUTION_REQUEST_INVALID');
  }
  if (serializedBytes(value) > MAX_REQUEST_BYTES) invalid('EXECUTION_LIMIT_EXCEEDED');
  return value as unknown as AgentExecutionRequest;
}

export function assertExecutionTransition(from: AgentExecutionState, to: AgentExecutionState): void {
  if (!AGENT_EXECUTION_STATES.includes(from) || !EXECUTION_TRANSITIONS[from].includes(to)) {
    invalid('EXECUTION_INVALID_TRANSITION');
  }
}

export function assertStepTransition(from: AgentExecutionStepState, to: AgentExecutionStepState): void {
  if (!AGENT_EXECUTION_STEP_STATES.includes(from) || !STEP_TRANSITIONS[from].includes(to)) {
    invalid('EXECUTION_INVALID_TRANSITION');
  }
}

export function isExecutionTerminal(state: AgentExecutionState): boolean {
  return EXECUTION_TRANSITIONS[state].length === 0;
}

function isValidBudget(value: unknown): value is AgentExecutionBudget {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'executionUnits', 'maxSteps', 'maxDurationMs', 'maxRetriesPerStep', 'maxInputBytes', 'maxOutputBytes'
  ])) return false;
  return isInteger(value.executionUnits, 1, DEFAULT_AGENT_EXECUTION_LIMITS.maxExecutionUnits)
    && isInteger(value.maxSteps, 1, DEFAULT_AGENT_EXECUTION_LIMITS.maxSteps)
    && isInteger(value.maxDurationMs, 1, DEFAULT_AGENT_EXECUTION_LIMITS.maxDurationMs)
    && isInteger(value.maxRetriesPerStep, 0, DEFAULT_AGENT_EXECUTION_LIMITS.maxRetriesPerStep)
    && isInteger(value.maxInputBytes, 1, DEFAULT_AGENT_EXECUTION_LIMITS.maxInputBytes)
    && isInteger(value.maxOutputBytes, 1, DEFAULT_AGENT_EXECUTION_LIMITS.maxOutputBytes)
    && value.executionUnits >= value.maxSteps;
}

function isJsonValue(value: unknown, depth = 0): value is AgentJsonValue {
  if (depth > 12) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 1_000 && value.every((item) => isJsonValue(item, depth + 1));
  if (!isRecord(value)) return false;
  return Object.entries(value).every(([key, child]) => !SENSITIVE_KEY.test(key) && isJsonValue(child, depth + 1));
}

function hasSensitiveKey(value: Record<string, unknown>): boolean {
  return Object.entries(value).some(([key, child]) =>
    SENSITIVE_KEY.test(key) || (isRecord(child) && hasSensitiveKey(child)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && IDENTIFIER.test(value);
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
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

function invalid(code: AgentExecutionErrorCode): never {
  throw new AgentExecutionError(code);
}
