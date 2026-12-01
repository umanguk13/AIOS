import { isDeepStrictEqual } from 'node:util';
import {
  AgentContractError,
  AGENT_CONTRACT_VERSION,
  validateAgentPlanStructure,
  type AgentContextReference,
  type AgentPlan,
  type AgentPlanStep,
  type AgentRegistryLookup
} from '../agents/agent.contract.js';
import type {
  AgentCatalogExecutionResolution,
  AgentCatalogVersionRecord
} from '../agents/agent-catalog.contract.js';
import { AgentCatalogError } from '../agents/agent-catalog.contract.js';
import type { AgentCatalogService } from '../agents/agent-catalog.service.js';
import type { AgentEligibilityFilter } from '../agents/agent.registry.js';
import {
  toAuthorizationResourceReference,
  type TrustedAuthorizationComposition
} from '../authorization/trusted-authorization.composition.js';
import type {
  AuthorizationDecision,
  AuthorizationResource
} from '../authorization/authorization.service.js';
import { TaskUnderstandingService } from '../orchestrator/task-understanding.service.js';
import type { TaskIntentCategory } from '@aios/shared-types';
import {
  DeterministicSupervisorPlanningStrategy,
  parseSupervisorPlanningRequest,
  SPECIALIST_FAILURE_BEHAVIOR,
  stableSupervisorPlanId,
  topologicallyOrderSpecialistTasks,
  SupervisorPlanningRequestError,
  type PlanningResourceReference,
  type SpecialistAssignment,
  type SpecialistOutputHandoff,
  type SpecialistTaskDefinition,
  type SupervisorPlanningIssue,
  type SupervisorPlanningRequest,
  type SupervisorPlanningResult,
  type SupervisorPlanningStatus,
  type SupervisorPlanningStrategy
} from './supervisor-planning.contract.js';

const PLANNING_TIMEOUT_MS = 1_000;

class PlanningCatalogSnapshotMismatchError extends Error {}

export interface SupervisorPlanningServiceDependencies {
  catalog: Pick<AgentCatalogService,
    'listEligible' | 'resolveForExecution' | 'assertPlanningResolutionsCurrent'>;
  authorization: Pick<TrustedAuthorizationComposition,
    'resolveTrustedPrincipal' | 'resolveTrustedResource' | 'evaluateAgentRequest'>;
  strategy?: SupervisorPlanningStrategy;
  now?: () => number;
}

function statusForResourceIssue(issue: SupervisorPlanningIssue): SupervisorPlanningStatus {
  return issue.code === 'PLANNING_RESOURCE_UNAVAILABLE'
    ? 'INDETERMINATE'
    : 'REJECTED';
}

interface ResolvedAssignment {
  task: SpecialistTaskDefinition;
  resolution: AgentCatalogExecutionResolution;
  resourceReferences: readonly PlanningResourceReference[];
}

export class SupervisorPlanningService {
  private readonly now: () => number;
  private readonly strategy: SupervisorPlanningStrategy;
  private readonly taskUnderstanding = new TaskUnderstandingService();

  constructor(private readonly dependencies: SupervisorPlanningServiceDependencies) {
    this.now = dependencies.now ?? Date.now;
    this.strategy = dependencies.strategy ?? new DeterministicSupervisorPlanningStrategy();
  }

