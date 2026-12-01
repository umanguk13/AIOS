import type { ModelRegistry } from '../../database/models/index.js';
import type { AgentExecutionStepState, AgentExecutionState } from '../agent-execution/agent-execution.contract.js';
import type { AgentExecutionEngine, AgentExecutionResult } from '../agent-execution/agent-execution.engine.js';
import { parseAgentExecutionRequest } from '../agent-execution/agent-execution.contract.js';
import {
  DeterministicAgentExecutionAdapter,
  type AgentExecutionAdapter
} from '../agent-execution/agent-execution.adapter.js';
import type {
  AgentCatalogAdapterType,
  AgentCatalogExecutionResolution
} from '../agents/agent-catalog.contract.js';
import type { AgentCapabilityId, AgentJsonValue } from '../agents/agent.contract.js';
import type { AgentCatalogService } from '../agents/agent-catalog.service.js';
import type { TrustedAuthorizationComposition } from '../authorization/trusted-authorization.composition.js';

export interface AgentInvocationAdapterRegistry {
  get(adapterType: AgentCatalogAdapterType): AgentExecutionAdapter | undefined;
}

export interface AgentInvocationStepResult {
  stepId: string;
  status: AgentExecutionStepState;
  outputReference: string | null;
  authorizationDecisionReference: string | null;
  errorCode: string | null;
}

export interface AgentInvocationResult {
  schemaVersion: '1.0';
  invocationId: string;
  executionRef: string;
  agentId: string;
  agentVersion: string;
  capabilityId: string;
  status: AgentExecutionState;
  steps: readonly AgentInvocationStepResult[];
  startedAt: string | null;
  completedAt: string | null;
  errorCode: string | null;
  replayed: boolean;
}

export interface AgentInvocationWithOutputs {
  invocation: AgentInvocationResult;
  stepOutputs: Readonly<Record<string, AgentJsonValue>>;
}

export interface AgentInvocationCancellationResult {
  requested: boolean;
  confirmed: boolean;
  invocation: AgentInvocationResult;
}

export class AgentInvocationError extends Error {
  constructor(readonly code:
    | 'INVOCATION_PLAN_INVALID'
    | 'INVOCATION_AUTHENTICATION_REQUIRED'
    | 'INVOCATION_ADAPTER_UNAVAILABLE'
    | 'INVOCATION_HISTORY_UNAVAILABLE') {
    super(code);
    this.name = 'AgentInvocationError';
  }
}

export interface AgentInvocationServiceDependencies {
  models: ModelRegistry;
  catalog: Pick<AgentCatalogService, 'resolveForExecution' | 'assertInvocationResolutionCurrent'>;
  authorization: Pick<TrustedAuthorizationComposition, 'resolveTrustedPrincipal'>;
  engine: Pick<AgentExecutionEngine, 'executeResolved' | 'getIdempotentReplay' | 'getExecution' | 'cancel'>;
  adapters: AgentInvocationAdapterRegistry;
}

export class AgentInvocationService {
  constructor(private readonly dependencies: AgentInvocationServiceDependencies) {}

  async invoke(value: unknown, authenticationContextRef: string): Promise<AgentInvocationResult> {
    const execution = await this.execute(value, authenticationContextRef);
    return this.toInvocationResult(execution, authenticationContextRef);
  }

  async invokeWithOutputs(
    value: unknown,
    authenticationContextRef: string
  ): Promise<AgentInvocationWithOutputs> {
    const execution = await this.execute(value, authenticationContextRef);
    const stepOutputs: Record<string, AgentJsonValue> = {};
    for (const step of execution.steps) {
      if (step.output !== undefined) stepOutputs[step.stepId] = step.output;
    }
    return {
      invocation: await this.toInvocationResult(execution, authenticationContextRef),
      stepOutputs
    };
  }

  async resolveForPlan(
    agentId: string,
    agentVersion: string,
    capabilityId: AgentCapabilityId,
    authenticationContextRef: string
  ): Promise<AgentCatalogExecutionResolution> {
    return this.dependencies.catalog.resolveForExecution(
      agentId,
      agentVersion,
      capabilityId,
      authenticationContextRef
    );
  }

