import { createHash, randomUUID } from 'node:crypto';
import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import {
  AgentContractError,
  AGENT_CONTRACT_VERSION,
  validateAgentPlanStructure,
  validateAgentResponse,
  validateAgentDefinition,
  type AgentCapability,
  type AgentContextReference,
  type AgentDefinition,
  type AgentJsonValue,
  type AgentPlan,
  type AgentPlanStep,
  type AgentRequest,
  type AgentResponse
} from '../agents/agent.contract.js';
import {
  AUTHORIZATION_PERMISSION_DEFINITIONS,
  type AuthorizationAction,
  type AuthorizationDecisionRequest,
  type AuthorizationResourceReference
} from '../authorization/authorization.service.js';
import { toAuthorizationResourceReference, type TrustedAuthorizationComposition } from '../authorization/trusted-authorization.composition.js';
import type { TrustedAuthenticationContextRegistry } from '../authorization/authentication-context.registry.js';
import type { Logger } from '../../logging/logger.js';
import type { ModelRegistry } from '../../database/models/index.js';
import { AgentExecutionApprovalModel } from '../../database/models/agent-execution-approval.model.js';
import { AgentExecutionEventModel } from '../../database/models/agent-execution-event.model.js';
import { AgentExecutionModel } from '../../database/models/agent-execution.model.js';
import { AgentExecutionStepModel } from '../../database/models/agent-execution-step.model.js';
import { AuthorizationApprovalModel } from '../../database/models/authorization-approval.model.js';
import type { AgentRegistryLookup } from '../agents/agent.contract.js';
import type { AgentCatalogExecutionResolution } from '../agents/agent-catalog.contract.js';
import {
  AgentExecutionError,
  DEFAULT_AGENT_EXECUTION_LIMITS,
  assertExecutionTransition,
  assertStepTransition,
  isExecutionTerminal,
  parseAgentExecutionRequest,
  type AgentExecutionBudget,
  type AgentExecutionLimits,
  type AgentExecutionRequest,
  type AgentExecutionState,
  type AgentExecutionStepState,
  type AgentExecutionErrorCode
} from './agent-execution.contract.js';
import {
  AgentAdapterExecutionError,
  createOpaquePayloadReference,
  DeterministicAgentExecutionAdapter,
  type AgentExecutionAdapter
} from './agent-execution.adapter.js';

export interface AgentExecutionStepResult {
  stepId: string;
  status: AgentExecutionStepState;
  inputRef: string;
  outputRef: string | null;
  output?: AgentJsonValue;
  errorCode: string | null;
}

export interface AgentExecutionResult {
  schemaVersion: '1.0';
  executionRef: string;
  state: AgentExecutionState;
  steps: readonly AgentExecutionStepResult[];
  errorCode: string | null;
  replayed: boolean;
}

export interface AgentExecutionCancellationResult {
  requested: boolean;
  confirmed: boolean;
  execution: AgentExecutionResult;
}

export interface AgentExecutionEngineDependencies {
  models: ModelRegistry;
  agents: AgentRegistryLookup;
  authorization: TrustedAuthorizationComposition;
  authenticationContexts: TrustedAuthenticationContextRegistry;
  adapter?: AgentExecutionAdapter;
  logger: Logger;
  limits?: Partial<AgentExecutionLimits>;
  now?: () => number;
}

interface PreparedRequest {
  request: AgentExecutionRequest;
  plan: AgentPlan;
  orderedSteps: readonly AgentPlanStep[];
  principalId: string;
  deadline: Date;
  agents: AgentRegistryLookup;
  adapter: AgentExecutionAdapter;
  assertCatalogResolutionCurrent?: (transaction: Transaction) => Promise<boolean>;
}

interface ActiveRun {
  controller: AbortController;
  adapter: AgentExecutionAdapter;
  currentStepId: string | null;
  operationStarted: boolean;
  cancellationConfirmed: boolean;
  cancellationCompletion: Promise<boolean> | null;
  completion: Promise<AgentExecutionResult>;
}

interface AuthorizationCheck {
  allowed: boolean;
  waitingForApproval: boolean;
  decisionRef: string | null;
  errorCode: AgentExecutionErrorCode | null;
}

interface ApprovalToken {
  approvalId: string;
  expiresAt: number;
}

const TERMINAL_STATES: readonly AgentExecutionState[] = ['CANCELLED', 'COMPLETED', 'FAILED', 'EXPIRED'];
const ACTIVE_STEP_STATES: readonly AgentExecutionStepState[] = [
  'PENDING', 'VALIDATING', 'AUTHORIZATION_PENDING', 'APPROVAL_REQUIRED', 'READY', 'RUNNING'
];
const MAX_PENDING_EXECUTIONS = 500;

export class AgentExecutionEngine {
  private readonly limits: AgentExecutionLimits;
  private readonly now: () => number;
  private readonly pendingPlans = new Map<string, PreparedRequest>();
  private readonly retainedContexts = new Map<string, string>();
  private readonly approvedTokens = new Map<string, ApprovalToken>();
  private readonly activeRuns = new Map<string, ActiveRun>();

  constructor(private readonly dependencies: AgentExecutionEngineDependencies) {
    this.limits = { ...DEFAULT_AGENT_EXECUTION_LIMITS, ...dependencies.limits };
    this.now = dependencies.now ?? Date.now;
    validateLimits(this.limits);
  }

  async execute(value: unknown, authenticationContextRef: string): Promise<AgentExecutionResult> {
    const adapter = this.dependencies.adapter;
    if (!adapter) throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
    return this.executeWithResolvedAgents(value, authenticationContextRef, this.dependencies.agents, adapter);
  }

  async executeResolved(
    value: unknown,
    authenticationContextRef: string,
    resolution: AgentCatalogExecutionResolution,
    adapter: AgentExecutionAdapter,
    assertCurrent: (transaction: Transaction) => Promise<boolean>
  ): Promise<AgentExecutionResult> {
    if (!(adapter instanceof DeterministicAgentExecutionAdapter)) {
      throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
    }
    const request = parseAgentExecutionRequest(value);
    const definition = validateAgentDefinition(resolution.definition);
    const capability = definition.capabilities.find((item) =>
      item.capabilityId === resolution.capabilityId);
    if (request.agentId !== resolution.agentId
      || request.agentVersion !== resolution.version
      || request.requestedCapability !== resolution.capabilityId
      || definition.agentId !== resolution.agentId
      || definition.version !== resolution.version
      || definition.status !== 'ACTIVE'
      || definition.owner.scope !== 'USER'
      || !capability
      || canonicalJson(capability) !== canonicalJson(resolution.capability)
      || !sameStrings([...capability.requiredPermissions].sort(), [...resolution.declaredPermissions].sort())
      || resolution.adapterType !== 'DETERMINISTIC_TEST'
      || !isSingleCapabilityPlan(request, resolution)) {
      throw new AgentExecutionError('EXECUTION_PLAN_INVALID');
    }

    const agents = new Map([[definition.agentId, definition]]);
    return this.executeWithResolvedAgents(
      value,
      authenticationContextRef,
      { get: (agentId) => agents.get(agentId) },
      adapter,
      assertCurrent
    );
  }

  async getIdempotentReplay(
    value: unknown,
    authenticationContextRef: string
  ): Promise<AgentExecutionResult | null> {
    const request = parseAgentExecutionRequest(value);
    const principalId = await this.resolvePrincipal(authenticationContextRef);
    const existing = await this.dependencies.models.AgentExecution.findOne({
      where: {
        requesterPrincipalId: principalId,
        idempotencyKey: request.idempotencyKey
      }
    });
    if (!existing) return null;
    assertSameIdempotentRequest(existing, request);
    return this.readResult(existing, true);
  }

  private async executeWithResolvedAgents(
    value: unknown,
    authenticationContextRef: string,
    agents: AgentRegistryLookup,
    adapter: AgentExecutionAdapter,
    assertCatalogResolutionCurrent?: (transaction: Transaction) => Promise<boolean>
  ): Promise<AgentExecutionResult> {
    const replay = await this.getIdempotentReplay(value, authenticationContextRef);
    if (replay) return replay;

    const prepared = await this.prepareRequest(
      value,
      authenticationContextRef,
      agents,
      adapter,
      assertCatalogResolutionCurrent
    );
    if (this.pendingPlans.size >= MAX_PENDING_EXECUTIONS) {
      throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
    }
    if (!this.dependencies.authenticationContexts.retain(authenticationContextRef)) {
      throw new AgentExecutionError('EXECUTION_AUTHORIZATION_INDETERMINATE');
    }
    let created = false;
    let executionRef: string | null = null;
    try {
      const { execution, wasCreated } = await this.createExecution(prepared);
      created = wasCreated;
      if (!wasCreated) {
        this.dependencies.authenticationContexts.release(authenticationContextRef);
        assertSameIdempotentRequest(execution, prepared.request);
        return this.readResult(execution, true);
      }
      executionRef = execution.executionRef;
      this.pendingPlans.set(execution.executionRef, prepared);
      this.retainedContexts.set(execution.executionRef, authenticationContextRef);
      const result = await this.authorizeAndRun(execution.executionRef);
      if (isExecutionTerminal(result.state)) this.releaseExecutionContext(execution.executionRef);
      return result;
    } catch (error) {
      if (!created) this.dependencies.authenticationContexts.release(authenticationContextRef);
      else if (executionRef && !this.activeRuns.has(executionRef)) {
        this.releaseExecutionContext(executionRef);
      }
      throw error;
    }
  }