  async plan(value: unknown, authenticationContextRef: string): Promise<SupervisorPlanningResult> {
    const request = parseSupervisorPlanningRequest(value);
    const startedAt = this.now();
    const createdAt = new Date(startedAt).toISOString();
    let principalReference: string | null;
    try {
      principalReference = await this.dependencies.authorization.resolveTrustedPrincipal(authenticationContextRef);
    } catch {
      principalReference = null;
    }
    if (!principalReference) {
      return this.result(request, null, null, 'INDETERMINATE', null, [], [{
        code: 'PLANNING_IDENTITY_UNAVAILABLE'
      }], [], createdAt, false, false);
    }

    if (Date.parse(request.deadline) <= startedAt) {
      return this.result(request, principalReference, null, 'REJECTED', null, [], [{
        code: 'PLANNING_DEADLINE_EXCEEDED'
      }], [], createdAt, false, false);
    }

    const allReferences = resourcesForRequest(request);
    const resourceIssue = await this.validateResourceOwnership(
      allReferences,
      principalReference,
      authenticationContextRef
    );
    if (resourceIssue) {
      const status = statusForResourceIssue(resourceIssue);
      return this.result(request, principalReference, null, status, null, [], [resourceIssue], [], createdAt, false, false);
    }

    const clarification = await this.findClarification(request, allReferences);
    if (clarification.questions.length) {
      return this.result(request, principalReference, null, 'NEEDS_CLARIFICATION', null, [], [{
        code: 'PLANNING_NEEDS_CLARIFICATION'
      }], clarification.questions, createdAt, false, false);
    }

    const tasks = await this.strategy.decompose({
      objective: request.objective,
      specialistTasks: request.specialistTasks,
      permittedCapabilityIds: request.permittedCapabilityIds
    });
    let normalized: SupervisorPlanningRequest;
    try {
      normalized = parseSupervisorPlanningRequest({ ...request, specialistTasks: tasks });
    } catch (error) {
      if (!(error instanceof SupervisorPlanningRequestError)) throw error;
      return this.result(request, principalReference, null, 'REJECTED', null, [], [{
        code: 'PLANNING_PLAN_INVALID'
      }], [], createdAt, false, false);
    }
    const orderedTasks = topologicallyOrderSpecialistTasks(normalized.specialistTasks)
      .map((task) => ({
        ...task,
        dependsOn: [...task.dependsOn].sort((left, right) => left.localeCompare(right))
      }));
    const normalizedReferences = resourcesForRequest(normalized);
    const normalizedResourceIssue = await this.validateResourceOwnership(
      normalizedReferences,
      principalReference,
      authenticationContextRef
    );
    if (normalizedResourceIssue) {
      return this.result(
        request, principalReference, null, statusForResourceIssue(normalizedResourceIssue),
        null, [], [normalizedResourceIssue], [], createdAt, false, false
      );
    }
    const referencesByTask = new Map(normalized.specialistTasks.map((task) => [
      task.taskId,
      this.resourcesForTask(normalized, task)
    ]));
    const intents = new Map<string, TaskIntentCategory | null>();
    for (const task of orderedTasks) {
      intents.set(task.taskId, await this.taskIntent(task, normalizedReferences));
    }
    const eligibleByIntent = new Map<string, AgentCatalogVersionRecord[]>();
    for (const task of orderedTasks) {
      const intent = intents.get(task.taskId);
      if (!intent) {
        return this.result(request, principalReference, null, 'NEEDS_CLARIFICATION', null, [], [{
          code: 'PLANNING_NEEDS_CLARIFICATION',
          taskId: task.taskId
        }], [], createdAt, false, false);
      }
      if (!eligibleByIntent.has(intent)) {
        const filter: AgentEligibilityFilter = { intent };
        try {
          eligibleByIntent.set(
            intent,
            await this.dependencies.catalog.listEligible(filter, authenticationContextRef)
          );
        } catch {
          return this.result(request, principalReference, null, 'INDETERMINATE', null, [], [{
            code: 'PLANNING_CATALOG_UNAVAILABLE'
          }], [], createdAt, false, false);
        }
      }
    }

    const resolved: ResolvedAssignment[] = [];
    for (const task of orderedTasks) {
      const intent = intents.get(task.taskId);
      const eligible = intent ? eligibleByIntent.get(intent) ?? [] : [];
      let assignment: ResolvedAssignment | null;
      try {
        assignment = await this.resolveTask(
          task,
          intent ?? 'OTHER_UNKNOWN',
          eligible,
          request,
          principalReference,
          referencesByTask.get(task.taskId) ?? [],
          authenticationContextRef
        );
      } catch (error) {
        if (error instanceof PlanningCatalogSnapshotMismatchError) {
          return this.result(request, principalReference, null, 'REJECTED', null, [], [{
            code: 'PLANNING_CATALOG_CHANGED',
            taskId: task.taskId
          }], [], createdAt, false, false);
        }
        return this.result(request, principalReference, null, 'INDETERMINATE', null, [], [{
          code: 'PLANNING_CATALOG_UNAVAILABLE',
          taskId: task.taskId
        }], [], createdAt, false, false);
      }
      if (!assignment) {
        const issue: SupervisorPlanningIssue = {
          code: task.capabilityId
            ? 'PLANNING_CAPABILITY_UNAVAILABLE'
            : 'PLANNING_NO_SUITABLE_SPECIALIST',
          taskId: task.taskId
        };
        return this.result(request, principalReference, null, 'REJECTED', null, [], [issue], [], createdAt, false, false);
      }
      resolved.push(assignment);
    }

    const handoffIssue = validateOutputHandoffs(normalized.outputHandoffs ?? [], resolved);
    if (handoffIssue) {
      return this.result(
        request, principalReference, null, 'REJECTED', null, [], [handoffIssue], [], createdAt, false, false
      );
    }

    const estimate = estimatePlan(resolved);
    if (estimate.inputBytes > request.constraints.maxInputBytes
      || estimate.outputBytes > request.constraints.maxOutputBytes
      || estimate.durationMs > request.constraints.maxDurationMs
      || startedAt + estimate.durationMs > Date.parse(request.deadline)) {
      const deadlineExceeded = startedAt + estimate.durationMs > Date.parse(request.deadline);
      return this.result(request, principalReference, null, 'REJECTED', null, [], [{
        code: deadlineExceeded ? 'PLANNING_DEADLINE_EXCEEDED' : 'PLANNING_BUDGET_EXCEEDED'
      }], [], createdAt, false, false);
    }

    const planId = stableSupervisorPlanId({
      ...normalized,
      permittedCapabilityIds: [...normalized.permittedCapabilityIds].sort((left, right) => left.localeCompare(right)),
      specialistTasks: orderedTasks.map((task) => ({
        ...task,
        dependsOn: [...task.dependsOn].sort((left, right) => left.localeCompare(right)),
        resourceReferences: uniqueResources(task.resourceReferences)
      })),
      principalReference,
      assignments: resolved.map(({ task, resolution }) => ({
        taskId: task.taskId,
        agentId: resolution.agentId,
        agentVersion: resolution.version,
        capabilityId: resolution.capabilityId
      }))
    });
    let plan = createAgentPlan(request, planId, resolved, estimate);
    const registry = createResolvedRegistry(resolved);
    try {
      plan = validateAgentPlanStructure(plan, registry, authenticationContextRef);
    } catch (error) {
      if (!(error instanceof AgentContractError)) throw error;
      return this.result(request, principalReference, planId, 'REJECTED', {
        ...plan,
        status: 'REJECTED'
      }, [], [{ code: 'PLANNING_PLAN_INVALID' }], [], createdAt, false, false);
    }

    const assignments: SpecialistAssignment[] = [];
    for (const assignment of resolved) {
      let decision: AuthorizationDecision;
      try {
        decision = await this.dependencies.authorization.evaluateAgentRequest({
          agentId: assignment.resolution.agentId,
          requiredPermissions: assignment.resolution.declaredPermissions,
          authenticationContextRef,
          resourceReferences: assignment.resourceReferences,
          correlationRef: planningCorrelation(planId, assignment.task.taskId)
        });
      } catch {
        assignments.push(toAssignment(assignment, {
          outcome: 'INDETERMINATE',
          decisionId: null,
          reasonCodes: ['POLICY_EVALUATION_FAILED']
        }));
        return this.result(request, principalReference, planId, 'INDETERMINATE', {
          ...plan,
          status: 'VALIDATING'
        }, assignments, [{
          code: 'PLANNING_AUTHORIZATION_INDETERMINATE',
          taskId: assignment.task.taskId
        }], [], createdAt, true, true);
      }
      assignments.push(toAssignment(assignment, decision));
    }

    let current: boolean;
    try {
      current = await this.dependencies.catalog.assertPlanningResolutionsCurrent(
        resolved.map((assignment) => assignment.resolution),
        authenticationContextRef
      );
    } catch {
      return this.result(request, principalReference, planId, 'INDETERMINATE', {
        ...plan,
        status: 'VALIDATING'
      }, assignments, [{ code: 'PLANNING_CATALOG_UNAVAILABLE' }], [], createdAt, true, true);
    }
    if (!current) {
      return this.result(request, principalReference, planId, 'REJECTED', {
        ...plan,
        status: 'REJECTED'
      }, assignments, [{ code: 'PLANNING_CATALOG_CHANGED' }], [], createdAt, true, true);
    }

    const authorizationStatus = planningAuthorizationStatus(assignments);
    if (authorizationStatus !== 'READY_FOR_LATER_EXECUTION') {
      const issue = issueForStatus(authorizationStatus, assignments);
      return this.result(request, principalReference, planId, authorizationStatus, {
        ...plan,
        status: authorizationStatus === 'REJECTED' ? 'REJECTED' : 'VALIDATING'
      }, assignments, issue ? [issue] : [], [], createdAt, true, true);
    }

    if (this.now() + estimate.durationMs > Date.parse(request.deadline)) {
      return this.result(request, principalReference, planId, 'REJECTED', {
        ...plan,
        status: 'REJECTED'
      }, assignments, [{ code: 'PLANNING_DEADLINE_EXCEEDED' }], [], createdAt, true, true);
    }
    plan = { ...plan, status: 'READY' };
    return this.result(
      request,
      principalReference,
      planId,
      'READY_FOR_LATER_EXECUTION',
      plan,
      assignments,
      [],
      [],
      createdAt,
      true,
      true
    );
  }

