import { createHash } from 'node:crypto';
import { Op, UniqueConstraintError } from 'sequelize';
import type { Transaction } from 'sequelize';
import type { ModelRegistry } from '../../database/models/index.js';
import type { Logger } from '../../logging/logger.js';
import {
  AgentContractError,
  validateAgentPlanStructure,
  type AgentJsonValue,
  type AgentPlan,
  type AgentPlanStep,
  type AgentRegistryLookup
} from '../agents/agent.contract.js';
import {
  AgentCatalogError,
  type AgentCatalogExecutionResolution
} from '../agents/agent-catalog.contract.js';
import type { AgentExecutionRequest } from '../agent-execution/agent-execution.contract.js';
import { AgentExecutionError } from '../agent-execution/agent-execution.contract.js';
import {
  AgentInvocationError,
  type AgentInvocationResult,
  type AgentInvocationService
} from '../agent-invocation/agent-invocation.service.js';
import {
  toAuthorizationResourceReference,
  type TrustedAuthorizationComposition
} from '../authorization/trusted-authorization.composition.js';
import type { AuthorizationResourceReference } from '../authorization/authorization.service.js';
import type { SpecialistAssignment, SpecialistOutputHandoff } from '../supervisor-planning/supervisor-planning.contract.js';
import {
  assertMultiAgentRunTransition,
  assertMultiAgentStepTransition,
  MultiAgentExecutionError,
  parseMultiAgentExecutionRequest,
  serializedAgentJsonBytes,
  type MultiAgentExecutionRequest,
  type MultiAgentExecutionResult,
  type MultiAgentRunState,
  type MultiAgentStepResult,
  type MultiAgentStepState
} from './multi-agent-execution.contract.js';
import type { MultiAgentRunModel } from '../../database/models/multi-agent-run.model.js';
import type { MultiAgentRunStepModel } from '../../database/models/multi-agent-run-step.model.js';
import type { MultiAgentRunEventType } from '../../database/models/multi-agent-run-event.model.js';

const RECOVERABLE_RUN_STATES: readonly MultiAgentRunState[] = [
  'PENDING', 'RUNNING', 'CANCELLING', 'WAITING_FOR_APPROVAL'
];
const MAX_RECOVERY_BATCH = 500;

export interface MultiAgentExecutionServiceDependencies {
  models: ModelRegistry;
  invocation: Pick<AgentInvocationService, 'resolveForPlan' | 'invokeWithOutputs' | 'cancel'>;
  authorization: Pick<TrustedAuthorizationComposition, 'resolveTrustedPrincipal' | 'resolveTrustedResource'>;
  logger: Logger;
  now?: () => number;
}

interface ValidatedPlan {
  plan: AgentPlan;
  assignments: ReadonlyMap<string, SpecialistAssignment>;
  resolutions: ReadonlyMap<string, AgentCatalogExecutionResolution>;
  outputHandoffs: readonly SpecialistOutputHandoff[];
}

interface RunCreation {
  runId: string;
  replayed: boolean;
}

interface StepCompletion {
  budgetExceeded: boolean;
}

export class MultiAgentExecutionService {
  private readonly now: () => number;

  constructor(private readonly dependencies: MultiAgentExecutionServiceDependencies) {
    this.now = dependencies.now ?? Date.now;
  }

  async execute(value: unknown, authenticationContextRef: string): Promise<MultiAgentExecutionResult> {
    const request = parseMultiAgentExecutionRequest(value);
    const principalId = await this.resolvePrincipal(authenticationContextRef);
    const fingerprint = requestFingerprint(request);

    const existing = await this.findExisting(principalId, request.idempotencyKey);
    if (existing) return this.readRun(existing, fingerprint);

    const validated = await this.validatePlan(request, principalId, authenticationContextRef);
    const creation = await this.createRun(request, principalId, fingerprint, validated);
    if (creation.replayed) {
      const replay = await this.findOwnedRun(creation.runId, principalId);
      return this.readRun(replay, fingerprint);
    }

    try {
      return await this.executeSteps(request, principalId, authenticationContextRef, validated);
    } catch (error) {
      const errorCode = error instanceof MultiAgentExecutionError
        ? error.code
        : 'MULTI_AGENT_STEP_INVOCATION_FAILED';
      this.dependencies.logger.error('multi_agent_execution.failed', {
        runId: request.runId,
        errorCode,
        errorType: error instanceof Error ? error.name : 'UnknownError'
      });
      await this.failRun(request.runId, errorCode);
      return this.getOwnedRun(request.runId, authenticationContextRef);
    }
  }

  async getRun(runId: string, authenticationContextRef: string): Promise<MultiAgentExecutionResult> {
    if (!isUuid(runId)) throw new MultiAgentExecutionError('MULTI_AGENT_RUN_NOT_FOUND');
    const principalId = await this.resolvePrincipal(authenticationContextRef);
    const run = await this.findOwnedRun(runId, principalId);
    return this.readRun(run, null);
  }