  async getExecution(executionRef: string, authenticationContextRef: string): Promise<AgentExecutionResult> {
    const principalId = await this.resolvePrincipal(authenticationContextRef);
    const row = await this.dependencies.models.AgentExecution.findOne({
      where: { executionRef, requesterPrincipalId: principalId }
    });
    if (!row) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
    return this.readResult(row, false);
  }

  async cancel(
    executionRef: string,
    authenticationContextRef: string
  ): Promise<AgentExecutionCancellationResult> {
    const principalId = await this.resolvePrincipal(authenticationContextRef);
    const row = await this.findOwnedExecution(executionRef, principalId);
    if (isExecutionTerminal(row.status)) {
      return { requested: false, confirmed: false, execution: await this.readResult(row, false) };
    }

    if (row.status === 'RUNNING') {
      await this.transitionExecution(row.executionId, 'CANCELLING', 'CANCEL_REQUESTED');
      const active = this.activeRuns.get(executionRef);
      if (!active) {
        return {
          requested: true,
          confirmed: false,
          execution: await this.readResultByRef(executionRef, principalId)
        };
      }
      if (!active.currentStepId) {
        active.cancellationConfirmed = true;
        active.cancellationCompletion = Promise.resolve(true);
        active.controller.abort();
      } else if (!active.operationStarted) {
        active.cancellationConfirmed = true;
        active.cancellationCompletion = Promise.resolve(true);
        active.controller.abort();
      } else {
        const confirmation = active.adapter.cancel(executionRef, active.currentStepId);
        active.cancellationCompletion = Promise.resolve(confirmation).then((confirmed) => {
          active.cancellationConfirmed = confirmed;
          active.controller.abort();
          return confirmed;
        }, (error: unknown) => {
          this.dependencies.logger.error('agent_execution.cancel_failed', {
            executionRef,
            error: error instanceof Error ? error.name : 'UnknownError'
          });
          active.cancellationConfirmed = false;
          active.controller.abort();
          return false;
        });
      }
      await active.cancellationCompletion;
      const completedExecution = await active.completion;
      const confirmed = active.cancellationConfirmed && completedExecution.state === 'CANCELLED';
      return {
        requested: true,
        confirmed,
        execution: await this.readResultByRef(executionRef, principalId)
      };
    }

    if (row.status === 'READY' || row.status === 'PAUSED' || row.status === 'APPROVAL_REQUIRED') {
      await this.transitionExecution(row.executionId, 'CANCELLED', 'CANCEL_CONFIRMED');
      await this.cancelUnstartedSteps(row.executionId);
      const active = this.activeRuns.get(executionRef);
      try {
        await this.cancelPendingApprovals(executionRef);
        if (active) {
          active.controller.abort();
          await active.completion;
        }
      } finally {
        this.releaseExecutionContext(executionRef);
      }
      return {
        requested: true,
        confirmed: true,
        execution: await this.readResultByRef(executionRef, principalId)
      };
    }

    return {
      requested: true,
      confirmed: false,
      execution: await this.readResultByRef(executionRef, principalId)
    };
  }

  async approveAndResume(
    executionRef: string,
    approvalId: string,
    approverAuthenticationContextRef: string,
    transition: 'APPROVED' | 'REJECTED' = 'APPROVED'
  ): Promise<{ accepted: boolean; executionRef: string; state: AgentExecutionState }> {
    if (!isUuid(executionRef) || !isUuid(approvalId)) throw new AgentExecutionError('EXECUTION_REQUEST_INVALID');
    const execution = await this.dependencies.models.AgentExecution.findOne({ where: { executionRef } });
    if (!execution) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
    const link = await this.dependencies.models.AgentExecutionApproval.findOne({
      where: { approvalId, executionId: execution.executionId }
    });
    if (!link) throw new AgentExecutionError('EXECUTION_NOT_FOUND');

    const prepared = this.pendingPlans.get(executionRef);
    const ownerContextRef = this.retainedContexts.get(executionRef);
    if (!execution || execution.status !== 'APPROVAL_REQUIRED' || !prepared || !ownerContextRef) {
      if (execution && !isExecutionTerminal(execution.status)) {
        await this.failExecution(execution.executionId, 'EXECUTION_RECOVERY_UNCERTAIN');
        this.releaseExecutionContext(executionRef);
      }
      throw new AgentExecutionError('EXECUTION_RECOVERY_UNCERTAIN');
    }
    const approvalStep = prepared.plan.steps.find((step) => step.stepId === link.stepId);
    if (!approvalStep) throw new AgentExecutionError('EXECUTION_APPROVAL_INVALID');

    const transitioned = await this.dependencies.authorization.transitionApproval(
      approvalId,
      transition,
      approverAuthenticationContextRef
    );
    if (!transitioned) {
      const [latestExecution, latestApproval] = await Promise.all([
        this.dependencies.models.AgentExecution.findByPk(execution.executionId),
        this.dependencies.models.AuthorizationApproval.findByPk(approvalId)
      ]);
      if (latestExecution?.status === 'APPROVAL_REQUIRED'
        && latestApproval && ['REJECTED', 'EXPIRED', 'CANCELLED'].includes(latestApproval.status)) {
        await this.transitionStep(execution.executionId, link.stepId, 'FAILED', 'EXECUTION_APPROVAL_INVALID', {
          errorCode: 'EXECUTION_APPROVAL_INVALID'
        });
        await this.skipRemainingSteps(execution.executionId, link.stepId);
        await this.failExecution(execution.executionId, 'EXECUTION_APPROVAL_INVALID');
        this.releaseExecutionContext(executionRef);
        return { accepted: false, executionRef, state: 'FAILED' };
      }
      return { accepted: false, executionRef, state: latestExecution?.status ?? execution.status };
    }
    if (transition === 'REJECTED') {
      await this.transitionStep(execution.executionId, link.stepId, 'FAILED', 'EXECUTION_APPROVAL_INVALID', {
        errorCode: 'EXECUTION_APPROVAL_INVALID'
      });
      await this.skipRemainingSteps(execution.executionId, link.stepId);
      await this.failExecution(execution.executionId, 'EXECUTION_APPROVAL_INVALID');
      this.releaseExecutionContext(executionRef);
      return { accepted: true, executionRef, state: 'FAILED' };
    }

    const intendedUse = {
      action: link.action as AuthorizationAction,
      resource: {
        resourceType: link.resourceType as AuthorizationResourceReference['resourceType'],
        resourceId: link.resourceId
      },
      requestedPermissions: [link.permissionId],
      agentId: approvalStep.agentId,
      requestedScope: 'RESOURCE' as const
    };
    const validation = await this.dependencies.authorization.validateStoredApproval(
      approvalId,
      approverAuthenticationContextRef,
      intendedUse
    );
    if (!validation.valid || !validation.approved) {
      await this.transitionStep(execution.executionId, link.stepId, 'FAILED', 'EXECUTION_APPROVAL_INVALID', {
        errorCode: 'EXECUTION_APPROVAL_INVALID'
      });
      await this.skipRemainingSteps(execution.executionId, link.stepId);
      await this.failExecution(execution.executionId, 'EXECUTION_APPROVAL_INVALID');
      this.releaseExecutionContext(executionRef);
      return { accepted: false, executionRef, state: 'FAILED' };
    }
    const approval = await this.dependencies.models.AuthorizationApproval.findByPk(approvalId);
    if (!approval || approval.status !== 'APPROVED' || approval.expiresAt.getTime() <= this.now()) {
      await this.transitionStep(execution.executionId, link.stepId, 'FAILED', 'EXECUTION_APPROVAL_INVALID', {
        errorCode: 'EXECUTION_APPROVAL_INVALID'
      });
      await this.skipRemainingSteps(execution.executionId, link.stepId);
      await this.failExecution(execution.executionId, 'EXECUTION_APPROVAL_INVALID');
      this.releaseExecutionContext(executionRef);
      return { accepted: false, executionRef, state: 'FAILED' };
    }
    await this.createApprovalToken(executionRef, link, approval);
    const result = await this.authorizeAndRun(executionRef, approverAuthenticationContextRef);
    if (isExecutionTerminal(result.state)) this.releaseExecutionContext(executionRef);
    return { accepted: result.state !== 'FAILED', executionRef, state: result.state };
  }