  private async resolveTask(
    task: SpecialistTaskDefinition,
    intent: TaskIntentCategory,
    records: readonly AgentCatalogVersionRecord[],
    request: SupervisorPlanningRequest,
    principalReference: string,
    resourceReferences: readonly PlanningResourceReference[],
    authenticationContextRef: string
  ): Promise<ResolvedAssignment | null> {
    const permittedCapabilityIds = task.capabilityId
      ? [task.capabilityId]
      : [...request.permittedCapabilityIds].sort((left, right) => left.localeCompare(right));
    const candidates = records
      .filter((record) => record.definition.category === 'SPECIALIST'
        && record.status === 'ACTIVE'
        && record.definition.status === 'ACTIVE'
        && record.definition.owner.scope === 'USER'
        && record.definition.owner.ownerId === principalReference
        && record.definition.supportedIntents.includes(intent))
      .flatMap((record) => permittedCapabilityIds.flatMap((capabilityId) => {
        const capabilityRecord = record.capabilities.find((item) =>
          item.capability.capabilityId === capabilityId
          && item.status === 'ACTIVE'
          && item.adapterType === 'DETERMINISTIC_TEST');
        return capabilityRecord
          ? [{ record, capabilityRecord }]
          : [];
      }))
      .sort((left, right) => left.record.definition.agentId.localeCompare(right.record.definition.agentId)
        || left.record.version.localeCompare(right.record.version)
        || left.capabilityRecord.capability.capabilityId.localeCompare(right.capabilityRecord.capability.capabilityId));

    for (const candidate of candidates) {
      const permissionIds = [...candidate.capabilityRecord.capability.requiredPermissions];
      const temporaryPlan = createAgentPlan(
        request,
        'planning-candidate-check',
        [{
          task: { ...task, dependsOn: [] },
          resolution: {
            agentId: candidate.record.definition.agentId,
            version: candidate.record.version,
            capabilityId: candidate.capabilityRecord.capability.capabilityId,
            definition: candidate.record.definition,
            capability: candidate.capabilityRecord.capability,
            declaredPermissions: permissionIds,
            adapterType: 'DETERMINISTIC_TEST'
          },
          resourceReferences
        }],
        {
          durationMs: candidate.capabilityRecord.capability.limits.timeoutMs,
          inputBytes: Buffer.byteLength(JSON.stringify(task.input), 'utf8'),
          outputBytes: candidate.capabilityRecord.capability.limits.maxOutputBytes
        }
      );
      try {
        validateAgentPlanStructure(
          temporaryPlan,
          { get: (agentId) => agentId === candidate.record.definition.agentId
            ? candidate.record.definition
            : undefined },
          authenticationContextRef
        );
      } catch (error) {
        if (error instanceof AgentContractError) continue;
        throw error;
      }

      try {
        const resolution = await this.dependencies.catalog.resolveForExecution(
          candidate.record.definition.agentId,
          candidate.record.version,
          candidate.capabilityRecord.capability.capabilityId,
          authenticationContextRef
        );
        if (!matchesCatalogCandidate(
          resolution,
          candidate.record,
          candidate.capabilityRecord,
          principalReference,
          intent
        )) throw new PlanningCatalogSnapshotMismatchError();
        return { task, resolution, resourceReferences };
      } catch (error) {
        if (error instanceof AgentCatalogError && [
          'CATALOG_NOT_FOUND',
          'CATALOG_VERSION_NOT_ELIGIBLE',
          'CATALOG_CAPABILITY_NOT_FOUND'
        ].includes(error.code)) throw new PlanningCatalogSnapshotMismatchError();
        throw error;
      }
    }
    return null;
  }