  async cancel(
    runId: string,
    authenticationContextRef: string
  ): Promise<import('./multi-agent-execution.contract.js').MultiAgentCancellationResult> {
    if (!isUuid(runId)) throw new MultiAgentExecutionError('MULTI_AGENT_RUN_NOT_FOUND');
    const principalId = await this.resolvePrincipal(authenticationContextRef);
    const transaction = await this.dependencies.models.sequelize.transaction();
    let childInvocationRef: string | null = null;
    let previousState: MultiAgentRunState | null = null;
    try {
      const run = await this.dependencies.models.MultiAgentRun.findOne({
        where: { runId, requesterPrincipalId: principalId },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!run) throw new MultiAgentExecutionError('MULTI_AGENT_RUN_NOT_FOUND');
      previousState = run.status;
      if (run.status === 'WAITING_FOR_APPROVAL') {
        assertMultiAgentRunTransition(run.status, 'CANCELLING');
        const step = await this.dependencies.models.MultiAgentRunStep.findOne({
          where: { runId, status: 'WAITING_FOR_APPROVAL' },
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        childInvocationRef = step?.invocationReference ?? null;
        await run.update({ status: 'CANCELLING', updatedAt: new Date(this.now()) }, { transaction });
        await this.addEvent(transaction, runId, null, 'RUN_TRANSITION', run.status, 'CANCELLING',
          'CANCEL_REQUESTED');
      } else if (run.status === 'RUNNING') {
        assertMultiAgentRunTransition(run.status, 'CANCELLING');
        await run.update({ status: 'CANCELLING', updatedAt: new Date(this.now()) }, { transaction });
        await this.addEvent(transaction, runId, null, 'RUN_TRANSITION', run.status, 'CANCELLING',
          'CANCEL_REQUESTED');
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    let requested = previousState === 'RUNNING' || previousState === 'WAITING_FOR_APPROVAL';
    let confirmed = false;
    if (previousState === 'WAITING_FOR_APPROVAL' && childInvocationRef) {
      const child = await this.dependencies.invocation.cancel(childInvocationRef, authenticationContextRef);
      requested = child.requested;
      confirmed = child.confirmed;
      if (confirmed) await this.completeWaitingCancellation(runId);
    }
    if (previousState === 'RUNNING') {
      confirmed = false;
    }
    return {
      requested,
      confirmed,
      run: await this.getOwnedRun(runId, authenticationContextRef)
    };
  }

  async reconcileInterruptedRuns(limit = 100): Promise<number> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_RECOVERY_BATCH) {
      throw new MultiAgentExecutionError('MULTI_AGENT_REQUEST_INVALID');
    }
    const candidates = await this.dependencies.models.MultiAgentRun.findAll({
      where: { status: { [Op.in]: [...RECOVERABLE_RUN_STATES] } },
      order: [['createdAt', 'ASC']],
      limit
    });
    let reconciled = 0;
    for (const candidate of candidates) {
      const transaction = await this.dependencies.models.sequelize.transaction();
      try {
        const run = await this.dependencies.models.MultiAgentRun.findByPk(candidate.runId, {
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (!run || !RECOVERABLE_RUN_STATES.includes(run.status)) {
          await transaction.commit();
          continue;
        }
        const steps = await this.dependencies.models.MultiAgentRunStep.findAll({
          where: { runId: run.runId },
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        for (const step of steps) {
          if (step.status === 'PENDING') {
            await this.transitionStep(transaction, step, 'SKIPPED', 'MULTI_AGENT_RECOVERY_INTERRUPTED');
          } else if (step.status === 'RUNNING' || step.status === 'WAITING_FOR_APPROVAL') {
            await this.transitionStep(transaction, step, 'FAILED', 'MULTI_AGENT_RECOVERY_INTERRUPTED');
          }
        }
        assertMultiAgentRunTransition(run.status, 'INTERRUPTED');
        await run.update({
          status: 'INTERRUPTED',
          errorCode: 'MULTI_AGENT_RECOVERY_INTERRUPTED',
          completedAt: new Date(this.now()),
          updatedAt: new Date(this.now())
        }, { transaction });
        await this.addEvent(transaction, run.runId, null, 'RECOVERY', run.status, 'INTERRUPTED',
          'MULTI_AGENT_RECOVERY_INTERRUPTED');
        await transaction.commit();
        reconciled += 1;
      } catch (error) {
        await transaction.rollback();
        throw error;
      }
    }
    return reconciled;
  }

  private async resolvePrincipal(authenticationContextRef: string): Promise<string> {
    let principalId: string | null;
    try {
      principalId = await this.dependencies.authorization.resolveTrustedPrincipal(authenticationContextRef);
    } catch {
      principalId = null;
    }
    if (!principalId) throw new MultiAgentExecutionError('MULTI_AGENT_AUTHENTICATION_REQUIRED');
    return principalId;
  }

  private async findExisting(
    principalId: string,
    idempotencyKey: string
  ): Promise<MultiAgentRunModel | null> {
    return this.dependencies.models.MultiAgentRun.findOne({
      where: { requesterPrincipalId: principalId, idempotencyKey }
    });
  }

  private async findOwnedRun(runId: string, principalId: string): Promise<MultiAgentRunModel> {
    const run = await this.dependencies.models.MultiAgentRun.findOne({
      where: { runId, requesterPrincipalId: principalId }
    });
    if (!run) throw new MultiAgentExecutionError('MULTI_AGENT_RUN_NOT_FOUND');
    return run;
  }

  private async getOwnedRun(
    runId: string,
    authenticationContextRef: string
  ): Promise<MultiAgentExecutionResult> {
    const principalId = await this.resolvePrincipal(authenticationContextRef);
    const run = await this.findOwnedRun(runId, principalId);
    return this.readRun(run, null);
  }

  private async readRun(
    run: MultiAgentRunModel,
    expectedFingerprint: string | null
  ): Promise<MultiAgentExecutionResult> {
    if (expectedFingerprint !== null && run.requestFingerprint !== expectedFingerprint) {
      throw new MultiAgentExecutionError('MULTI_AGENT_IDEMPOTENCY_CONFLICT');
    }
    const steps = await this.dependencies.models.MultiAgentRunStep.findAll({
      where: { runId: run.runId },
      order: [['stepIndex', 'ASC']]
    });
    return {
      schemaVersion: '1.0',
      runId: run.runId,
      planId: run.planId,
      planVersion: '1.0',
      status: run.status,
      steps: steps.map(toStepResult),
      startedAt: run.startedAt?.toISOString() ?? null,
      completedAt: run.completedAt?.toISOString() ?? null,
      errorCode: run.errorCode,
      replayed: expectedFingerprint !== null
    };
  }

  private async validatePlan(
    request: MultiAgentExecutionRequest,
    principalId: string,
    authenticationContextRef: string
  ): Promise<ValidatedPlan> {
    const planResult = request.plan as unknown;
    if (!isSupervisorPlanningResult(planResult)) {
      throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
    }
    if (planResult.principalReference !== principalId) {
      throw new MultiAgentExecutionError('MULTI_AGENT_OWNERSHIP_DENIED');
    }
    if (planResult.planVersion !== request.planVersion
      || planResult.status !== 'READY_FOR_LATER_EXECUTION'
      || planResult.validation.structurallyValid !== true
      || planResult.validation.authorizationEvaluated !== true
      || planResult.validation.readyForLaterExecution !== true
      || planResult.issues.length !== 0 || planResult.clarificationQuestions.length !== 0
      || !planResult.plan || planResult.plan.status !== 'READY'
      || planResult.plan.planId !== planResult.planId
      || planResult.assignments.length !== planResult.plan.steps.length
      || planResult.plan.steps.length > request.budget.maxSteps
      || planResult.plan.steps.length > 8) {
      throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
    }

    if (!Array.isArray(planResult.plan.steps)
      || !planResult.plan.steps.every(isAgentPlanStepShape)
      || !Array.isArray(planResult.plan.expectedOutputs)
      || planResult.plan.expectedOutputs.length !== planResult.plan.steps.length
      || !Array.isArray(planResult.dependencies)
      || !dependenciesMatch(planResult.dependencies, planResult.plan.steps)) {
      throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
    }
    const planSteps = planResult.plan.steps;
    const assignments = new Map<string, SpecialistAssignment>();
    const seenAssignments = new Set<string>();
    for (const assignment of planResult.assignments) {
      if (!isSpecialistAssignment(assignment)
        || assignment.authorization.outcome !== 'ALLOW'
        || assignment.failureBehavior !== 'STOP_REMAINING_STEPS_ON_FAILURE'
        || assignment.stepId !== assignment.taskId
        || seenAssignments.has(assignment.stepId)) {
        throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
      }
      seenAssignments.add(assignment.stepId);
      assignments.set(assignment.stepId, assignment);
    }

    const orderedSteps = topologicallyOrder(planSteps);
    if (orderedSteps.some((step, index) => planSteps[index]?.stepId !== step.stepId)) {
      throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
    }
    const capabilityResolutions = new Map<string, AgentCatalogExecutionResolution>();
    const resolutions = new Map<string, AgentCatalogExecutionResolution>();
    for (const step of planSteps) {
      const assignment = assignments.get(step.stepId);
      if (!assignment || assignment.agentId !== step.agentId
        || assignment.capabilityId !== step.capabilityId
        || !sameStrings(assignment.dependsOn, step.dependsOn)
        || !sameStrings(assignment.requiredPermissions, step.requiredPermissions)
        || assignment.expectedOutput !== planResult.plan.expectedOutputs[planSteps.indexOf(step)]) {
        throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
      }
      const key = `${assignment.agentId}:${assignment.agentVersion}:${assignment.capabilityId}`;
      let resolution = capabilityResolutions.get(key);
      if (!resolution) {
        try {
          resolution = await this.dependencies.invocation.resolveForPlan(
            assignment.agentId,
            assignment.agentVersion,
            assignment.capabilityId,
            authenticationContextRef
          );
        } catch (error) {
          if (error instanceof AgentCatalogError || error instanceof AgentInvocationError) {
            throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
          }
          throw error;
        }
        if (resolution.adapterType !== 'DETERMINISTIC_TEST'
          || resolution.agentId !== assignment.agentId
          || resolution.version !== assignment.agentVersion
          || resolution.capabilityId !== assignment.capabilityId
          || resolution.definition.category !== 'SPECIALIST'
          || resolution.definition.status !== 'ACTIVE'
          || resolution.definition.owner.scope !== 'USER'
          || resolution.definition.owner.ownerId !== principalId) {
          throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
        }
        capabilityResolutions.set(key, resolution);
      }
      resolutions.set(step.stepId, resolution);
      const inputBytes = Buffer.byteLength(JSON.stringify(step.input), 'utf8');
      if (inputBytes > resolution.capability.limits.maxInputBytes
        || assignment.resourceBudget.inputBytes !== inputBytes
        || assignment.resourceBudget.maxInputBytes !== resolution.capability.limits.maxInputBytes
        || assignment.resourceBudget.maxOutputBytes !== resolution.capability.limits.maxOutputBytes
        || assignment.resourceBudget.maxDurationMs !== resolution.capability.limits.timeoutMs) {
        throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
      }
    }

    let checkedPlan: AgentPlan;
    try {
      const registry: AgentRegistryLookup = {
        get: (agentId) => [...capabilityResolutions.values()]
          .find((resolution) => resolution.agentId === agentId)?.definition
      };
      checkedPlan = validateAgentPlanStructure(
        { ...planResult.plan, status: 'VALIDATING' },
        registry,
        authenticationContextRef
      );
    } catch (error) {
      if (error instanceof AgentContractError) {
        throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
      }
      throw error;
    }

    const outputHandoffs = planResult.outputHandoffs;
    validateOutputHandoffs(outputHandoffs, checkedPlan.steps, resolutions);
    await this.validateResourceOwnership(checkedPlan.steps, request, principalId, authenticationContextRef);

    const aggregateInputBytes = checkedPlan.steps.reduce((total, step) =>
      total + Buffer.byteLength(JSON.stringify(step.input), 'utf8'), 0);
    const aggregateOutputBytes = [...resolutions.values()].reduce((total, resolution) =>
    total + resolution.capability.limits.maxOutputBytes, 0);
    const aggregateDurationMs = [...resolutions.values()].reduce((total, resolution) =>
      total + resolution.capability.limits.timeoutMs, 0);
    if (aggregateInputBytes > request.budget.maxInputBytes
      || aggregateOutputBytes > request.budget.maxOutputBytes
      || aggregateDurationMs > request.budget.maxDurationMs
      || this.now() + aggregateDurationMs > Date.parse(request.deadline)) {
      throw new MultiAgentExecutionError('MULTI_AGENT_BUDGET_EXCEEDED');
    }

    return { plan: checkedPlan, assignments, resolutions, outputHandoffs };
  }

  private async validateResourceOwnership(
    steps: readonly AgentPlanStep[],
    request: MultiAgentExecutionRequest,
    principalId: string,
    authenticationContextRef: string
  ): Promise<void> {
    const references = new Map<string, AuthorizationResourceReference>();
    for (const step of steps) {
      for (const reference of step.resourceReferences ?? []) {
        if (reference.type === 'AGENT') {
          throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
        }
        const authorizationReference = toAuthorizationResourceReference(reference);
        if (!authorizationReference) throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
        references.set(
          `${authorizationReference.resourceType}:${authorizationReference.resourceId}`,
          authorizationReference
        );
      }
    }
    if (request.conversationReference) {
      references.set(`CONVERSATION:${request.conversationReference}`, {
        resourceType: 'CONVERSATION',
        resourceId: request.conversationReference
      });
    }
    if (request.taskReference) {
      references.set(`TASK:${request.taskReference}`, {
        resourceType: 'TASK',
        resourceId: request.taskReference
      });
    }
    if (references.size > 20) throw new MultiAgentExecutionError('MULTI_AGENT_BUDGET_EXCEEDED');
    for (const reference of references.values()) {
      let resource;
      try {
        resource = await this.dependencies.authorization.resolveTrustedResource(
          authenticationContextRef,
          reference
        );
      } catch {
        throw new MultiAgentExecutionError('MULTI_AGENT_STORAGE_UNAVAILABLE');
      }
      if (!resource || resource.ownerPrincipalId !== principalId) {
        throw new MultiAgentExecutionError('MULTI_AGENT_OWNERSHIP_DENIED');
      }
    }
  }

  private async createRun(
    request: MultiAgentExecutionRequest,
    principalId: string,
    fingerprint: string,
    validated: ValidatedPlan
  ): Promise<RunCreation> {
    const transaction = await this.dependencies.models.sequelize.transaction();
    let transactionFinished = false;
    try {
      await this.dependencies.models.sequelize.query(
        'SELECT pg_advisory_xact_lock(hashtext(:lockKey))',
        {
          replacements: { lockKey: `multi-agent:${principalId}:${request.idempotencyKey}` },
          transaction
        }
      );
      const existing = await this.dependencies.models.MultiAgentRun.findOne({
        where: { requesterPrincipalId: principalId, idempotencyKey: request.idempotencyKey },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (existing) {
        if (existing.requestFingerprint !== fingerprint) {
          throw new MultiAgentExecutionError('MULTI_AGENT_IDEMPOTENCY_CONFLICT');
        }
        await transaction.rollback();
        transactionFinished = true;
        return { runId: existing.runId, replayed: true };
      }

      const now = new Date(this.now());
      const run = await this.dependencies.models.MultiAgentRun.create({
        runId: request.runId,
        requesterPrincipalId: principalId,
        requestId: request.requestId,
        planId: validated.plan.planId,
        planVersion: request.planVersion,
        requestSchemaVersion: request.schemaVersion,
        requestFingerprint: fingerprint,
        idempotencyKey: request.idempotencyKey,
        status: 'PENDING',
        deadline: new Date(request.deadline),
        maxSteps: request.budget.maxSteps,
        maxDurationMs: request.budget.maxDurationMs,
        maxInputBytes: request.budget.maxInputBytes,
        maxOutputBytes: request.budget.maxOutputBytes,
        inputBytesConsumed: 0,
        outputBytesConsumed: 0,
        startedAt: null,
        completedAt: null,
        errorCode: null
      }, { transaction });
      await this.dependencies.models.MultiAgentRunStep.bulkCreate(validated.plan.steps.map((step, stepIndex) => {
        const assignment = validated.assignments.get(step.stepId);
        if (!assignment) throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
        return {
          runId: run.runId,
          stepId: step.stepId,
          stepIndex,
          agentId: step.agentId,
          agentVersion: assignment.agentVersion,
          capabilityId: step.capabilityId,
          dependsOn: [...step.dependsOn],
          status: 'PENDING' as const,
          invocationReference: null,
          outputReference: null,
          authorizationDecisionReference: null,
          inputBytes: Buffer.byteLength(JSON.stringify(step.input), 'utf8'),
          outputBytes: 0,
          startedAt: null,
          completedAt: null,
          errorCode: null
        };
      }), { transaction });
      await this.addEvent(transaction, run.runId, null, 'RUN_TRANSITION', null, 'PENDING', 'RUN_CREATED');
      await run.update({ status: 'RUNNING', startedAt: now, updatedAt: now }, { transaction });
      await this.addEvent(transaction, run.runId, null, 'RUN_TRANSITION', 'PENDING', 'RUNNING',
        'PLAN_PREFLIGHT_PASSED');
      await transaction.commit();
      transactionFinished = true;
      return { runId: run.runId, replayed: false };
    } catch (error) {
      if (!transactionFinished) await transaction.rollback();
      if (error instanceof UniqueConstraintError) {
        const existing = await this.findExisting(principalId, request.idempotencyKey);
        if (!existing) throw new MultiAgentExecutionError('MULTI_AGENT_IDEMPOTENCY_CONFLICT');
        if (existing.requestFingerprint !== fingerprint) {
          throw new MultiAgentExecutionError('MULTI_AGENT_IDEMPOTENCY_CONFLICT');
        }
        return { runId: existing.runId, replayed: true };
      }
      throw error;
    }
  }

  private async executeSteps(
    request: MultiAgentExecutionRequest,
    principalId: string,
    authenticationContextRef: string,
    validated: ValidatedPlan
  ): Promise<MultiAgentExecutionResult> {
    const outputs = new Map<string, AgentJsonValue>();
    const remainingConsumers = handoffConsumerCounts(validated.outputHandoffs);
    for (const step of validated.plan.steps) {
      const run = await this.findOwnedRun(request.runId, principalId);
      if (run.status === 'CANCELLING') {
        await this.settleCancellation(request.runId);
        return this.getOwnedRun(request.runId, authenticationContextRef);
      }
      if (run.status !== 'RUNNING') return this.readRun(run, null);

      const assignment = validated.assignments.get(step.stepId);
      const resolution = validated.resolutions.get(step.stepId);
      if (!assignment || !resolution) throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
      const input = materializeInput(step, validated.outputHandoffs, outputs);
      const inputBytes = Buffer.byteLength(JSON.stringify(input), 'utf8');
      const maxInputBytes = Math.min(
        resolution.capability.limits.maxInputBytes,
        run.maxInputBytes - run.inputBytesConsumed
      );
      if (inputBytes > maxInputBytes) {
        await this.finishRun(request.runId, 'BUDGET_EXCEEDED', 'MULTI_AGENT_BUDGET_EXCEEDED');
        return this.getOwnedRun(request.runId, authenticationContextRef);
      }
      const started = await this.markStepRunning(request.runId, step.stepId, inputBytes);
      if (!started) {
        const latest = await this.findOwnedRun(request.runId, principalId);
        if (latest.status === 'CANCELLING') await this.settleCancellation(request.runId);
        return this.getOwnedRun(request.runId, authenticationContextRef);
      }

      let invocationResult: Awaited<ReturnType<AgentInvocationService['invokeWithOutputs']>>;
      try {
        const childRequest = this.createInvocationRequest(
          request,
          step,
          assignment,
          resolution,
          input,
          inputBytes,
          await this.findOwnedRun(request.runId, principalId)
        );
        invocationResult = await this.dependencies.invocation.invokeWithOutputs(
          childRequest,
          authenticationContextRef
        );
      } catch (error) {
        const errorCode = invocationErrorCode(error);
        await this.recordStepFailure(request.runId, step.stepId, errorCode);
        if (error instanceof MultiAgentExecutionError && error.code === 'MULTI_AGENT_BUDGET_EXCEEDED') {
          await this.finishRun(request.runId, 'BUDGET_EXCEEDED', errorCode);
        } else {
          await this.finishFailedRun(request.runId, errorCode);
        }
        return this.getOwnedRun(request.runId, authenticationContextRef);
      }

      const invocation = invocationResult.invocation;
      const hasOutput = Object.hasOwn(invocationResult.stepOutputs, step.stepId);
      const output = hasOutput ? invocationResult.stepOutputs[step.stepId] : undefined;
      const outputBytes = output === undefined ? 0 : serializedAgentJsonBytes(output);
      if (invocation.status === 'APPROVAL_REQUIRED') {
        await this.recordInvocationResult(
          request.runId, step.stepId, invocation, 'WAITING_FOR_APPROVAL', 0, 'MULTI_AGENT_APPROVAL_REQUIRED'
        );
        const latestRun = await this.findOwnedRun(request.runId, principalId);
        if (latestRun.status === 'CANCELLING') {
          const cancelled = await this.dependencies.invocation.cancel(
            invocation.executionRef,
            authenticationContextRef
          );
          if (cancelled.confirmed) {
            await this.completeWaitingCancellation(request.runId);
          }
          return this.getOwnedRun(request.runId, authenticationContextRef);
        }
        await this.transitionRun(request.runId, 'WAITING_FOR_APPROVAL', 'MULTI_AGENT_APPROVAL_REQUIRED');
        return this.getOwnedRun(request.runId, authenticationContextRef);
      } else if (invocation.status !== 'COMPLETED') {
        const errorCode = invocation.errorCode ?? 'MULTI_AGENT_STEP_INVOCATION_FAILED';
        await this.recordInvocationResult(
          request.runId, step.stepId, invocation, 'FAILED', outputBytes, errorCode
        );
        await this.finishFailedRun(request.runId, errorCode);
        return this.getOwnedRun(request.runId, authenticationContextRef);
      } else if (!hasOutput) {
        await this.recordInvocationResult(
          request.runId, step.stepId, invocation, 'FAILED', 0, 'MULTI_AGENT_OUTPUT_UNAVAILABLE'
        );
        await this.finishFailedRun(request.runId, 'MULTI_AGENT_OUTPUT_UNAVAILABLE');
        return this.getOwnedRun(request.runId, authenticationContextRef);
      } else {
        const completion = await this.recordInvocationResult(
          request.runId, step.stepId, invocation, 'COMPLETED', outputBytes, null
        );
        if (completion.budgetExceeded) {
          await this.finishRun(request.runId, 'BUDGET_EXCEEDED', 'MULTI_AGENT_BUDGET_EXCEEDED');
          return this.getOwnedRun(request.runId, authenticationContextRef);
        }
      }

      for (const handoff of validated.outputHandoffs.filter((item) => item.toTaskId === step.stepId)) {
        const remaining = (remainingConsumers.get(handoff.fromTaskId) ?? 1) - 1;
        remainingConsumers.set(handoff.fromTaskId, remaining);
        if (remaining <= 0) outputs.delete(handoff.fromTaskId);
      }
      const afterStep = await this.findOwnedRun(request.runId, principalId);
      if (afterStep.status === 'CANCELLING') {
        await this.settleCancellation(request.runId);
        return this.getOwnedRun(request.runId, authenticationContextRef);
      }
      if (remainingConsumers.has(step.stepId) && (remainingConsumers.get(step.stepId) ?? 0) > 0) {
        if (output === undefined) {
          await this.finishFailedRun(request.runId, 'MULTI_AGENT_OUTPUT_UNAVAILABLE');
          return this.getOwnedRun(request.runId, authenticationContextRef);
        }
        outputs.set(step.stepId, output);
      }
    }
    await this.finishRun(request.runId, 'COMPLETED', null);
    return this.getOwnedRun(request.runId, authenticationContextRef);
  }

  private createInvocationRequest(
    request: MultiAgentExecutionRequest,
    step: AgentPlanStep,
    assignment: SpecialistAssignment,
    resolution: AgentCatalogExecutionResolution,
    input: AgentJsonValue,
    inputBytes: number,
    run: MultiAgentRunModel
  ): AgentExecutionRequest {
    const now = this.now();
    const deadline = Math.min(
      Date.parse(request.deadline),
      now + resolution.capability.limits.timeoutMs,
      (run.startedAt?.getTime() ?? now) + run.maxDurationMs
    );
    const remainingInput = run.maxInputBytes - run.inputBytesConsumed;
    const remainingOutput = run.maxOutputBytes - run.outputBytesConsumed;
    const maxInputBytes = Math.min(resolution.capability.limits.maxInputBytes, remainingInput);
    const maxOutputBytes = Math.min(resolution.capability.limits.maxOutputBytes, remainingOutput);
    if (deadline <= now || inputBytes > maxInputBytes || maxInputBytes < 1 || maxOutputBytes < 1) {
      throw new MultiAgentExecutionError('MULTI_AGENT_BUDGET_EXCEEDED');
    }
    const childKey = childReference(request.runId, step.stepId);
    const childPlan: AgentPlan = {
      planId: childKey,
      taskId: request.taskReference ?? request.plan.plan?.taskId ?? request.requestId,
      contractVersion: '1.0',
      objective: 'Execute one bounded specialist task.',
      selectedAgents: [{ agentId: assignment.agentId, version: assignment.agentVersion }],
      steps: [{
        stepId: step.stepId,
        agentId: step.agentId,
        capabilityId: step.capabilityId,
        dependsOn: [],
        input,
        requiredPermissions: [...step.requiredPermissions],
        resourceReferences: step.resourceReferences ? [...step.resourceReferences] : []
      }],
      requiredCapabilities: [step.capabilityId],
      requiredPermissions: [...step.requiredPermissions],
      expectedOutputs: [assignment.expectedOutput],
      validationRequirements: ['Validate the specialist result against its exact catalog capability schema.'],
      resourceEstimate: {
        maxDurationMs: Math.max(1, deadline - now),
        maxInputBytes: Math.max(1, inputBytes),
        maxOutputBytes
      },
      status: 'VALIDATING'
    };
    return {
      schemaVersion: '1.0',
      requestId: childKey,
      agentId: assignment.agentId,
      agentVersion: assignment.agentVersion,
      requestedCapability: assignment.capabilityId,
      plan: childPlan,
      ...(request.conversationReference ? { conversationReference: request.conversationReference } : {}),
      ...(request.taskReference ? { taskReference: request.taskReference } : {}),
      idempotencyKey: childKey,
      deadline: new Date(deadline).toISOString(),
      budget: {
        executionUnits: 1,
        maxSteps: 1,
        maxDurationMs: Math.max(1, deadline - now),
        maxRetriesPerStep: 0,
        maxInputBytes,
        maxOutputBytes
      }
    };
  }

  private async markStepRunning(runId: string, stepId: string, inputBytes: number): Promise<boolean> {
    const transaction = await this.dependencies.models.sequelize.transaction();
    try {
      const run = await this.lockRun(transaction, runId);
      const step = await this.lockStep(transaction, runId, stepId);
      const now = this.now();
      if (run.status !== 'RUNNING') {
        await transaction.commit();
        return false;
      }
      if (now >= run.deadline.getTime() || now - (run.startedAt?.getTime() ?? now) >= run.maxDurationMs
        || inputBytes > run.maxInputBytes - run.inputBytesConsumed) {
        await this.skipPendingSteps(transaction, runId, 'SKIPPED', 'MULTI_AGENT_BUDGET_EXCEEDED');
        assertMultiAgentRunTransition(run.status, 'BUDGET_EXCEEDED');
        await run.update({
          status: 'BUDGET_EXCEEDED',
          errorCode: 'MULTI_AGENT_BUDGET_EXCEEDED',
          completedAt: new Date(now),
          updatedAt: new Date(now)
        }, { transaction });
        await this.addEvent(transaction, runId, null, 'RUN_TRANSITION', run.status, 'BUDGET_EXCEEDED',
          'MULTI_AGENT_BUDGET_EXCEEDED');
        await transaction.commit();
        return false;
      }
      assertMultiAgentStepTransition(step.status, 'RUNNING');
      await step.update({
        status: 'RUNNING',
        inputBytes,
        startedAt: new Date(now),
        updatedAt: new Date(now)
      }, { transaction });
      await run.update({
        inputBytesConsumed: run.inputBytesConsumed + inputBytes,
        updatedAt: new Date(now)
      }, { transaction });
      await this.addEvent(transaction, runId, stepId, 'STEP_TRANSITION', step.status, 'RUNNING',
        'SPECIALIST_INVOCATION_STARTED');
      await transaction.commit();
      return true;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  private async recordInvocationResult(
    runId: string,
    stepId: string,
    invocation: AgentInvocationResult,
    requestedState: MultiAgentStepState,
    outputBytes: number,
    errorCode: string | null
  ): Promise<StepCompletion> {
    const transaction = await this.dependencies.models.sequelize.transaction();
    try {
      const run = await this.lockRun(transaction, runId);
      const step = await this.lockStep(transaction, runId, stepId);
      const invocationStep = invocation.steps.find((item) => item.stepId === stepId);
      let status = requestedState;
      let finalError = errorCode;
      let budgetExceeded = false;
      if (requestedState === 'COMPLETED' && outputBytes > run.maxOutputBytes - run.outputBytesConsumed) {
        status = 'FAILED';
        finalError = 'MULTI_AGENT_BUDGET_EXCEEDED';
        budgetExceeded = true;
      }
      assertMultiAgentStepTransition(step.status, status);
      const now = new Date(this.now());
      await step.update({
        status,
        invocationReference: invocation.executionRef,
        outputReference: invocationStep?.outputReference ?? null,
        authorizationDecisionReference: invocationStep?.authorizationDecisionReference ?? null,
        outputBytes,
        completedAt: status === 'COMPLETED' || status === 'FAILED' || status === 'CANCELLED' ? now : null,
        errorCode: finalError,
        updatedAt: now
      }, { transaction });
      if (status === 'COMPLETED') {
        await run.update({
          outputBytesConsumed: run.outputBytesConsumed + outputBytes,
          updatedAt: now
        }, { transaction });
      }
      await this.addEvent(transaction, runId, stepId, 'STEP_TRANSITION', step.status, status,
        finalError ?? 'SPECIALIST_INVOCATION_FINISHED');
      await transaction.commit();
      return {
        budgetExceeded
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  private async recordStepFailure(runId: string, stepId: string, errorCode: string): Promise<void> {
    const transaction = await this.dependencies.models.sequelize.transaction();
    try {
      const step = await this.lockStep(transaction, runId, stepId);
      if (step.status === 'RUNNING') {
        await this.transitionStep(transaction, step, 'FAILED', errorCode);
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  private async finishFailedRun(runId: string, errorCode: string): Promise<void> {
    const completed = await this.dependencies.models.MultiAgentRunStep.count({
      where: { runId, status: 'COMPLETED' }
    });
    await this.finishRun(runId, completed > 0 ? 'PARTIALLY_COMPLETED' : 'FAILED', errorCode);
  }

  private async finishRun(
    runId: string,
    status: 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'FAILED' | 'CANCELLED' | 'BUDGET_EXCEEDED',
    errorCode: string | null
  ): Promise<void> {
    const transaction = await this.dependencies.models.sequelize.transaction();
    try {
      const run = await this.lockRun(transaction, runId);
      if (run.status === status) {
        await transaction.commit();
        return;
      }
      if (run.status === 'CANCELLING') status = 'CANCELLED';
      assertMultiAgentRunTransition(run.status, status);
      const pendingState = status === 'CANCELLED' ? 'CANCELLED' : 'SKIPPED';
      await this.skipPendingSteps(transaction, runId, pendingState, errorCode ?? 'RUN_FINISHED');
      const now = new Date(this.now());
      await run.update({
        status,
        errorCode: status === 'COMPLETED' ? null : errorCode,
        completedAt: now,
        updatedAt: now
      }, { transaction });
      await this.addEvent(transaction, runId, null, 'RUN_TRANSITION', run.status, status,
        errorCode ?? 'RUN_FINISHED');
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  private async failRun(runId: string, errorCode: string): Promise<void> {
    const run = await this.dependencies.models.MultiAgentRun.findByPk(runId);
    if (!run || !['PENDING', 'RUNNING', 'CANCELLING'].includes(run.status)) return;
    await this.finishFailedRun(runId, errorCode);
  }

  private async transitionRun(
    runId: string,
    status: MultiAgentRunState,
    reasonCode: string
  ): Promise<void> {
    const transaction = await this.dependencies.models.sequelize.transaction();
    try {
      const run = await this.lockRun(transaction, runId);
      assertMultiAgentRunTransition(run.status, status);
      await run.update({ status, errorCode: reasonCode, updatedAt: new Date(this.now()) }, { transaction });
      await this.addEvent(transaction, runId, null, 'RUN_TRANSITION', run.status, status, reasonCode);
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  private async settleCancellation(runId: string): Promise<void> {
    await this.finishRun(runId, 'CANCELLED', 'MULTI_AGENT_CANCELLED');
  }

  private async completeWaitingCancellation(runId: string): Promise<void> {
    const transaction = await this.dependencies.models.sequelize.transaction();
    try {
      const run = await this.lockRun(transaction, runId);
      const step = await this.dependencies.models.MultiAgentRunStep.findOne({
        where: { runId, status: 'WAITING_FOR_APPROVAL' },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (step) await this.transitionStep(transaction, step, 'CANCELLED', 'MULTI_AGENT_CANCELLED');
      if (run.status === 'CANCELLING') {
        assertMultiAgentRunTransition(run.status, 'CANCELLED');
        const now = new Date(this.now());
        await run.update({
          status: 'CANCELLED',
          errorCode: 'MULTI_AGENT_CANCELLED',
          completedAt: now,
          updatedAt: now
        }, { transaction });
        await this.skipPendingSteps(transaction, runId, 'CANCELLED', 'MULTI_AGENT_CANCELLED');
        await this.addEvent(transaction, runId, null, 'RUN_TRANSITION', run.status, 'CANCELLED',
          'MULTI_AGENT_CANCELLED');
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  private async skipPendingSteps(
    transaction: Transaction,
    runId: string,
    nextState: 'SKIPPED' | 'CANCELLED',
    reasonCode: string
  ): Promise<void> {
    const pending = await this.dependencies.models.MultiAgentRunStep.findAll({
      where: { runId, status: 'PENDING' },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    for (const step of pending) await this.transitionStep(transaction, step, nextState, reasonCode);
  }

  private async transitionStep(
    transaction: Transaction,
    step: MultiAgentRunStepModel,
    nextState: MultiAgentStepState,
    reasonCode: string
  ): Promise<void> {
    assertMultiAgentStepTransition(step.status, nextState);
    const now = new Date(this.now());
    await step.update({
      status: nextState,
      errorCode: reasonCode,
      completedAt: now,
      updatedAt: now
    }, { transaction });
    await this.addEvent(transaction, step.runId, step.stepId, 'STEP_TRANSITION',
      step.status, nextState, reasonCode);
  }

  private async lockRun(transaction: Transaction, runId: string): Promise<MultiAgentRunModel> {
    const run = await this.dependencies.models.MultiAgentRun.findByPk(runId, {
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!run) throw new MultiAgentExecutionError('MULTI_AGENT_RUN_NOT_FOUND');
    return run;
  }

  private async lockStep(
    transaction: Transaction,
    runId: string,
    stepId: string
  ): Promise<MultiAgentRunStepModel> {
    const step = await this.dependencies.models.MultiAgentRunStep.findOne({
      where: { runId, stepId },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!step) throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
    return step;
  }

  private async addEvent(
    transaction: Transaction,
    runId: string,
    stepId: string | null,
    eventType: MultiAgentRunEventType,
    previousState: string | null,
    nextState: string | null,
    reasonCode: string
  ): Promise<void> {
    await this.dependencies.models.MultiAgentRunEvent.create({
      runId,
      stepId,
      eventType,
      previousState,
      nextState,
      reasonCode,
      correlationId: runId
    }, { transaction });
  }
}

function isSupervisorPlanningResult(value: unknown): value is MultiAgentExecutionRequest['plan'] {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'schemaVersion', 'planVersion', 'planId', 'requestId', 'principalReference', 'status', 'plan',
    'assignments', 'dependencies', 'outputHandoffs', 'validation', 'issues',
    'clarificationQuestions', 'createdAt'
  ])) return false;
  if (value.schemaVersion !== '1.0' || value.planVersion !== '1.0'
    || !isIdentifier(value.planId) || !isIdentifier(value.requestId)
    || typeof value.principalReference !== 'string' || !isIdentifier(value.principalReference)
    || value.status !== 'READY_FOR_LATER_EXECUTION'
    || !isRecord(value.validation) || !hasOnlyKeys(value.validation, [
      'structurallyValid', 'authorizationEvaluated', 'readyForLaterExecution'
    ])
    || !Array.isArray(value.assignments) || !Array.isArray(value.dependencies)
    || !Array.isArray(value.outputHandoffs) || !Array.isArray(value.issues)
    || !Array.isArray(value.clarificationQuestions) || !isUtcDate(value.createdAt)
    || value.issues.length > 0 || value.clarificationQuestions.length > 0
    || !isRecord(value.plan) || !Array.isArray(value.plan.steps)
    || !Array.isArray(value.plan.expectedOutputs)) return false;
  return true;
}

function isAgentPlanStepShape(value: unknown): value is AgentPlanStep {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'stepId', 'agentId', 'capabilityId', 'dependsOn', 'input', 'requiredPermissions', 'resourceReferences'
  ])) return false;
  const resourcesValid = value.resourceReferences === undefined
    || (Array.isArray(value.resourceReferences) && value.resourceReferences.length <= 20
      && value.resourceReferences.every((reference) => isRecord(reference)
        && hasOnlyKeys(reference, ['type', 'referenceId'])
        && ['CONVERSATION', 'TASK', 'FILE', 'DOCUMENT', 'BROWSER', 'TERMINAL', 'WORKFLOW', 'AGENT', 'OTHER']
          .includes(String(reference.type))
        && isIdentifier(reference.referenceId)));
  return isIdentifier(value.stepId) && isIdentifier(value.agentId) && isIdentifier(value.capabilityId)
    && isIdentifierArray(value.dependsOn, 8)
    && isSafeAgentJson(value.input)
    && isIdentifierArray(value.requiredPermissions, 32)
    && resourcesValid;
}

function dependenciesMatch(dependencies: readonly unknown[], steps: readonly AgentPlanStep[]): boolean {
  const expected = steps.flatMap((step) => step.dependsOn.map((dependsOnTaskId) =>
    `${step.stepId}:${dependsOnTaskId}`)).sort();
  const actual: string[] = [];
  for (const dependency of dependencies) {
    if (!isRecord(dependency) || !hasOnlyKeys(dependency, ['taskId', 'dependsOnTaskId'])
      || !isIdentifier(dependency.taskId) || !isIdentifier(dependency.dependsOnTaskId)) return false;
    actual.push(`${dependency.taskId}:${dependency.dependsOnTaskId}`);
  }
  actual.sort();
  return sameStrings(expected, actual) && new Set(actual).size === actual.length;
}

function isSpecialistAssignment(value: unknown): value is SpecialistAssignment {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'taskId', 'stepId', 'agentId', 'agentVersion', 'capabilityId', 'adapterType', 'expectedOutput',
    'failureBehavior', 'resourceBudget', 'dependsOn', 'requiredPermissions', 'authorization'
  ])) return false;
  return isIdentifier(value.taskId) && isIdentifier(value.stepId) && isIdentifier(value.agentId)
    && typeof value.agentVersion === 'string'
    && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(value.agentVersion)
    && isIdentifier(value.capabilityId) && value.adapterType === 'DETERMINISTIC_TEST'
    && isString(value.expectedOutput, 1, 500)
    && value.failureBehavior === 'STOP_REMAINING_STEPS_ON_FAILURE'
    && isRecord(value.resourceBudget) && hasOnlyKeys(value.resourceBudget, [
      'inputBytes', 'maxInputBytes', 'maxOutputBytes', 'maxDurationMs'
    ])
    && isInteger(value.resourceBudget.inputBytes, 0, 32_768)
    && isInteger(value.resourceBudget.maxInputBytes, 1, 32_768)
    && isInteger(value.resourceBudget.maxOutputBytes, 1, 32_768)
    && isInteger(value.resourceBudget.maxDurationMs, 1, 120_000)
    && isIdentifierArray(value.dependsOn, 8)
    && isIdentifierArray(value.requiredPermissions, 32)
    && isRecord(value.authorization) && hasOnlyKeys(value.authorization, [
      'outcome', 'decisionReference', 'reasonCodes'
    ])
    && ['ALLOW', 'DENY', 'REQUIRES_APPROVAL', 'INDETERMINATE'].includes(String(value.authorization.outcome))
    && (value.authorization.decisionReference === null || isIdentifier(value.authorization.decisionReference))
    && Array.isArray(value.authorization.reasonCodes)
    && value.authorization.reasonCodes.every((code) => isIdentifier(code));
}

function validateOutputHandoffs(
  handoffs: readonly SpecialistOutputHandoff[],
  steps: readonly AgentPlanStep[],
  resolutions: ReadonlyMap<string, AgentCatalogExecutionResolution>
): void {
  const stepsById = new Map(steps.map((step) => [step.stepId, step]));
  const targets = new Set<string>();
  for (const handoff of handoffs) {
    if (!isRecord(handoff) || !hasOnlyKeys(handoff, [
      'fromTaskId', 'outputKey', 'toTaskId', 'inputKey'
    ]) || !isIdentifier(handoff.fromTaskId) || !isIdentifier(handoff.toTaskId)
      || !isSafeKey(handoff.outputKey) || !isSafeKey(handoff.inputKey)) {
      throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
    }
    const source = stepsById.get(handoff.fromTaskId);
    const target = stepsById.get(handoff.toTaskId);
    const sourceSchema = resolutions.get(handoff.fromTaskId)?.capability.outputSchema;
    const targetSchema = resolutions.get(handoff.toTaskId)?.capability.inputSchema;
    const targetKey = `${handoff.toTaskId}:${handoff.inputKey}`;
    if (!source || !target || !target.dependsOn.includes(source.stepId)
      || !isRecord(target.input) || Object.hasOwn(target.input, handoff.inputKey)
      || sourceSchema?.type !== 'object' || !sourceSchema.properties
      || !sourceSchema.required?.includes(handoff.outputKey)
      || !Object.hasOwn(sourceSchema.properties, handoff.outputKey)
      || targetSchema?.type !== 'object' || !targetSchema.properties
      || !Object.hasOwn(targetSchema.properties, handoff.inputKey)
      || targets.has(targetKey)) {
      throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
    }
    targets.add(targetKey);
  }
}

function topologicallyOrder(steps: readonly AgentPlanStep[]): AgentPlanStep[] {
  const pending = new Map(steps.map((step) => [step.stepId, step]));
  const completed = new Set<string>();
  const ordered: AgentPlanStep[] = [];
  while (pending.size) {
    const available = [...pending.values()]
      .filter((step) => step.dependsOn.every((dependency) => completed.has(dependency)))
      .sort((left, right) => left.stepId.localeCompare(right.stepId));
    if (available.length === 0) throw new MultiAgentExecutionError('MULTI_AGENT_PLAN_INVALID');
    for (const step of available) {
      ordered.push(step);
      completed.add(step.stepId);
      pending.delete(step.stepId);
    }
  }
  return ordered;
}

function materializeInput(
  step: AgentPlanStep,
  handoffs: readonly SpecialistOutputHandoff[],
  outputs: ReadonlyMap<string, AgentJsonValue>
): AgentJsonValue {
  if (!isRecord(step.input)) return step.input;
  const input: Record<string, AgentJsonValue> = structuredClone(step.input);
  for (const handoff of handoffs.filter((item) => item.toTaskId === step.stepId)) {
    const output = outputs.get(handoff.fromTaskId);
    if (!isRecord(output) || !Object.hasOwn(output, handoff.outputKey)
      || Object.hasOwn(input, handoff.inputKey)) {
      throw new MultiAgentExecutionError('MULTI_AGENT_OUTPUT_UNAVAILABLE');
    }
    input[handoff.inputKey] = structuredClone(output[handoff.outputKey]);
  }
  return input;
}

function handoffConsumerCounts(handoffs: readonly SpecialistOutputHandoff[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const handoff of handoffs) counts.set(handoff.fromTaskId, (counts.get(handoff.fromTaskId) ?? 0) + 1);
  return counts;
}

function childReference(runId: string, stepId: string): string {
  const digest = createHash('sha256').update(`${runId}:${stepId}`).digest('hex').slice(0, 40);
  return `multi.${digest}`;
}

function requestFingerprint(request: MultiAgentExecutionRequest): string {
  return createHash('sha256').update(stableJson(request)).digest('hex');
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function invocationErrorCode(error: unknown): string {
  if (error instanceof AgentExecutionError) return error.code;
  if (error instanceof AgentInvocationError) return error.code;
  return 'MULTI_AGENT_STEP_INVOCATION_FAILED';
}

function toStepResult(step: MultiAgentRunStepModel): MultiAgentStepResult {
  return {
    stepId: step.stepId,
    agentId: step.agentId,
    agentVersion: step.agentVersion,
    capabilityId: step.capabilityId,
    status: step.status,
    invocationReference: step.invocationReference,
    outputReference: step.outputReference,
    authorizationDecisionReference: step.authorizationDecisionReference,
    inputBytes: step.inputBytes,
    outputBytes: step.outputBytes,
    errorCode: step.errorCode
  };
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function isSafeKey(value: unknown): value is string {
  return isIdentifier(value)
    && !/(?:password|passwd|secret|token|credential|api.?key|private.?key|authorization)/i.test(value);
}

function isSafeAgentJson(value: unknown, depth = 0, nodes = { count: 0 }): value is AgentJsonValue {
  nodes.count += 1;
  if (depth > 12 || nodes.count > 5_000) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'string') return value.length <= 32_768;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 1_000
    && value.every((item) => isSafeAgentJson(item, depth + 1, nodes));
  if (!isRecord(value) || Object.keys(value).length > 100) return false;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  return Object.entries(value).every(([key, child]) =>
    !/(?:password|passwd|secret|token|credential|api.?key|private.?key|authorization)/i.test(key)
    && isSafeAgentJson(child, depth + 1, nodes));
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isIdentifierArray(value: unknown, maximum: number): value is string[] {
  return Array.isArray(value) && value.length <= maximum
    && value.every(isIdentifier) && new Set(value).size === value.length;
}

function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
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

function isString(value: unknown, minimum: number, maximum: number): value is string {
  return typeof value === 'string' && value.trim().length >= minimum && value.length <= maximum;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
