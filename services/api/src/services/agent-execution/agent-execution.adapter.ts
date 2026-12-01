import { randomUUID } from 'node:crypto';
import type { AgentCapability, AgentJsonValue } from '../agents/agent.contract.js';
import { AgentExecutionError } from './agent-execution.contract.js';

export interface AgentExecutionAdapterRequest {
  executionRef: string;
  stepId: string;
  agentId: string;
  capabilityId: string;
  input: AgentJsonValue;
  signal: AbortSignal;
  deadline: Date;
}

export interface AgentExecutionAdapter {
  validateCapability(agentId: string, capability: AgentCapability): void | Promise<void>;
  validateInput(agentId: string, capability: AgentCapability, input: AgentJsonValue): void | Promise<void>;
  execute(request: AgentExecutionAdapterRequest): Promise<unknown>;
  validateResult(capability: AgentCapability, result: unknown): void | Promise<void>;
  cancel(executionRef: string, stepId: string): Promise<boolean>;
}

export type DeterministicScenarioOutcome = 'SUCCESS' | 'FAILURE' | 'TIMEOUT';

export interface DeterministicAdapterScenario {
  agentId: string;
  capabilityId: string;
  input: AgentJsonValue;
  outcome: DeterministicScenarioOutcome;
  output?: AgentJsonValue;
  delayMs?: number;
  retryable?: boolean;
  idempotent?: boolean;
}

export class AgentAdapterExecutionError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
    readonly idempotent: boolean
  ) {
    super(code);
    this.name = 'AgentAdapterExecutionError';
  }
}

interface ActiveScenario {
  finish: (error: Error) => void;
}

export class DeterministicAgentExecutionAdapter implements AgentExecutionAdapter {
  private readonly scenarios = new Map<string, DeterministicAdapterScenario>();
  private readonly active = new Map<string, ActiveScenario>();

  constructor(scenarios: readonly DeterministicAdapterScenario[]) {
    if (!Array.isArray(scenarios) || scenarios.length === 0 || scenarios.length > 100) {
      throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
    }
    for (const scenario of scenarios) {
      if (!isScenario(scenario)) throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
      const key = scenarioKey(scenario.agentId, scenario.capabilityId, scenario.input);
      if (this.scenarios.has(key)) throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
      this.scenarios.set(key, structuredClone(scenario));
    }
  }

  validateCapability(agentId: string, capability: AgentCapability): void {
    if (![...this.scenarios.values()].some((scenario) =>
      scenario.agentId === agentId && scenario.capabilityId === capability.capabilityId)) {
      throw new AgentExecutionError('EXECUTION_CAPABILITY_UNSUPPORTED');
    }
  }

  validateInput(agentId: string, capability: AgentCapability, input: AgentJsonValue): void {
    if (![...this.scenarios.values()].some((scenario) =>
      scenario.agentId === agentId && scenario.capabilityId === capability.capabilityId
      && stableJson(scenario.input) === stableJson(input))) {
      throw new AgentExecutionError('EXECUTION_REQUEST_INVALID');
    }
  }

  async execute(request: AgentExecutionAdapterRequest): Promise<unknown> {
    const scenario = this.scenarios.get(scenarioKey(request.agentId, request.capabilityId, request.input));
    if (!scenario) throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
    if (scenario.outcome === 'FAILURE') {
      throw new AgentAdapterExecutionError(
        'DETERMINISTIC_FAILURE',
        scenario.retryable ?? false,
        scenario.idempotent ?? false
      );
    }

    const operationId = `${request.executionRef}:${request.stepId}`;
    const delayMs = scenario.delayMs ?? (scenario.outcome === 'TIMEOUT' ? 30_000 : 0);
    return new Promise<AgentJsonValue>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        complete(() => {
          if (scenario.outcome === 'TIMEOUT') {
            reject(new AgentAdapterExecutionError('DETERMINISTIC_TIMEOUT', true, true));
          } else {
            resolve(structuredClone(scenario.output ?? null));
          }
        });
      }, delayMs);
      const onAbort = (): void => complete(() =>
        reject(new AgentAdapterExecutionError('DETERMINISTIC_CANCELLED', false, true)));
      const complete = (finish: () => void): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        request.signal.removeEventListener('abort', onAbort);
        this.active.delete(operationId);
        finish();
      };
      this.active.set(operationId, {
        finish: (error) => complete(() => reject(error))
      });
      request.signal.addEventListener('abort', onAbort, { once: true });
      if (request.signal.aborted) onAbort();
    });
  }

  validateResult(capability: AgentCapability, result: unknown): void {
    if (!isJsonValue(result) || Buffer.byteLength(JSON.stringify(result), 'utf8') > capability.limits.maxOutputBytes) {
      throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
    }
  }

  async cancel(executionRef: string, stepId: string): Promise<boolean> {
    const operation = this.active.get(`${executionRef}:${stepId}`);
    if (!operation) return false;
    operation.finish(new AgentAdapterExecutionError('DETERMINISTIC_CANCELLED', false, true));
    return true;
  }
}

export function createOpaquePayloadReference(): string {
  return randomUUID();
}

function isScenario(value: unknown): value is DeterministicAdapterScenario {
  if (!isRecord(value)) return false;
  const delayMs = value.delayMs;
  if (typeof value.agentId !== 'string' || value.agentId.length > 128
    || typeof value.capabilityId !== 'string' || value.capabilityId.length > 64
    || !isJsonValue(value.input)
    || !['SUCCESS', 'FAILURE', 'TIMEOUT'].includes(String(value.outcome))
    || (value.output !== undefined && !isJsonValue(value.output))
    || (delayMs !== undefined && (typeof delayMs !== 'number'
      || !Number.isSafeInteger(delayMs) || delayMs < 0 || delayMs > 30_000))
    || (value.retryable !== undefined && typeof value.retryable !== 'boolean')
    || (value.idempotent !== undefined && typeof value.idempotent !== 'boolean')) return false;
  return true;
}

function scenarioKey(agentId: string, capabilityId: string, input: AgentJsonValue): string {
  return `${agentId}\u0000${capabilityId}\u0000${stableJson(input)}`;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function isJsonValue(value: unknown, depth = 0): value is AgentJsonValue {
  if (depth > 12) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 1_000 && value.every((item) => isJsonValue(item, depth + 1));
  return isRecord(value) && Object.values(value).every((item) => isJsonValue(item, depth + 1));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