  private async findClarification(
    request: SupervisorPlanningRequest,
    references: readonly PlanningResourceReference[]
  ): Promise<{ questions: readonly string[] }> {
    const availableContextReferences = references.map((reference) => ({
      type: reference.type,
      identifier: reference.referenceId
    }));
    const inputs = [
      ...(request.objective.kind === 'BOUNDED_TEXT'
        ? [{ requestId: request.requestId, content: request.objective.text }]
        : []),
      ...request.specialistTasks.map((task) => ({
        requestId: task.taskId,
        content: task.description
      }))
    ];
    const questions = new Set<string>();
    for (const input of inputs) {
      const understanding = await this.taskUnderstanding.understand({
        ...input,
        timeoutMs: PLANNING_TIMEOUT_MS,
        availableContextReferences
      });
      if (understanding.clarificationRequired || understanding.intent === 'OTHER_UNKNOWN') {
        understanding.clarificationQuestions.forEach((question) => questions.add(question));
      }
    }
    return { questions: [...questions].slice(0, 5) };
  }

  private async taskIntent(
    task: SpecialistTaskDefinition,
    references: readonly PlanningResourceReference[]
  ): Promise<TaskIntentCategory | null> {
    const understanding = await this.taskUnderstanding.understand({
      requestId: task.taskId,
      content: task.description,
      timeoutMs: PLANNING_TIMEOUT_MS,
      availableContextReferences: references.map((reference) => ({
        type: reference.type,
        identifier: reference.referenceId
      }))
    });
    return understanding.clarificationRequired
      || understanding.intent === 'OTHER_UNKNOWN'
      ? null
      : understanding.intent;
  }