  private async execute(
    value: unknown,
    authenticationContextRef: string
  ): Promise<AgentExecutionResult> {
    const request = parseAgentExecutionRequest(value);
    assertInvocationPlanBinding(request);

    const replay = await this.dependencies.engine.getIdempotentReplay(request, authenticationContextRef);
    if (replay) return replay;

    const resolution = await this.dependencies.catalog.resolveForExecution(
      request.agentId,
      request.agentVersion,
      request.requestedCapability,
      authenticationContextRef
    );
    const adapter = this.dependencies.adapters.get(resolution.adapterType);
    if (!(adapter instanceof DeterministicAgentExecutionAdapter)) {
      throw new AgentInvocationError('INVOCATION_ADAPTER_UNAVAILABLE');
    }

    const execution = await this.dependencies.engine.executeResolved(
      request,
      authenticationContextRef,
      resolution,
      adapter,
      (transaction) => this.dependencies.catalog.assertInvocationResolutionCurrent(resolution, transaction)
    );
    return execution;
  }

  async getInvocation(
    executionRef: string,
    authenticationContextRef: string
  ): Promise<AgentInvocationResult> {
    const execution = await this.dependencies.engine.getExecution(executionRef, authenticationContextRef);
    return this.toInvocationResult(execution, authenticationContextRef);
  }

  async cancel(
    executionRef: string,
    authenticationContextRef: string
  ): Promise<AgentInvocationCancellationResult> {
    const cancellation = await this.dependencies.engine.cancel(executionRef, authenticationContextRef);
    return {
      requested: cancellation.requested,
      confirmed: cancellation.confirmed,
      invocation: await this.toInvocationResult(cancellation.execution, authenticationContextRef)
    };
  }

  private async toInvocationResult(
    result: AgentExecutionResult,
    authenticationContextRef: string
  ): Promise<AgentInvocationResult> {
    const principalId = await this.dependencies.authorization.resolveTrustedPrincipal(authenticationContextRef);
    if (!principalId) throw new AgentInvocationError('INVOCATION_AUTHENTICATION_REQUIRED');

    const execution = await this.dependencies.models.AgentExecution.findOne({
      where: { executionRef: result.executionRef, requesterPrincipalId: principalId }
    });
    if (!execution) throw new AgentInvocationError('INVOCATION_HISTORY_UNAVAILABLE');
    const steps = await this.dependencies.models.AgentExecutionStep.findAll({
      where: { executionId: execution.executionId },
      order: [['createdAt', 'ASC']]
    });
    return {
      schemaVersion: '1.0',
      invocationId: execution.executionId,
      executionRef: execution.executionRef,
      agentId: execution.agentId,
      agentVersion: execution.agentVersion,
      capabilityId: execution.requestedCapability,
      status: execution.status,
      steps: steps.map((step) => ({
        stepId: step.stepId,
        status: step.status,
        outputReference: step.outputRef,
        authorizationDecisionReference: step.authorizationDecisionRef,
        errorCode: step.errorCode
      })),
      startedAt: execution.startedAt?.toISOString() ?? null,
      completedAt: execution.completedAt?.toISOString() ?? null,
      errorCode: execution.errorCode,
      replayed: result.replayed
    };
  }
}

function assertInvocationPlanBinding(request: ReturnType<typeof parseAgentExecutionRequest>): void {
  const plan = request.plan as unknown;
  if (!isRecord(plan) || !Array.isArray(plan.selectedAgents) || plan.selectedAgents.length !== 1
    || !Array.isArray(plan.steps) || plan.steps.length === 0) {
    throw new AgentInvocationError('INVOCATION_PLAN_INVALID');
  }
  const [selected] = plan.selectedAgents;
  if (!isRecord(selected) || selected.agentId !== request.agentId || selected.version !== request.agentVersion
    || !plan.steps.every((step) => isRecord(step)
      && step.agentId === request.agentId
      && step.capabilityId === request.requestedCapability
      && (!Array.isArray(step.resourceReferences)
        || step.resourceReferences.every((reference) => !isRecord(reference) || reference.type !== 'AGENT')))) {
    throw new AgentInvocationError('INVOCATION_PLAN_INVALID');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