  async reconcileInterruptedExecutions(limit = 500): Promise<number> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
      throw new AgentExecutionError('EXECUTION_REQUEST_INVALID');
    }
    const executions = await this.dependencies.models.AgentExecution.findAll({
      where: { status: { [Op.notIn]: TERMINAL_STATES } },
      order: [['createdAt', 'ASC']],
      limit
    });
    let reconciled = 0;
    for (const candidate of executions) {
      if (this.activeRuns.has(candidate.executionRef) || this.pendingPlans.has(candidate.executionRef)) continue;
      const didReconcile = await this.dependencies.models.sequelize.transaction(async (transaction) => {
        const execution = await this.dependencies.models.AgentExecution.findByPk(candidate.executionId, {
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (!execution || isExecutionTerminal(execution.status)) return false;
        const steps = await this.dependencies.models.AgentExecutionStep.findAll({
          where: { executionId: execution.executionId },
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        for (const step of steps) {
          if (!ACTIVE_STEP_STATES.includes(step.status)) continue;
          const nextState: AgentExecutionStepState = step.status === 'PENDING' ? 'SKIPPED' : 'FAILED';
          assertStepTransition(step.status, nextState);
          await step.update({
            status: nextState,
            errorCode: nextState === 'FAILED' ? 'EXECUTION_RECOVERY_UNCERTAIN' : null,
            completedAt: new Date(this.now())
          }, { transaction });
          await this.createEvent(transaction, {
            executionId: execution.executionId,
            executionRef: execution.executionRef,
            stepId: step.stepId,
            eventType: 'RECOVERY',
            previousState: step.status,
            nextState,
            reasonCode: 'EXECUTION_RECOVERY_UNCERTAIN'
          });
        }
        assertExecutionTransition(execution.status, 'FAILED');
        await execution.update({
          status: 'FAILED',
          errorCode: 'EXECUTION_RECOVERY_UNCERTAIN',
          completedAt: new Date(this.now())
        }, { transaction });
        await this.createEvent(transaction, {
          executionId: execution.executionId,
          executionRef: execution.executionRef,
          stepId: null,
          eventType: 'RECOVERY',
          previousState: execution.status,
          nextState: 'FAILED',
          reasonCode: 'EXECUTION_RECOVERY_UNCERTAIN'
        });
        return true;
      });
      if (didReconcile) {
        this.releaseExecutionContext(candidate.executionRef);
        reconciled += 1;
      }
    }
    return reconciled;
  }

  private async prepareRequest(
    value: unknown,
    authenticationContextRef: string,
    agents: AgentRegistryLookup,
    adapter: AgentExecutionAdapter,
    assertCatalogResolutionCurrent?: (transaction: Transaction) => Promise<boolean>
  ): Promise<PreparedRequest> {
    const request = parseAgentExecutionRequest(value);
    const principalId = await this.resolvePrincipal(authenticationContextRef);
    const limits = this.limits;
    const budget = request.budget;
    if (budget.maxSteps > limits.maxSteps || budget.maxDurationMs > limits.maxDurationMs
      || budget.maxRetriesPerStep > limits.maxRetriesPerStep || budget.maxInputBytes > limits.maxInputBytes
      || budget.maxOutputBytes > limits.maxOutputBytes || budget.executionUnits > limits.maxExecutionUnits) {
      throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
    }
    const now = this.now();
    const deadlineMs = Date.parse(request.deadline);
    if (deadlineMs <= now || deadlineMs > now + budget.maxDurationMs) {
      throw new AgentExecutionError('EXECUTION_REQUEST_INVALID');
    }

    const rootAgent = agents.get(request.agentId);
    if (!rootAgent) throw new AgentExecutionError('EXECUTION_AGENT_NOT_FOUND');
    if (rootAgent.status !== 'ACTIVE') throw new AgentExecutionError('EXECUTION_AGENT_DISABLED');
    if (rootAgent.version !== request.agentVersion) throw new AgentExecutionError('EXECUTION_REQUEST_INVALID');
    if (!rootAgent.capabilities.some((capability) => capability.capabilityId === request.requestedCapability)) {
      throw new AgentExecutionError('EXECUTION_CAPABILITY_UNSUPPORTED');
    }

    let plan: AgentPlan;
    try {
      plan = validateAgentPlanStructure(request.plan, agents, authenticationContextRef);
    } catch (error) {
      if (error instanceof AgentContractError) throw new AgentExecutionError(mapAgentContractError(error.code));
      throw error;
    }
    if (!plan.selectedAgents.some((agent) => agent.agentId === request.agentId && agent.version === request.agentVersion)
      || !plan.steps.some((step) => step.agentId === request.agentId && step.capabilityId === request.requestedCapability)
      || (request.taskReference !== undefined && request.taskReference !== plan.taskId)) {
      throw new AgentExecutionError('EXECUTION_PLAN_INVALID');
    }
    const resourceReferences = new Map<string, AgentContextReference>();
    for (const step of plan.steps) {
      for (const reference of step.resourceReferences ?? []) {
        resourceReferences.set(`${reference.type}:${reference.referenceId}`, reference);
      }
    }
    if (request.conversationReference) {
      const reference: AgentContextReference = { type: 'CONVERSATION', referenceId: request.conversationReference };
      resourceReferences.set(`${reference.type}:${reference.referenceId}`, reference);
    }
    if (request.taskReference) {
      const reference: AgentContextReference = { type: 'TASK', referenceId: request.taskReference };
      resourceReferences.set(`${reference.type}:${reference.referenceId}`, reference);
    }
    for (const reference of resourceReferences.values()) {
      const resolvedReference = toAuthorizationResourceReference(reference);
      if (!resolvedReference) throw new AgentExecutionError('EXECUTION_PLAN_INVALID');
      const resolvedResource = await this.dependencies.authorization.resolveTrustedResource(
        authenticationContextRef,
        resolvedReference
      );
      if (!resolvedResource) throw new AgentExecutionError('EXECUTION_OWNERSHIP_DENIED');
      if (resolvedReference.resourceType !== 'AGENT'
        && resolvedResource.ownerPrincipalId !== principalId) {
        throw new AgentExecutionError('EXECUTION_OWNERSHIP_DENIED');
      }
    }
    if (plan.steps.length > budget.maxSteps || plan.steps.length > budget.executionUnits) {
      throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
    }
    if (plan.resourceEstimate
      && (plan.resourceEstimate.maxDurationMs > budget.maxDurationMs
        || plan.resourceEstimate.maxInputBytes > budget.maxInputBytes)) {
      throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
    }

    let totalInputBytes = 0;
    for (const step of plan.steps) {
      const definition = agents.get(step.agentId);
      const capability = definition?.capabilities.find((item) => item.capabilityId === step.capabilityId);
      if (!definition || !capability) throw new AgentExecutionError('EXECUTION_CAPABILITY_UNSUPPORTED');
      if (capability.limits.maxInputBytes < 1 || capability.limits.maxOutputBytes < 1) {
        throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
      }
      const inputBytes = Buffer.byteLength(JSON.stringify(step.input), 'utf8');
      totalInputBytes += inputBytes;
      if (totalInputBytes > budget.maxInputBytes) throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
      await adapter.validateCapability(step.agentId, capability);
      await adapter.validateInput(step.agentId, capability, step.input);
    }

    const orderedSteps = topologicallyOrder(plan.steps);
    if (agents !== this.dependencies.agents
      && (rootAgent.owner.scope !== 'USER' || rootAgent.owner.ownerId !== principalId)) {
      throw new AgentExecutionError('EXECUTION_OWNERSHIP_DENIED');
    }
    return {
      request,
      plan,
      orderedSteps,
      principalId,
      deadline: new Date(deadlineMs),
      agents,
      adapter,
      assertCatalogResolutionCurrent
    };
  }

  private async resolvePrincipal(authenticationContextRef: string): Promise<string> {
    if (typeof authenticationContextRef !== 'string' || authenticationContextRef.length > 128) {
      throw new AgentExecutionError('EXECUTION_AUTHORIZATION_INDETERMINATE');
    }
    try {
      const principalId = await this.dependencies.authorization.resolveTrustedPrincipal(authenticationContextRef);
      if (!principalId) throw new AgentExecutionError('EXECUTION_AUTHORIZATION_INDETERMINATE');
      return principalId;
    } catch (error) {
      if (error instanceof AgentExecutionError) throw error;
      throw new AgentExecutionError('EXECUTION_AUTHORIZATION_INDETERMINATE');
    }
  }

  private async createExecution(prepared: PreparedRequest): Promise<{ execution: AgentExecutionModel; wasCreated: boolean }> {
    try {
      const created = await this.dependencies.models.sequelize.transaction(async (transaction) => {
        const catalogResolutionCurrent = await prepared.assertCatalogResolutionCurrent?.(transaction);
        const user = await this.dependencies.models.User.findOne({
          where: { id: prepared.principalId, status: 'active' },
          attributes: ['id'],
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (!user) throw new AgentExecutionError('EXECUTION_AUTHORIZATION_INDETERMINATE');
        const existing = await this.dependencies.models.AgentExecution.findOne({
          where: {
            requesterPrincipalId: prepared.principalId,
            idempotencyKey: prepared.request.idempotencyKey
          },
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (existing) return { execution: existing, wasCreated: false };
        if (catalogResolutionCurrent === false) {
          throw new AgentExecutionError('EXECUTION_AGENT_DISABLED');
        }
        const activeCount = await this.dependencies.models.AgentExecution.count({
          where: { requesterPrincipalId: prepared.principalId, status: { [Op.notIn]: TERMINAL_STATES } },
          transaction
        });
        if (activeCount >= this.limits.maxConcurrentPerPrincipal) {
          throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
        }
        const executionId = randomUUID();
        const executionRef = randomUUID();
        const row = await this.dependencies.models.AgentExecution.create({
          executionId,
          requestId: prepared.request.requestId,
          executionRef,
          requesterPrincipalId: prepared.principalId,
          agentId: prepared.request.agentId,
          agentVersion: prepared.request.agentVersion,
          requestedCapability: prepared.request.requestedCapability,
          status: 'CREATED',
          requestSchemaVersion: prepared.request.schemaVersion,
          requestFingerprint: requestFingerprint(prepared.request),
          idempotencyKey: prepared.request.idempotencyKey,
          planId: prepared.plan.planId,
          planSnapshot: planSnapshot(prepared.plan, prepared.orderedSteps),
          executionBudget: prepared.request.budget.executionUnits,
          executionUnitsConsumed: 0,
          maxSteps: prepared.request.budget.maxSteps,
          maxDurationMs: prepared.request.budget.maxDurationMs,
          maxRetriesPerStep: prepared.request.budget.maxRetriesPerStep,
          maxInputBytes: prepared.request.budget.maxInputBytes,
          maxOutputBytes: prepared.request.budget.maxOutputBytes,
          deadline: prepared.deadline,
          startedAt: null,
          completedAt: null,
          errorCode: null
        }, { transaction });

        await this.dependencies.models.AgentExecutionStep.bulkCreate(prepared.orderedSteps.map((step) => {
          const definition = prepared.agents.get(step.agentId);
          return {
            executionStepId: randomUUID(),
            executionId,
            stepId: step.stepId,
            agentId: step.agentId,
            agentVersion: definition?.version ?? '0.0.0',
            capabilityId: step.capabilityId,
            stepType: 'AGENT_CAPABILITY' as const,
            inputRef: createOpaquePayloadReference(),
            outputRef: null,
            status: 'PENDING' as const,
            startedAt: null,
            completedAt: null,
            durationMs: null,
            retryCount: 0,
            outputBytes: 0,
            authorizationDecisionRef: null,
            errorCode: null
          };
        }), { transaction });
        await this.createEvent(transaction, {
          executionId,
          executionRef,
          stepId: null,
          eventType: 'EXECUTION_TRANSITION',
          previousState: null,
          nextState: 'CREATED',
          reasonCode: 'EXECUTION_CREATED'
        });
        return { execution: row, wasCreated: true };
      });
      return created;
    } catch (error) {
      if (!(error instanceof UniqueConstraintError)) throw error;
      const existing = await this.dependencies.models.AgentExecution.findOne({
        where: {
          requesterPrincipalId: prepared.principalId,
          idempotencyKey: prepared.request.idempotencyKey
        }
      });
      if (!existing) throw error;
      return { execution: existing, wasCreated: false };
    }
  }

  private async authorizeAndRun(
    executionRef: string,
    approverAuthenticationContextRef?: string
  ): Promise<AgentExecutionResult> {
    const prepared = this.pendingPlans.get(executionRef);
    if (!prepared) throw new AgentExecutionError('EXECUTION_RECOVERY_UNCERTAIN');
    let execution = await this.dependencies.models.AgentExecution.findOne({ where: { executionRef } });
    if (!execution) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
    if (execution.status === 'CREATED') {
      execution = await this.transitionExecution(execution.executionId, 'VALIDATING', 'REQUEST_VALIDATED');
    } else if (execution.status === 'APPROVAL_REQUIRED') {
      execution = await this.transitionExecution(execution.executionId, 'AUTHORIZATION_PENDING', 'APPROVAL_RECHECK');
    }

    if (execution.status === 'VALIDATING') {
      if (execution.deadline.getTime() <= this.now()) {
        await this.expireExecution(execution.executionId, 'EXECUTION_TIMEOUT');
        return this.readResultByRef(executionRef, prepared.principalId);
      }
      execution = await this.transitionExecution(execution.executionId, 'AUTHORIZATION_PENDING', 'PLAN_VALIDATED');
    }

    if (execution.status !== 'AUTHORIZATION_PENDING' && execution.status !== 'RUNNING') {
      return this.readResult(execution, false);
    }

    if (execution.status === 'AUTHORIZATION_PENDING') {
      for (const step of prepared.orderedSteps) {
        let persistedStep = await this.findStep(execution.executionId, step.stepId);
        if (persistedStep.status === 'READY' || persistedStep.status === 'COMPLETED') continue;
        if (['FAILED', 'SKIPPED', 'CANCELLED', 'EXPIRED'].includes(persistedStep.status)) {
          return this.readResult(execution, false);
        }
        if (persistedStep.status === 'PENDING') {
          persistedStep = await this.transitionStep(execution.executionId, step.stepId, 'VALIDATING', 'STEP_VALIDATED');
        }
        if (persistedStep.status === 'APPROVAL_REQUIRED') {
          persistedStep = await this.transitionStep(execution.executionId, step.stepId, 'AUTHORIZATION_PENDING', 'APPROVAL_RECHECK');
        } else if (persistedStep.status === 'VALIDATING') {
          persistedStep = await this.transitionStep(execution.executionId, step.stepId, 'AUTHORIZATION_PENDING', 'STEP_VALIDATED');
        }

        const check = await this.authorizeStep(execution, prepared, step, approverAuthenticationContextRef);
        if (check.waitingForApproval) {
          await this.transitionStep(execution.executionId, step.stepId, 'APPROVAL_REQUIRED', 'APPROVAL_REQUIRED', {
            authorizationDecisionRef: check.decisionRef
          });
          execution = await this.transitionExecution(execution.executionId, 'APPROVAL_REQUIRED', 'APPROVAL_REQUIRED');
          return this.readResult(execution, false);
        }
        if (!check.allowed) {
          await this.transitionStep(execution.executionId, step.stepId, 'FAILED', check.errorCode ?? 'EXECUTION_AUTHORIZATION_DENIED', {
            authorizationDecisionRef: check.decisionRef,
            errorCode: check.errorCode ?? 'EXECUTION_AUTHORIZATION_DENIED'
          });
          await this.skipRemainingSteps(execution.executionId, step.stepId);
          await this.failExecution(execution.executionId, check.errorCode ?? 'EXECUTION_AUTHORIZATION_DENIED');
          this.releaseExecutionContext(executionRef);
          return this.readResultByRef(executionRef, prepared.principalId);
        }
        await this.transitionStep(execution.executionId, step.stepId, 'READY', 'AUTHORIZATION_ALLOWED', {
          authorizationDecisionRef: check.decisionRef
        });
      }
      execution = await this.transitionExecution(execution.executionId, 'READY', 'AUTHORIZATION_ALLOWED');
    }

    const controller = new AbortController();
    const active: ActiveRun = {
      controller,
      adapter: prepared.adapter,
      currentStepId: null,
      operationStarted: false,
      cancellationConfirmed: false,
      cancellationCompletion: null,
      completion: Promise.resolve(this.readResult(execution, false))
    };
    const run = this.runReadyExecution(execution.executionId, executionRef, prepared, active, approverAuthenticationContextRef);
    active.completion = run;
    this.activeRuns.set(executionRef, active);
    try {
      return await run;
    } finally {
      if (this.activeRuns.get(executionRef) === active) this.activeRuns.delete(executionRef);
    }
  }

  private async authorizeStep(
    execution: AgentExecutionModel,
    prepared: PreparedRequest,
    step: AgentPlanStep,
    approverAuthenticationContextRef?: string
  ): Promise<AuthorizationCheck> {
    const definition = prepared.agents.get(step.agentId);
    const capability = definition?.capabilities.find((item) => item.capabilityId === step.capabilityId);
    if (!definition || definition.status !== 'ACTIVE' || definition.version !== prepared.plan.selectedAgents
      .find((agent) => agent.agentId === step.agentId)?.version || !capability) {
      return {
        allowed: false,
        waitingForApproval: false,
        decisionRef: null,
        errorCode: 'EXECUTION_CAPABILITY_UNSUPPORTED'
      };
    }

    const targets: Array<{
      permissionId: string;
      resource: AuthorizationResourceReference;
      action: AuthorizationAction;
    }> = [{
      permissionId: 'agent.execute',
      resource: { resourceType: 'AGENT' as const, resourceId: step.agentId },
      action: 'EXECUTE' as const
    }];
    const resourceReferences: AgentContextReference[] = [
      ...(step.resourceReferences ?? []),
      ...(prepared.request.conversationReference
        ? [{ type: 'CONVERSATION' as const, referenceId: prepared.request.conversationReference }]
        : []),
      ...(prepared.request.taskReference
        ? [{ type: 'TASK' as const, referenceId: prepared.request.taskReference }]
        : [])
    ];
    for (const permissionId of capability.requiredPermissions) {
      const permission = AUTHORIZATION_PERMISSION_DEFINITIONS.find((item) => item.permissionId === permissionId);
      if (!permission) {
        return { allowed: false, waitingForApproval: false, decisionRef: null, errorCode: 'EXECUTION_PLAN_INVALID' };
      }
      const matchingResources = resourceReferences
        .map((reference) => toAuthorizationResourceReference(reference))
        .filter((reference): reference is AuthorizationResourceReference =>
          reference !== null && reference.resourceType === permission.resourceType);
      if (!matchingResources.length) {
        targets.push({
          permissionId,
          resource: { resourceType: permission.resourceType, resourceId: step.agentId },
          action: permission.action
        });
      } else {
        for (const resource of matchingResources) {
          targets.push({ permissionId, resource, action: permission.action });
        }
      }
    }

    let decisionRef: string | null = null;
    for (const target of targets) {
      const request: AuthorizationDecisionRequest = {
        authenticationContextRef: this.retainedContexts.get(execution.executionRef) ?? '',
        resource: target.resource,
        action: target.action,
        permissionId: target.permissionId,
        correlationRef: `${execution.executionRef}:${step.stepId}:${target.permissionId}`.slice(0, 128),
        agentId: step.agentId
      };
      const decision = await this.dependencies.authorization.evaluate(request);
      decisionRef = decision.decisionId;
      if (decision.principalRef !== execution.requesterPrincipalId) {
        return {
          allowed: false,
          waitingForApproval: false,
          decisionRef,
          errorCode: 'EXECUTION_AUTHORIZATION_INDETERMINATE'
        };
      }
      if (decision.outcome === 'ALLOW') continue;
      if (decision.outcome === 'REQUIRES_APPROVAL') {
        const key = targetApprovalKey(execution.executionRef, step.stepId, target.permissionId, target.resource);
        const existingLink = await this.dependencies.models.AgentExecutionApproval.findOne({
          where: {
            executionId: execution.executionId,
            stepId: step.stepId,
            permissionId: target.permissionId,
            resourceType: target.resource.resourceType,
            resourceId: target.resource.resourceId
          },
          order: [['createdAt', 'DESC']]
        });
        if (existingLink) {
          const token = this.approvedTokens.get(key);
          if (token && token.expiresAt > this.now() && token.approvalId === existingLink.approvalId) continue;
          if (approverAuthenticationContextRef) {
            const validation = await this.dependencies.authorization.validateStoredApproval(
              existingLink.approvalId,
              approverAuthenticationContextRef,
              {
                action: target.action,
                resource: target.resource,
                requestedPermissions: [target.permissionId],
                agentId: step.agentId,
                requestedScope: 'RESOURCE'
              }
            );
            if (validation.valid && validation.approved) {
              const approval = await this.dependencies.models.AuthorizationApproval.findByPk(existingLink.approvalId);
              if (approval?.status === 'APPROVED' && approval.expiresAt.getTime() > this.now()) {
                this.approvedTokens.set(key, {
                  approvalId: existingLink.approvalId,
                  expiresAt: approval.expiresAt.getTime()
                });
                continue;
              }
            }
          }
          const approval = await this.dependencies.models.AuthorizationApproval.findByPk(existingLink.approvalId);
          if (approval?.status === 'PENDING') {
            return { allowed: false, waitingForApproval: true, decisionRef, errorCode: 'EXECUTION_APPROVAL_REQUIRED' };
          }
          return { allowed: false, waitingForApproval: false, decisionRef, errorCode: 'EXECUTION_APPROVAL_INVALID' };
        }

        const approval = await this.dependencies.authorization.requestApproval(
          request,
          'Agent execution step requires approval.'
        );
        await this.dependencies.models.sequelize.transaction(async (transaction) => {
          await AgentExecutionApprovalModel.create({
            executionApprovalId: randomUUID(),
            executionId: execution.executionId,
            stepId: step.stepId,
            approvalId: approval.approvalId,
            permissionId: target.permissionId,
            resourceType: target.resource.resourceType,
            resourceId: target.resource.resourceId,
            action: target.action,
            createdAt: new Date(this.now())
          }, { transaction });
          await this.createEvent(transaction, {
            executionId: execution.executionId,
            executionRef: execution.executionRef,
            stepId: step.stepId,
            eventType: 'APPROVAL_REQUESTED',
            previousState: 'AUTHORIZATION_PENDING',
            nextState: 'APPROVAL_REQUIRED',
            reasonCode: 'APPROVAL_REQUIRED'
          });
        });
        return { allowed: false, waitingForApproval: true, decisionRef, errorCode: 'EXECUTION_APPROVAL_REQUIRED' };
      }
      return {
        allowed: false,
        waitingForApproval: false,
        decisionRef,
        errorCode: decision.outcome === 'INDETERMINATE'
          ? 'EXECUTION_AUTHORIZATION_INDETERMINATE'
          : 'EXECUTION_AUTHORIZATION_DENIED'
      };
    }
    return { allowed: true, waitingForApproval: false, decisionRef, errorCode: null };
  }

  private async runReadyExecution(
    executionId: string,
    executionRef: string,
    prepared: PreparedRequest,
    active: ActiveRun,
    approverAuthenticationContextRef?: string
  ): Promise<AgentExecutionResult> {
    let execution = await this.dependencies.models.AgentExecution.findByPk(executionId);
    if (!execution) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
    if (isExecutionTerminal(execution.status)) return this.readResult(execution, false);
    if (execution.status === 'CANCELLING') {
      return this.finishCancellation(execution, executionRef, prepared.principalId, active);
    }
    try {
      execution = await this.transitionExecution(executionId, 'RUNNING', 'EXECUTION_STARTED');
    } catch (error) {
      if (!(error instanceof AgentExecutionError) || error.code !== 'EXECUTION_INVALID_TRANSITION') throw error;
      const current = await this.dependencies.models.AgentExecution.findByPk(executionId);
      if (!current || !isExecutionTerminal(current.status)) throw error;
      return this.readResult(current, false);
    }
    const completedSteps = await this.dependencies.models.AgentExecutionStep.findAll({
      where: { executionId, status: 'COMPLETED' },
      attributes: ['outputBytes']
    });
    let totalOutputBytes = completedSteps.reduce((total, step) => total + step.outputBytes, 0);
    const outputs = new Map<string, AgentJsonValue>();

    for (const step of prepared.orderedSteps) {
      if (active.controller.signal.aborted) {
        return this.finishCancellation(execution, executionRef, prepared.principalId, active);
      }
      if (execution.deadline.getTime() <= this.now()) {
        await this.expireExecution(executionId, 'EXECUTION_TIMEOUT');
        this.releaseExecutionContext(executionRef);
        return this.readResultByRef(executionRef, prepared.principalId, outputs);
      }
      let stepRow = await this.findStep(executionId, step.stepId);
      if (stepRow.status === 'COMPLETED') continue;
      for (const dependency of step.dependsOn) {
        const dependencyRow = await this.findStep(executionId, dependency);
        if (dependencyRow.status !== 'COMPLETED') {
          await this.skipRemainingSteps(executionId, step.stepId);
          await this.failExecution(executionId, 'EXECUTION_STEP_FAILED');
          this.releaseExecutionContext(executionRef);
          return this.readResultByRef(executionRef, prepared.principalId, outputs);
        }
      }

      stepRow = await this.transitionStep(executionId, step.stepId, 'AUTHORIZATION_PENDING', 'STEP_REAUTHORIZATION');
      const check = await this.authorizeStep(execution, prepared, step, approverAuthenticationContextRef);
      if (check.waitingForApproval) {
        await this.transitionStep(executionId, step.stepId, 'APPROVAL_REQUIRED', 'APPROVAL_REQUIRED', {
          authorizationDecisionRef: check.decisionRef
        });
        await this.transitionExecution(executionId, 'PAUSED', 'APPROVAL_REQUIRED');
        await this.transitionExecution(executionId, 'AUTHORIZATION_PENDING', 'APPROVAL_RECHECK');
        await this.transitionExecution(executionId, 'APPROVAL_REQUIRED', 'APPROVAL_REQUIRED');
        return this.readResultByRef(executionRef, prepared.principalId, outputs);
      }
      if (!check.allowed) {
        await this.transitionStep(executionId, step.stepId, 'FAILED', check.errorCode ?? 'EXECUTION_AUTHORIZATION_DENIED', {
          authorizationDecisionRef: check.decisionRef,
          errorCode: check.errorCode ?? 'EXECUTION_AUTHORIZATION_DENIED'
        });
        await this.skipRemainingSteps(executionId, step.stepId);
        await this.failExecution(executionId, check.errorCode ?? 'EXECUTION_AUTHORIZATION_DENIED');
        this.releaseExecutionContext(executionRef);
        return this.readResultByRef(executionRef, prepared.principalId, outputs);
      }
      await this.transitionStep(executionId, step.stepId, 'READY', 'AUTHORIZATION_ALLOWED', {
        authorizationDecisionRef: check.decisionRef
      });

      const definition = prepared.agents.get(step.agentId);
      const capability = definition?.capabilities.find((item) => item.capabilityId === step.capabilityId);
      if (!definition || definition.status !== 'ACTIVE' || !capability) {
        await this.failStepAndExecution(executionId, executionRef, step.stepId, 'EXECUTION_CAPABILITY_UNSUPPORTED');
        this.releaseExecutionContext(executionRef);
        return this.readResultByRef(executionRef, prepared.principalId, outputs);
      }
      let completed = false;
      while (!completed) {
        if (active.controller.signal.aborted) {
          return this.finishCancellation(execution, executionRef, prepared.principalId, active);
        }
        try {
          await this.consumeExecutionUnit(executionId);
        } catch (error) {
          if (!(error instanceof AgentExecutionError) || error.code !== 'EXECUTION_LIMIT_EXCEEDED') throw error;
          await this.transitionStep(executionId, step.stepId, 'FAILED', 'EXECUTION_LIMIT_EXCEEDED', {
            errorCode: 'EXECUTION_LIMIT_EXCEEDED',
            completedAt: new Date(this.now())
          });
          await this.skipRemainingSteps(executionId, step.stepId);
          await this.failExecution(executionId, 'EXECUTION_LIMIT_EXCEEDED');
          this.releaseExecutionContext(executionRef);
          return this.readResultByRef(executionRef, prepared.principalId, outputs);
        }
        const stepStart = this.now();
        active.currentStepId = step.stepId;
        active.operationStarted = false;
        stepRow = await this.transitionStep(executionId, step.stepId, 'RUNNING', 'STEP_STARTED', {
          startedAt: new Date(stepStart),
          authorizationDecisionRef: check.decisionRef
        });
        if (active.controller.signal.aborted) {
          return this.finishCancellation(execution, executionRef, prepared.principalId, active);
        }
        try {
          const output = await this.executeWithTimeout(
            execution,
            executionRef,
            step,
            capability,
            prepared.request.budget,
            active.controller.signal,
            active
          );
          await prepared.adapter.validateResult(capability, output);
          if (!isAgentJsonValue(output)) throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
          const response: AgentResponse = {
            requestId: randomUUID(),
            agentId: step.agentId,
            contractVersion: AGENT_CONTRACT_VERSION,
            status: 'SUCCEEDED',
            result: output,
            warnings: [],
            evidenceReferences: [],
            completedAt: new Date(this.now()).toISOString(),
            durationMs: Math.max(0, this.now() - stepStart)
          };
          const request: AgentRequest = {
            requestId: response.requestId,
            agentId: step.agentId,
            capabilityId: step.capabilityId,
            contractVersion: AGENT_CONTRACT_VERSION,
            taskId: prepared.request.taskReference,
            correlationRef: prepared.request.requestId,
            taskDescription: prepared.plan.objective,
            input: step.input,
            contextReferences: step.resourceReferences ?? [],
            deadline: prepared.request.deadline,
            resourceBudgetRef: `execution:${executionRef}`.slice(0, 128),
            authorizationContextRef: this.retainedContexts.get(executionRef) ?? ''
          };
          validateAgentResponse(response, request, prepared.agents);
          const serializedOutput = JSON.stringify(output);
          if (typeof serializedOutput !== 'string') throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
          const outputBytes = Buffer.byteLength(serializedOutput, 'utf8');
          totalOutputBytes += outputBytes;
          if (outputBytes > prepared.request.budget.maxOutputBytes
            || totalOutputBytes > prepared.request.budget.maxOutputBytes) {
            throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
          }
          const outputRef = createOpaquePayloadReference();
          await this.transitionStep(executionId, step.stepId, 'COMPLETED', 'STEP_COMPLETED', {
            outputRef,
            outputBytes,
            durationMs: Math.max(0, this.now() - stepStart),
            completedAt: new Date(this.now())
          });
          outputs.set(step.stepId, output);
          completed = true;
        } catch (error) {
          if (error instanceof AgentExecutionError && error.code === 'EXECUTION_TIMEOUT') {
            const stopped = !active.operationStarted
              || await this.stopAdapterOperation(executionRef, step.stepId, active.controller, prepared.adapter);
            if (!stopped) {
              await this.transitionStep(executionId, step.stepId, 'FAILED', 'EXECUTION_RECOVERY_UNCERTAIN', {
                errorCode: 'EXECUTION_RECOVERY_UNCERTAIN',
                completedAt: new Date(this.now())
              });
              await this.skipRemainingSteps(executionId, step.stepId);
              await this.failExecution(executionId, 'EXECUTION_RECOVERY_UNCERTAIN');
              this.releaseExecutionContext(executionRef);
              return this.readResultByRef(executionRef, prepared.principalId, outputs);
            }
            await this.transitionStep(executionId, step.stepId, 'EXPIRED', 'EXECUTION_TIMEOUT', {
              errorCode: 'EXECUTION_TIMEOUT',
              completedAt: new Date(this.now())
            });
            await this.expireExecution(executionId, 'EXECUTION_TIMEOUT');
            this.releaseExecutionContext(executionRef);
            return this.readResultByRef(executionRef, prepared.principalId, outputs);
          }
          if (error instanceof AgentAdapterExecutionError && error.code === 'CAPABILITY_TIMEOUT') {
            const stopped = await this.stopAdapterOperation(executionRef, step.stepId, active.controller, prepared.adapter);
            if (!stopped) {
              await this.transitionStep(executionId, step.stepId, 'FAILED', 'EXECUTION_RECOVERY_UNCERTAIN', {
                errorCode: 'EXECUTION_RECOVERY_UNCERTAIN',
                completedAt: new Date(this.now())
              });
              await this.skipRemainingSteps(executionId, step.stepId);
              await this.failExecution(executionId, 'EXECUTION_RECOVERY_UNCERTAIN');
              this.releaseExecutionContext(executionRef);
              return this.readResultByRef(executionRef, prepared.principalId, outputs);
            }
          }
          if (error instanceof AgentAdapterExecutionError
            && error.code === 'DETERMINISTIC_CANCELLED'
            && active.cancellationCompletion) {
            const confirmed = await active.cancellationCompletion;
            if (confirmed) return this.finishCancellation(execution, executionRef, prepared.principalId, active);
          }
          if (error instanceof AgentAdapterExecutionError && error.retryable && error.idempotent
            && stepRow.retryCount < prepared.request.budget.maxRetriesPerStep
            && execution.deadline.getTime() > this.now()) {
            stepRow = await this.transitionStep(executionId, step.stepId, 'AUTHORIZATION_PENDING', 'STEP_RETRY', {
              retryCount: stepRow.retryCount + 1
            });
            const retryAuthorization = await this.authorizeStep(
              execution,
              prepared,
              step,
              approverAuthenticationContextRef
            );
            if (retryAuthorization.waitingForApproval) {
              await this.transitionStep(executionId, step.stepId, 'APPROVAL_REQUIRED', 'APPROVAL_REQUIRED', {
                authorizationDecisionRef: retryAuthorization.decisionRef
              });
              await this.transitionExecution(executionId, 'PAUSED', 'APPROVAL_REQUIRED');
              await this.transitionExecution(executionId, 'AUTHORIZATION_PENDING', 'APPROVAL_RECHECK');
              await this.transitionExecution(executionId, 'APPROVAL_REQUIRED', 'APPROVAL_REQUIRED');
              return this.readResultByRef(executionRef, prepared.principalId, outputs);
            }
            if (!retryAuthorization.allowed) {
              await this.transitionStep(executionId, step.stepId, 'FAILED', retryAuthorization.errorCode ?? 'EXECUTION_AUTHORIZATION_DENIED', {
                errorCode: retryAuthorization.errorCode ?? 'EXECUTION_AUTHORIZATION_DENIED'
              });
              await this.skipRemainingSteps(executionId, step.stepId);
              await this.failExecution(executionId, retryAuthorization.errorCode ?? 'EXECUTION_AUTHORIZATION_DENIED');
              this.releaseExecutionContext(executionRef);
              return this.readResultByRef(executionRef, prepared.principalId, outputs);
            }
            await this.transitionStep(executionId, step.stepId, 'READY', 'RETRY_AUTHORIZED', {
              authorizationDecisionRef: retryAuthorization.decisionRef
            });
            continue;
          }
          const code = error instanceof AgentExecutionError
            ? error.code
            : error instanceof AgentAdapterExecutionError
              ? 'EXECUTION_STEP_FAILED'
              : 'EXECUTION_ADAPTER_FAILURE';
          if (!(error instanceof AgentExecutionError) && !(error instanceof AgentAdapterExecutionError)) {
            this.dependencies.logger.error('agent_execution.adapter_failed', {
              executionRef,
              stepId: step.stepId,
              error: error instanceof Error ? error.name : 'UnknownError'
            });
          }
          await this.transitionStep(executionId, step.stepId, 'FAILED', code, {
            errorCode: code,
            completedAt: new Date(this.now()),
            durationMs: Math.max(0, this.now() - stepStart)
          });
          await this.skipRemainingSteps(executionId, step.stepId);
          await this.failExecution(executionId, code);
          this.releaseExecutionContext(executionRef);
          return this.readResultByRef(executionRef, prepared.principalId, outputs);
        } finally {
          active.currentStepId = null;
          active.operationStarted = false;
        }
      }
    }

    const latest = await this.dependencies.models.AgentExecution.findByPk(executionId);
    if (!latest) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
    const finalExecution = await this.transitionExecution(executionId, 'COMPLETED', 'EXECUTION_COMPLETED');
    this.releaseExecutionContext(executionRef);
    return this.readResult(finalExecution, false, outputs);
  }

  private async executeWithTimeout(
    execution: AgentExecutionModel,
    executionRef: string,
    step: AgentPlanStep,
    capability: AgentCapability,
    budget: AgentExecutionBudget,
    signal: AbortSignal,
    active: ActiveRun
  ): Promise<unknown> {
    const remaining = execution.deadline.getTime() - this.now();
    if (remaining <= 0) throw new AgentExecutionError('EXECUTION_TIMEOUT');
    const timeoutMs = Math.min(remaining, capability.limits.timeoutMs);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(remaining <= capability.limits.timeoutMs
          ? new AgentExecutionError('EXECUTION_TIMEOUT')
          : new AgentAdapterExecutionError('CAPABILITY_TIMEOUT', false, false));
      }, timeoutMs);
    });
    try {
      if (signal.aborted) {
        throw new AgentAdapterExecutionError('DETERMINISTIC_CANCELLED', false, true);
      }
      active.operationStarted = true;
      const output = await Promise.race([
        active.adapter.execute({
          executionRef,
          stepId: step.stepId,
          agentId: step.agentId,
          capabilityId: step.capabilityId,
          input: step.input,
          signal,
          deadline: new Date(Math.min(execution.deadline.getTime(), this.now() + capability.limits.timeoutMs))
        }),
        timeout
      ]);
      if (!isAgentJsonValue(output)) throw new AgentExecutionError('EXECUTION_ADAPTER_FAILURE');
      const serializedOutput = JSON.stringify(output);
      if (typeof serializedOutput !== 'string'
        || Buffer.byteLength(serializedOutput, 'utf8') > budget.maxOutputBytes) {
        throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
      }
      return output;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async finishCancellation(
    execution: AgentExecutionModel,
    executionRef: string,
    principalId: string,
    active: ActiveRun
  ): Promise<AgentExecutionResult> {
    const confirmed = active.cancellationCompletion
      ? await active.cancellationCompletion
      : active.cancellationConfirmed;
    if (!confirmed) {
      await this.failExecution(execution.executionId, 'EXECUTION_RECOVERY_UNCERTAIN');
      this.releaseExecutionContext(executionRef);
      return this.readResultByRef(executionRef, principalId);
    }
    const currentStepId = active.currentStepId;
    if (currentStepId) {
      const step = await this.findStep(execution.executionId, currentStepId);
      if (step.status === 'RUNNING') {
        await this.transitionStep(execution.executionId, currentStepId, 'CANCELLED', 'CANCEL_CONFIRMED', {
          errorCode: 'EXECUTION_CANCELLED',
          completedAt: new Date(this.now())
        });
      }
    }
    await this.cancelUnstartedSteps(execution.executionId);
    const latest = await this.dependencies.models.AgentExecution.findByPk(execution.executionId);
    if (latest && latest.status === 'CANCELLING') {
      await this.transitionExecution(execution.executionId, 'CANCELLED', 'CANCEL_CONFIRMED');
    }
    try {
      await this.cancelPendingApprovals(executionRef);
    } finally {
      this.releaseExecutionContext(executionRef);
    }
    return this.readResultByRef(executionRef, principalId);
  }

  private async stopAdapterOperation(
    executionRef: string,
    stepId: string,
    controller: AbortController,
    adapter: AgentExecutionAdapter
  ): Promise<boolean> {
    controller.abort();
    try {
      return await adapter.cancel(executionRef, stepId);
    } catch (error) {
      this.dependencies.logger.error('agent_execution.timeout_cancel_failed', {
        executionRef,
        stepId,
        error: error instanceof Error ? error.name : 'UnknownError'
      });
      return false;
    }
  }

  private async transitionExecution(
    executionId: string,
    nextState: AgentExecutionState,
    reasonCode: string
  ): Promise<AgentExecutionModel> {
    return this.dependencies.models.sequelize.transaction(async (transaction) => {
      const row = await this.dependencies.models.AgentExecution.findByPk(executionId, {
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!row) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
      assertExecutionTransition(row.status, nextState);
      const now = new Date(this.now());
      await row.update({
        status: nextState,
        ...(nextState === 'RUNNING' && !row.startedAt ? { startedAt: now } : {}),
        ...(TERMINAL_STATES.includes(nextState) ? { completedAt: now } : {}),
        ...(['FAILED', 'EXPIRED'].includes(nextState) ? { errorCode: reasonCode } : {})
      }, { transaction });
      await this.createEvent(transaction, {
        executionId,
        executionRef: row.executionRef,
        stepId: null,
        eventType: 'EXECUTION_TRANSITION',
        previousState: row.status,
        nextState,
        reasonCode
      });
      return row;
    });
  }

  private async transitionStep(
    executionId: string,
    stepId: string,
    nextState: AgentExecutionStepState,
    reasonCode: string,
    changes: Partial<Pick<AgentExecutionStepModel,
      'authorizationDecisionRef' | 'retryCount' | 'outputRef' | 'outputBytes' | 'errorCode'
      | 'startedAt' | 'completedAt' | 'durationMs'>> = {}
  ): Promise<AgentExecutionStepModel> {
    return this.dependencies.models.sequelize.transaction(async (transaction) => {
      const [execution, step] = await Promise.all([
        this.dependencies.models.AgentExecution.findByPk(executionId, { transaction, lock: transaction.LOCK.UPDATE }),
        this.dependencies.models.AgentExecutionStep.findOne({
          where: { executionId, stepId },
          transaction,
          lock: transaction.LOCK.UPDATE
        })
      ]);
      if (!execution || !step) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
      assertStepTransition(step.status, nextState);
      const now = new Date(this.now());
      const terminal = ['COMPLETED', 'FAILED', 'SKIPPED', 'CANCELLED', 'EXPIRED'].includes(nextState);
      await step.update({
        status: nextState,
        ...changes,
        ...(nextState === 'RUNNING' && !step.startedAt ? { startedAt: now } : {}),
        ...(terminal && !changes.completedAt ? { completedAt: now } : {}),
        ...(terminal && changes.durationMs === undefined && step.startedAt
          ? { durationMs: Math.max(0, now.getTime() - step.startedAt.getTime()) }
          : {})
      }, { transaction });
      await this.createEvent(transaction, {
        executionId,
        executionRef: execution.executionRef,
        stepId,
        eventType: 'STEP_TRANSITION',
        previousState: step.status,
        nextState,
        reasonCode
      });
      return step;
    });
  }

  private async consumeExecutionUnit(executionId: string): Promise<void> {
    await this.dependencies.models.sequelize.transaction(async (transaction) => {
      const execution = await this.dependencies.models.AgentExecution.findByPk(executionId, {
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!execution) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
      if (execution.executionUnitsConsumed >= execution.executionBudget) {
        throw new AgentExecutionError('EXECUTION_LIMIT_EXCEEDED');
      }
      await execution.update({
        executionUnitsConsumed: execution.executionUnitsConsumed + 1
      }, { transaction });
    });
  }

  private async failExecution(executionId: string, reasonCode: AgentExecutionErrorCode): Promise<void> {
    const row = await this.dependencies.models.AgentExecution.findByPk(executionId);
    if (!row || isExecutionTerminal(row.status)) return;
    await this.transitionExecution(executionId, 'FAILED', reasonCode);
  }

  private async failStepAndExecution(
    executionId: string,
    executionRef: string,
    stepId: string,
    reasonCode: AgentExecutionErrorCode
  ): Promise<void> {
    const step = await this.findStep(executionId, stepId);
    if (!['FAILED', 'COMPLETED', 'SKIPPED', 'CANCELLED', 'EXPIRED'].includes(step.status)) {
      await this.transitionStep(executionId, stepId, 'FAILED', reasonCode, { errorCode: reasonCode });
    }
    await this.skipRemainingSteps(executionId, stepId);
    await this.failExecution(executionId, reasonCode);
    this.releaseExecutionContext(executionRef);
  }

  private async expireExecution(executionId: string, reasonCode: AgentExecutionErrorCode): Promise<void> {
    const execution = await this.dependencies.models.AgentExecution.findByPk(executionId);
    if (!execution || isExecutionTerminal(execution.status)) return;
    const steps = await this.dependencies.models.AgentExecutionStep.findAll({ where: { executionId } });
    for (const step of steps) {
      if (!ACTIVE_STEP_STATES.includes(step.status)) continue;
      await this.transitionStep(executionId, step.stepId, 'EXPIRED', reasonCode, { errorCode: reasonCode });
    }
    await this.transitionExecution(executionId, 'EXPIRED', reasonCode);
  }

  private async skipRemainingSteps(executionId: string, failedStepId: string): Promise<void> {
    const steps = await this.dependencies.models.AgentExecutionStep.findAll({ where: { executionId } });
    for (const step of steps) {
      if (step.stepId === failedStepId || !ACTIVE_STEP_STATES.includes(step.status)) continue;
      await this.transitionStep(executionId, step.stepId, 'SKIPPED', 'DEPENDENCY_NOT_COMPLETED');
    }
  }

  private async cancelUnstartedSteps(executionId: string): Promise<void> {
    const steps = await this.dependencies.models.AgentExecutionStep.findAll({ where: { executionId } });
    for (const step of steps) {
      if (!ACTIVE_STEP_STATES.includes(step.status)) continue;
      await this.transitionStep(executionId, step.stepId, 'CANCELLED', 'CANCEL_CONFIRMED', {
        errorCode: 'EXECUTION_CANCELLED'
      });
    }
  }

  private async cancelPendingApprovals(executionRef: string): Promise<void> {
    const execution = await this.dependencies.models.AgentExecution.findOne({ where: { executionRef } });
    const authenticationContextRef = this.retainedContexts.get(executionRef);
    if (!execution || !authenticationContextRef) return;
    const links = await this.dependencies.models.AgentExecutionApproval.findAll({
      where: { executionId: execution.executionId }
    });
    for (const link of links) {
      const approval = await this.dependencies.models.AuthorizationApproval.findByPk(link.approvalId);
      if (approval?.status !== 'PENDING') continue;
      const cancelled = await this.dependencies.authorization.transitionApproval(
        link.approvalId,
        'CANCELLED',
        authenticationContextRef
      );
      if (!cancelled) {
        const latest = await this.dependencies.models.AuthorizationApproval.findByPk(link.approvalId);
        if (latest?.status === 'PENDING') {
          this.dependencies.logger.warn('agent_execution.approval_cancel_not_confirmed', {
            executionRef,
            approvalId: link.approvalId
          });
        }
      }
    }
  }

  private async createEvent(
    transaction: Transaction,
    event: {
      executionId: string;
      executionRef: string;
      stepId: string | null;
      eventType: 'EXECUTION_TRANSITION' | 'STEP_TRANSITION' | 'APPROVAL_REQUESTED' | 'RECOVERY';
      previousState: string | null;
      nextState: string | null;
      reasonCode: string;
    }
  ): Promise<void> {
    await AgentExecutionEventModel.create({
      eventId: randomUUID(),
      executionId: event.executionId,
      stepId: event.stepId,
      eventType: event.eventType,
      previousState: event.previousState,
      nextState: event.nextState,
      reasonCode: event.reasonCode.slice(0, 64),
      correlationId: event.executionRef,
      occurredAt: new Date(this.now()),
      createdAt: new Date(this.now())
    }, { transaction });
  }

  private async findStep(executionId: string, stepId: string): Promise<AgentExecutionStepModel> {
    const step = await this.dependencies.models.AgentExecutionStep.findOne({ where: { executionId, stepId } });
    if (!step) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
    return step;
  }

  private async findOwnedExecution(executionRef: string, principalId: string): Promise<AgentExecutionModel> {
    const row = await this.dependencies.models.AgentExecution.findOne({
      where: { executionRef, requesterPrincipalId: principalId }
    });
    if (!row) throw new AgentExecutionError('EXECUTION_NOT_FOUND');
    return row;
  }

  private async readResultByRef(
    executionRef: string,
    principalId: string,
    outputs = new Map<string, AgentJsonValue>()
  ): Promise<AgentExecutionResult> {
    const row = await this.findOwnedExecution(executionRef, principalId);
    return this.readResult(row, false, outputs);
  }

  private async readResult(
    execution: AgentExecutionModel,
    replayed: boolean,
    outputs = new Map<string, AgentJsonValue>()
  ): Promise<AgentExecutionResult> {
    const steps = await this.dependencies.models.AgentExecutionStep.findAll({
      where: { executionId: execution.executionId },
      order: [['createdAt', 'ASC']]
    });
    return {
      schemaVersion: '1.0',
      executionRef: execution.executionRef,
      state: execution.status,
      steps: steps.map((step) => ({
        stepId: step.stepId,
        status: step.status,
        inputRef: step.inputRef,
        outputRef: step.outputRef,
        ...(outputs.has(step.stepId) ? { output: outputs.get(step.stepId) } : {}),
        errorCode: step.errorCode
      })),
      errorCode: execution.errorCode,
      replayed
    };
  }

  private async createApprovalToken(
    executionRef: string,
    link: AgentExecutionApprovalModel,
    approval: AuthorizationApprovalModel
  ): Promise<void> {
    this.approvedTokens.set(approvalTokenKey(executionRef, link), {
      approvalId: approval.approvalId,
      expiresAt: approval.expiresAt.getTime()
    });
  }

  private releaseExecutionContext(executionRef: string): void {
    this.pendingPlans.delete(executionRef);
    this.approvedTokens.forEach((_token, key) => {
      if (key.startsWith(`${executionRef}\u0000`)) this.approvedTokens.delete(key);
    });
    const contextRef = this.retainedContexts.get(executionRef);
    if (contextRef) {
      this.retainedContexts.delete(executionRef);
      this.dependencies.authenticationContexts.release(contextRef);
    }
  }
}

function validateLimits(limits: AgentExecutionLimits): void {
  const maximums = DEFAULT_AGENT_EXECUTION_LIMITS;
  if (!Number.isSafeInteger(limits.maxSteps) || limits.maxSteps < 1 || limits.maxSteps > maximums.maxSteps
    || !Number.isSafeInteger(limits.maxDurationMs) || limits.maxDurationMs < 1 || limits.maxDurationMs > maximums.maxDurationMs
    || !Number.isSafeInteger(limits.maxRetriesPerStep) || limits.maxRetriesPerStep < 0
      || limits.maxRetriesPerStep > maximums.maxRetriesPerStep
    || !Number.isSafeInteger(limits.maxInputBytes) || limits.maxInputBytes < 1
      || limits.maxInputBytes > maximums.maxInputBytes
    || !Number.isSafeInteger(limits.maxOutputBytes) || limits.maxOutputBytes < 1
      || limits.maxOutputBytes > maximums.maxOutputBytes
    || !Number.isSafeInteger(limits.maxExecutionUnits) || limits.maxExecutionUnits < 1
      || limits.maxExecutionUnits > maximums.maxExecutionUnits
    || !Number.isSafeInteger(limits.maxConcurrentPerPrincipal) || limits.maxConcurrentPerPrincipal < 1
      || limits.maxConcurrentPerPrincipal > maximums.maxConcurrentPerPrincipal) {
    throw new AgentExecutionError('EXECUTION_REQUEST_INVALID');
  }
}

function assertSameIdempotentRequest(execution: AgentExecutionModel, request: AgentExecutionRequest): void {
  if (execution.requestFingerprint !== requestFingerprint(request)
    || execution.requestId !== request.requestId || execution.agentId !== request.agentId
    || execution.agentVersion !== request.agentVersion || execution.requestedCapability !== request.requestedCapability
    || execution.planId !== request.plan.planId) {
    throw new AgentExecutionError('EXECUTION_IDEMPOTENCY_CONFLICT');
  }
}

function requestFingerprint(request: AgentExecutionRequest): string {
  const canonical = canonicalJson(request);
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) =>
      `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function isSingleCapabilityPlan(
  request: AgentExecutionRequest,
  resolution: AgentCatalogExecutionResolution
): boolean {
  const plan = request.plan as unknown;
  if (!isRecord(plan) || !Array.isArray(plan.selectedAgents) || plan.selectedAgents.length !== 1
    || !Array.isArray(plan.steps) || plan.steps.length === 0) return false;
  const selected = plan.selectedAgents[0];
  if (!isRecord(selected) || selected.agentId !== resolution.agentId || selected.version !== resolution.version) {
    return false;
  }
  return plan.steps.every((step) => isRecord(step)
    && step.agentId === resolution.agentId
    && step.capabilityId === resolution.capabilityId);
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function planSnapshot(plan: AgentPlan, orderedSteps: readonly AgentPlanStep[]): AgentJsonValue {
  return {
    planId: plan.planId,
    taskId: plan.taskId,
    contractVersion: plan.contractVersion,
    selectedAgents: plan.selectedAgents.map((agent) => ({ agentId: agent.agentId, version: agent.version })),
    steps: orderedSteps.map((step) => ({
      stepId: step.stepId,
      agentId: step.agentId,
      capabilityId: step.capabilityId,
      dependsOn: [...step.dependsOn],
      requiredPermissions: [...step.requiredPermissions],
      resourceReferences: (step.resourceReferences ?? []).map((reference) => ({
        type: reference.type,
        referenceId: reference.referenceId
      }))
    }))
  };
}

function topologicallyOrder(steps: readonly AgentPlanStep[]): AgentPlanStep[] {
  const index = new Map(steps.map((step, position) => [step.stepId, position]));
  const pending = new Map(steps.map((step) => [step.stepId, step]));
  const emitted = new Set<string>();
  const ordered: AgentPlanStep[] = [];
  while (pending.size) {
    const next = [...pending.values()]
      .filter((step) => step.dependsOn.every((dependency) => emitted.has(dependency)))
      .sort((left, right) => (index.get(left.stepId) ?? 0) - (index.get(right.stepId) ?? 0))[0];
    if (!next) throw new AgentExecutionError('EXECUTION_PLAN_INVALID');
    pending.delete(next.stepId);
    emitted.add(next.stepId);
    ordered.push(next);
  }
  return ordered;
}

function targetApprovalKey(
  executionRef: string,
  stepId: string,
  permissionId: string,
  resource: AuthorizationResourceReference
): string {
  return `${executionRef}\u0000${stepId}\u0000${permissionId}\u0000${resource.resourceType}\u0000${resource.resourceId}`;
}

function approvalTokenKey(executionRef: string, link: AgentExecutionApprovalModel): string {
  return targetApprovalKey(executionRef, link.stepId, link.permissionId, {
    resourceType: link.resourceType as AuthorizationResourceReference['resourceType'],
    resourceId: link.resourceId
  });
}

function mapAgentContractError(code: AgentContractError['code']): AgentExecutionErrorCode {
  if (code === 'AGENT_NOT_FOUND') return 'EXECUTION_AGENT_NOT_FOUND';
  if (code === 'AGENT_DISABLED') return 'EXECUTION_AGENT_DISABLED';
  if (code === 'AGENT_CAPABILITY_UNSUPPORTED') return 'EXECUTION_CAPABILITY_UNSUPPORTED';
  return 'EXECUTION_PLAN_INVALID';
}

function isAgentJsonValue(value: unknown, depth = 0): value is AgentJsonValue {
  if (depth > 12) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 1_000 && value.every((item) => isAgentJsonValue(item, depth + 1));
  if (!value || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value) as object | null;
  if (prototype !== Object.prototype && prototype !== null) return false;
  return Object.values(value).every((item) => isAgentJsonValue(item, depth + 1));
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