  private resourcesForTask(
    request: SupervisorPlanningRequest,
    task: SpecialistTaskDefinition
  ): readonly PlanningResourceReference[] {
    return uniqueResources([
      ...(request.objective.kind === 'RESOURCE' ? [request.objective.reference] : []),
      ...(request.conversationReference
        ? [{ type: 'CONVERSATION' as const, referenceId: request.conversationReference }]
        : []),
      ...(request.taskReference ? [{ type: 'TASK' as const, referenceId: request.taskReference }] : []),
      ...task.resourceReferences
    ]);
  }

  private async validateResourceOwnership(
    references: readonly PlanningResourceReference[],
    principalReference: string,
    authenticationContextRef: string
  ): Promise<SupervisorPlanningIssue | null> {
    for (const reference of references) {
      const authorizationReference = toAuthorizationResourceReference(reference);
      if (!authorizationReference) return { code: 'PLANNING_RESOURCE_NOT_OWNED' };
      let resource: AuthorizationResource | null;
      try {
        resource = await this.dependencies.authorization.resolveTrustedResource(
          authenticationContextRef,
          authorizationReference
        );
      } catch {
        return { code: 'PLANNING_RESOURCE_UNAVAILABLE' };
      }
      if (!resource) return { code: 'PLANNING_RESOURCE_NOT_OWNED' };
      if (resource.ownerPrincipalId !== principalReference) {
        return { code: 'PLANNING_RESOURCE_NOT_OWNED' };
      }
    }
    return null;
  }

  private result(
    request: SupervisorPlanningRequest,
    principalReference: string | null,
    planId: string | null,
    status: SupervisorPlanningStatus,
    plan: AgentPlan | null,
    assignments: readonly SpecialistAssignment[],
    issues: readonly SupervisorPlanningIssue[],
    clarificationQuestions: readonly string[],
    createdAt: string,
    structurallyValid: boolean,
    authorizationEvaluated: boolean
  ): SupervisorPlanningResult {
    const stableId = planId ?? stableSupervisorPlanId({
      request,
      principalReference,
      assignments: []
    });
    const dependencyTasks = assignments.length > 0
      ? assignments
      : request.specialistTasks;
    return {
      schemaVersion: '1.0',
      planVersion: '1.0',
      planId: stableId,
      requestId: request.requestId,
      principalReference,
      status,
      plan,
      assignments,
      validation: {
        structurallyValid,
        authorizationEvaluated,
        readyForLaterExecution: status === 'READY_FOR_LATER_EXECUTION'
      },
      dependencies: dependencyTasks.flatMap((task) => task.dependsOn.map((dependsOnTaskId) => ({
        taskId: task.taskId,
        dependsOnTaskId
      }))).sort((left, right) =>
        left.taskId.localeCompare(right.taskId) || left.dependsOnTaskId.localeCompare(right.dependsOnTaskId)),
      outputHandoffs: request.outputHandoffs ?? [],
      issues,
      clarificationQuestions,
      createdAt
    };
  }
}

function validateOutputHandoffs(
  handoffs: readonly SpecialistOutputHandoff[],
  assignments: readonly ResolvedAssignment[]
): SupervisorPlanningIssue | null {
  const byTaskId = new Map(assignments.map((assignment) => [assignment.task.taskId, assignment]));
  for (const handoff of handoffs) {
    const source = byTaskId.get(handoff.fromTaskId);
    const target = byTaskId.get(handoff.toTaskId);
    const outputSchema = source?.resolution.capability.outputSchema;
    const inputSchema = target?.resolution.capability.inputSchema;
    if (!source || !target || outputSchema?.type !== 'object'
      || !outputSchema.properties || !outputSchema.required?.includes(handoff.outputKey)
      || !Object.hasOwn(outputSchema.properties, handoff.outputKey)
      || inputSchema?.type !== 'object' || !inputSchema.properties
      || !Object.hasOwn(inputSchema.properties, handoff.inputKey)) {
      return { code: 'PLANNING_HANDOFF_INVALID', taskId: handoff.toTaskId };
    }
  }
  return null;
}

function createAgentPlan(
  request: SupervisorPlanningRequest,
  planId: string,
  assignments: readonly ResolvedAssignment[],
  estimate: { durationMs: number; inputBytes: number; outputBytes: number }
): AgentPlan {
  const selectedAgents = [...new Map(assignments.map(({ resolution }) => [
    resolution.agentId,
    { agentId: resolution.agentId, version: resolution.version }
  ])).values()].sort((left, right) => left.agentId.localeCompare(right.agentId));
  const steps: AgentPlanStep[] = assignments.map(({ task, resolution, resourceReferences }) => ({
    stepId: task.taskId,
    agentId: resolution.agentId,
    capabilityId: resolution.capabilityId,
    dependsOn: [...task.dependsOn],
    input: structuredClone(task.input),
    requiredPermissions: [...resolution.declaredPermissions],
    resourceReferences: resourceReferences.map((reference) => ({ ...reference }))
  }));
  const requiredCapabilities = [...new Set(assignments.map(({ resolution }) => resolution.capabilityId))]
    .sort((left, right) => left.localeCompare(right));
  const requiredPermissions = [...new Set(assignments.flatMap(({ resolution }) =>
    resolution.declaredPermissions))].sort((left, right) => left.localeCompare(right));
  return {
    planId,
    taskId: request.taskReference ?? request.requestId,
    contractVersion: AGENT_CONTRACT_VERSION,
    objective: objectiveText(request),
    selectedAgents,
    steps,
    requiredCapabilities,
    requiredPermissions,
    expectedOutputs: assignments.map(({ task }) => task.expectedOutput),
    validationRequirements: ['Validate every specialist result against its exact catalog capability schema.'],
    resourceEstimate: {
      maxDurationMs: Math.max(1, estimate.durationMs),
      maxInputBytes: Math.max(1, estimate.inputBytes),
      maxOutputBytes: Math.max(1, estimate.outputBytes)
    },
    status: 'DRAFT'
  };
}

function createResolvedRegistry(assignments: readonly ResolvedAssignment[]): AgentRegistryLookup {
  const definitions = new Map(assignments.map(({ resolution }) => [
    resolution.agentId,
    resolution.definition
  ]));
  return { get: (agentId) => definitions.get(agentId) };
}

function matchesCatalogCandidate(
  resolution: AgentCatalogExecutionResolution,
  record: AgentCatalogVersionRecord,
  capabilityRecord: AgentCatalogVersionRecord['capabilities'][number],
  principalReference: string,
  intent: TaskIntentCategory
): boolean {
  return resolution.agentId === record.agentId
    && resolution.version === record.version
    && resolution.capabilityId === capabilityRecord.capability.capabilityId
    && resolution.definition.agentId === record.agentId
    && resolution.definition.version === record.version
    && resolution.definition.category === 'SPECIALIST'
    && resolution.definition.status === 'ACTIVE'
    && resolution.definition.owner.scope === 'USER'
    && resolution.definition.owner.ownerId === principalReference
    && resolution.definition.supportedIntents.includes(intent)
    && resolution.adapterType === capabilityRecord.adapterType
    && resolution.adapterType === 'DETERMINISTIC_TEST'
    && isDeepStrictEqual(resolution.capability, capabilityRecord.capability)
    && sameStrings(
      [...resolution.declaredPermissions].sort(),
      [...capabilityRecord.capability.requiredPermissions].sort()
    );
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function estimatePlan(assignments: readonly ResolvedAssignment[]): {
  durationMs: number;
  inputBytes: number;
  outputBytes: number;
} {
  return assignments.reduce((total, { task, resolution }) => ({
    durationMs: total.durationMs + resolution.capability.limits.timeoutMs,
    inputBytes: total.inputBytes + Buffer.byteLength(JSON.stringify(task.input), 'utf8'),
    outputBytes: total.outputBytes + resolution.capability.limits.maxOutputBytes
  }), { durationMs: 0, inputBytes: 0, outputBytes: 0 });
}

function toAssignment(
  assignment: ResolvedAssignment,
  decision: Pick<AuthorizationDecision, 'outcome' | 'reasonCodes'> & { decisionId: string | null }
): SpecialistAssignment {
  return {
    taskId: assignment.task.taskId,
    stepId: assignment.task.taskId,
    agentId: assignment.resolution.agentId,
    agentVersion: assignment.resolution.version,
    capabilityId: assignment.resolution.capabilityId,
    adapterType: assignment.resolution.adapterType,
    expectedOutput: assignment.task.expectedOutput,
    failureBehavior: SPECIALIST_FAILURE_BEHAVIOR,
    resourceBudget: {
      inputBytes: Buffer.byteLength(JSON.stringify(assignment.task.input), 'utf8'),
      maxInputBytes: assignment.resolution.capability.limits.maxInputBytes,
      maxOutputBytes: assignment.resolution.capability.limits.maxOutputBytes,
      maxDurationMs: assignment.resolution.capability.limits.timeoutMs
    },
    dependsOn: [...assignment.task.dependsOn],
    requiredPermissions: [...assignment.resolution.declaredPermissions],
    authorization: {
      outcome: decision.outcome,
      decisionReference: decision.decisionId,
      reasonCodes: [...decision.reasonCodes]
    }
  };
}

function planningAuthorizationStatus(
  assignments: readonly SpecialistAssignment[]
): SupervisorPlanningStatus {
  if (assignments.some(({ authorization }) => authorization.outcome === 'DENY')) return 'REJECTED';
  if (assignments.some(({ authorization }) => authorization.outcome === 'INDETERMINATE')) return 'INDETERMINATE';
  if (assignments.some(({ authorization }) => authorization.outcome === 'REQUIRES_APPROVAL')) {
    return 'APPROVAL_REQUIRED';
  }
  return 'READY_FOR_LATER_EXECUTION';
}

function issueForStatus(
  status: SupervisorPlanningStatus,
  assignments: readonly SpecialistAssignment[]
): SupervisorPlanningIssue | null {
  const failed = assignments.find(({ authorization }) =>
    status === 'REJECTED'
      ? authorization.outcome === 'DENY'
      : status === 'INDETERMINATE'
        ? authorization.outcome === 'INDETERMINATE'
        : authorization.outcome === 'REQUIRES_APPROVAL');
  if (!failed) return null;
  return {
    code: status === 'REJECTED'
      ? 'PLANNING_AUTHORIZATION_DENIED'
      : status === 'INDETERMINATE'
        ? 'PLANNING_AUTHORIZATION_INDETERMINATE'
        : 'PLANNING_APPROVAL_REQUIRED',
    taskId: failed.taskId
  };
}

function uniqueResources(
  references: readonly PlanningResourceReference[]
): PlanningResourceReference[] {
  const byKey = new Map(references.map((reference) => [
    `${reference.type}:${reference.referenceId}`,
    reference
  ]));
  return [...byKey.values()].sort((left, right) =>
    left.type.localeCompare(right.type) || left.referenceId.localeCompare(right.referenceId));
}

function resourcesForRequest(request: SupervisorPlanningRequest): PlanningResourceReference[] {
  return uniqueResources([
    ...(request.objective.kind === 'RESOURCE' ? [request.objective.reference] : []),
    ...(request.conversationReference
      ? [{ type: 'CONVERSATION' as const, referenceId: request.conversationReference }]
      : []),
    ...(request.taskReference ? [{ type: 'TASK' as const, referenceId: request.taskReference }] : []),
    ...request.specialistTasks.flatMap((task) => task.resourceReferences)
  ]);
}

function objectiveText(request: SupervisorPlanningRequest): string {
  return request.objective.kind === 'BOUNDED_TEXT'
    ? request.objective.text
    : `Authorized objective reference: ${request.objective.reference.type}:${request.objective.reference.referenceId}`;
}

function planningCorrelation(planId: string, taskId: string): string {
  return stableSupervisorPlanId({ planId, taskId });
}
