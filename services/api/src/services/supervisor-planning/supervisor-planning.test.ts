import test from 'node:test';
import assert from 'node:assert/strict';
import type { AgentDefinition } from '../agents/agent.contract.js';
import { AgentCatalogError } from '../agents/agent-catalog.contract.js';
import type {
  AgentCatalogExecutionResolution,
  AgentCatalogVersionRecord
} from '../agents/agent-catalog.contract.js';
import type {
  AuthorizationDecision,
  AuthorizationOutcome,
  AuthorizationResourceReference
} from '../authorization/authorization.service.js';
import type { SupervisorPlanningRequest } from './supervisor-planning.contract.js';
import { parseSupervisorPlanningRequest } from './supervisor-planning.contract.js';
import { SupervisorPlanningService } from './supervisor-planning.service.js';

const CAPABILITY_ID = 'task.text.generation';
const PERMISSION_ID = 'agent.execute';

test('supervisor planning rejects cyclic specialist dependencies', () => {
  const request = createRequest();
  request.specialistTasks = [
    { ...request.specialistTasks[0]!, taskId: 'first', dependsOn: ['second'] },
    { ...request.specialistTasks[0]!, taskId: 'second', dependsOn: ['first'] }
  ];

  assert.throws(() => parseSupervisorPlanningRequest(request), { code: 'SUPERVISOR_PLANNING_DEPENDENCY_INVALID' });
});

test('supervisor planning validates contract versions, limits, and bounded inputs', () => {
  const valid = createRequest();
  assert.equal(parseSupervisorPlanningRequest(valid).requestId, valid.requestId);

  assert.throws(() => parseSupervisorPlanningRequest({
    ...valid,
    schemaVersion: '2.0'
  }), { code: 'SUPERVISOR_PLANNING_SCHEMA_UNSUPPORTED' });
  assert.throws(() => parseSupervisorPlanningRequest({
    ...valid,
    constraints: { ...valid.constraints, maxDelegationDepth: 2 }
  }), { code: 'SUPERVISOR_PLANNING_REQUEST_INVALID' });
  assert.throws(() => parseSupervisorPlanningRequest({
    ...valid,
    principalReference: 'caller-selected-principal'
  }), { code: 'SUPERVISOR_PLANNING_REQUEST_INVALID' });
  assert.throws(() => parseSupervisorPlanningRequest({
    ...valid,
    constraints: { ...valid.constraints, maxSpecialistSteps: 1 },
    specialistTasks: [
      ...valid.specialistTasks,
      { ...valid.specialistTasks[0]!, taskId: 'second' }
    ]
  }), { code: 'SUPERVISOR_PLANNING_REQUEST_INVALID' });
  assert.throws(() => parseSupervisorPlanningRequest({
    ...valid,
    specialistTasks: [{
      ...valid.specialistTasks[0]!,
      input: { apiKey: 'must-not-be-accepted' }
    }]
  }), { code: 'SUPERVISOR_PLANNING_REQUEST_INVALID' });
});

test('supervisor planning returns a stable, authorized plan without invoking execution', async () => {
  let resolutionChecks = 0;
  const service = new SupervisorPlanningService({
    catalog: {
      listEligible: async () => [catalogRecord()],
      resolveForExecution: async () => catalogResolution(),
      assertPlanningResolutionsCurrent: async () => {
        resolutionChecks += 1;
        return true;
      }
    },
    authorization: {
      resolveTrustedPrincipal: async () => 'owner-id',
      resolveTrustedResource: async (_context, reference) => ({
        contractVersion: '1.0' as const,
        resourceType: reference.resourceType,
        resourceId: reference.resourceId,
        ownerPrincipalId: 'owner-id',
        applicationScope: 'test',
        tenantRef: null,
        sensitivity: 'PERSONAL'
      }),
      evaluateAgentRequest: async () => authorizationDecision('ALLOW')
    }
  });
  const request = createRequest();

  const first = await service.plan(request, 'trusted-context');
  const replay = await service.plan(request, 'trusted-context');

  assert.equal(first.status, 'READY_FOR_LATER_EXECUTION');
  assert.equal(first.plan?.status, 'READY');
  assert.equal(first.assignments[0]?.authorization.outcome, 'ALLOW');
  assert.equal(first.assignments[0]?.expectedOutput, 'A source module');
  assert.equal(first.assignments[0]?.failureBehavior, 'STOP_REMAINING_STEPS_ON_FAILURE');
  assert.deepEqual(first.assignments[0]?.resourceBudget, {
    inputBytes: Buffer.byteLength(JSON.stringify(request.specialistTasks[0]?.input), 'utf8'),
    maxInputBytes: 1_024,
    maxOutputBytes: 1_024,
    maxDurationMs: 5_000
  });
  assert.equal(first.plan?.resourceEstimate?.maxOutputBytes, 1_024);
  assert.equal(first.planId, replay.planId);
  assert.equal(resolutionChecks, 2);
});

test('supervisor planning topologically orders assignments and returns explicit dependencies', async () => {
  const catalog = {
    listEligible: async () => [catalogRecord()],
    resolveForExecution: async () => catalogResolution(),
    assertPlanningResolutionsCurrent: async () => true
  };
  const authorization = {
    resolveTrustedPrincipal: async () => 'owner-id',
    resolveTrustedResource: async (_context: string, reference: AuthorizationResourceReference) => ({
      ...reference,
      contractVersion: '1.0' as const,
      ownerPrincipalId: 'owner-id',
      applicationScope: 'test',
      tenantRef: null,
      sensitivity: 'PERSONAL' as const
    }),
    evaluateAgentRequest: async () => authorizationDecision('ALLOW')
  };
  const service = new SupervisorPlanningService({ catalog, authorization });
  const request = createRequest();
  const task = request.specialistTasks[0]!;
  request.specialistTasks = [
    { ...task, taskId: 'final', dependsOn: ['prepare'] },
    { ...task, taskId: 'prepare', dependsOn: [] }
  ];

  const result = await service.plan(request, 'trusted-context');
  const equivalentRequest = createRequest();
  equivalentRequest.specialistTasks = [...request.specialistTasks].reverse();
  equivalentRequest.deadline = request.deadline;
  const equivalent = await service.plan(equivalentRequest, 'trusted-context');

  assert.equal(result.status, 'READY_FOR_LATER_EXECUTION');
  assert.deepEqual(result.assignments.map((assignment) => assignment.taskId), ['prepare', 'final']);
  assert.deepEqual(result.dependencies, [{ taskId: 'final', dependsOnTaskId: 'prepare' }]);
  assert.deepEqual(result.plan?.steps.map((step) => step.stepId), ['prepare', 'final']);
  assert.equal(result.planId, equivalent.planId);
});

test('supervisor planning binds only required output keys into direct dependency inputs', async () => {
  const service = new SupervisorPlanningService({
    catalog: {
      listEligible: async () => [catalogRecord()],
      resolveForExecution: async () => catalogResolution(),
      assertPlanningResolutionsCurrent: async () => true
    },
    authorization: {
      resolveTrustedPrincipal: async () => 'owner-id',
      resolveTrustedResource: async (_context: string, reference: AuthorizationResourceReference) => ({
        ...reference,
        contractVersion: '1.0' as const,
        ownerPrincipalId: 'owner-id',
        applicationScope: 'test',
        tenantRef: null,
        sensitivity: 'PERSONAL' as const
      }),
      evaluateAgentRequest: async () => authorizationDecision('ALLOW')
    }
  });
  const request = createRequest();
  const task = request.specialistTasks[0]!;
  const outputHandoffs = [{
    fromTaskId: 'prepare',
    outputKey: 'result',
    toTaskId: 'finish',
    inputKey: 'context'
  }];
  request.specialistTasks = [
    { ...task, taskId: 'prepare', dependsOn: [] },
    { ...task, taskId: 'finish', dependsOn: ['prepare'], input: { prompt: 'Use only declared context.' } }
  ];
  request.outputHandoffs = outputHandoffs;

  const result = await service.plan(request, 'trusted-context');

  assert.equal(result.status, 'READY_FOR_LATER_EXECUTION');
  assert.deepEqual(result.outputHandoffs, outputHandoffs);
  assert.throws(() => parseSupervisorPlanningRequest({
    ...request,
    outputHandoffs: [{ ...outputHandoffs[0]!, toTaskId: 'finish', fromTaskId: 'finish' }]
  }), { code: 'SUPERVISOR_PLANNING_REQUEST_INVALID' });
});

test('supervisor planning rejects missing specialists and explicit authorization denials', async () => {
  const authorization = {
    resolveTrustedPrincipal: async () => 'owner-id',
    resolveTrustedResource: async (_context: string, reference: AuthorizationResourceReference) => ({
      ...reference,
      contractVersion: '1.0' as const,
      ownerPrincipalId: 'owner-id',
      applicationScope: 'test',
      tenantRef: null,
      sensitivity: 'PERSONAL' as const
    }),
    evaluateAgentRequest: async () => authorizationDecision('DENY')
  };
  const missingSpecialist = new SupervisorPlanningService({
    catalog: {
      listEligible: async () => [],
      resolveForExecution: async () => catalogResolution(),
      assertPlanningResolutionsCurrent: async () => true
    },
    authorization
  });
  const unavailable = await missingSpecialist.plan(createRequest(), 'trusted-context');
  assert.equal(unavailable.status, 'REJECTED');
  assert.equal(unavailable.issues[0]?.code, 'PLANNING_CAPABILITY_UNAVAILABLE');

  const denied = new SupervisorPlanningService({
    catalog: {
      listEligible: async () => [catalogRecord()],
      resolveForExecution: async () => catalogResolution(),
      assertPlanningResolutionsCurrent: async () => true
    },
    authorization
  });
  const denial = await denied.plan(createRequest(), 'trusted-context');
  assert.equal(denial.status, 'REJECTED');
  assert.equal(denial.assignments[0]?.authorization.outcome, 'DENY');
  assert.equal(denial.issues[0]?.code, 'PLANNING_AUTHORIZATION_DENIED');
});

test('supervisor planning preserves approval requirements and rejects unowned resources', async () => {
  const catalog = {
    listEligible: async () => [catalogRecord()],
    resolveForExecution: async () => catalogResolution(),
    assertPlanningResolutionsCurrent: async () => true
  };
  const approvalService = new SupervisorPlanningService({
    catalog,
    authorization: {
      resolveTrustedPrincipal: async () => 'owner-id',
      resolveTrustedResource: async (_context, reference) => ({
        contractVersion: '1.0',
        resourceType: reference.resourceType,
        resourceId: reference.resourceId,
        ownerPrincipalId: 'owner-id',
        applicationScope: 'test',
        tenantRef: null,
        sensitivity: 'PERSONAL'
      }),
      evaluateAgentRequest: async () => authorizationDecision('REQUIRES_APPROVAL')
    }
  });
  const approval = await approvalService.plan(createRequest(), 'trusted-context');
  assert.equal(approval.status, 'APPROVAL_REQUIRED');
  assert.equal(approval.validation.readyForLaterExecution, false);

  const unauthorizedService = new SupervisorPlanningService({
    catalog,
    authorization: {
      resolveTrustedPrincipal: async () => 'owner-id',
      resolveTrustedResource: async (_context, reference) => ({
        contractVersion: '1.0',
        resourceType: reference.resourceType,
        resourceId: reference.resourceId,
        ownerPrincipalId: 'other-owner',
        applicationScope: 'test',
        tenantRef: null,
        sensitivity: 'PERSONAL'
      }),
      evaluateAgentRequest: async () => authorizationDecision('ALLOW')
    }
  });
  const unauthorizedRequest = createRequest();
  unauthorizedRequest.objective = {
    kind: 'RESOURCE',
    reference: { type: 'DOCUMENT', referenceId: 'private-document' }
  };

  const unauthorized = await unauthorizedService.plan(unauthorizedRequest, 'trusted-context');
  assert.equal(unauthorized.status, 'REJECTED');
  assert.equal(unauthorized.issues[0]?.code, 'PLANNING_RESOURCE_NOT_OWNED');
});

test('supervisor planning returns indeterminate results for unavailable identity, resources, or catalog', async () => {
  const catalog = {
    listEligible: async () => [catalogRecord()],
    resolveForExecution: async () => catalogResolution(),
    assertPlanningResolutionsCurrent: async () => true
  };
  const baseAuthorization = {
    resolveTrustedPrincipal: async () => 'owner-id',
    resolveTrustedResource: async (_context: string, reference: AuthorizationResourceReference) => ({
      ...reference,
      contractVersion: '1.0' as const,
      ownerPrincipalId: 'owner-id',
      applicationScope: 'test',
      tenantRef: null,
      sensitivity: 'PERSONAL' as const
    }),
    evaluateAgentRequest: async () => authorizationDecision('ALLOW')
  };
  const identityFailure = new SupervisorPlanningService({
    catalog,
    authorization: {
      ...baseAuthorization,
      resolveTrustedPrincipal: async () => null
    }
  });
  const noIdentity = await identityFailure.plan(createRequest(), 'untrusted-context');
  assert.equal(noIdentity.status, 'INDETERMINATE');
  assert.equal(noIdentity.issues[0]?.code, 'PLANNING_IDENTITY_UNAVAILABLE');

  const resourceFailure = new SupervisorPlanningService({
    catalog,
    authorization: {
      ...baseAuthorization,
      resolveTrustedResource: async () => {
        throw new Error('resource lookup failed');
      }
    }
  });
  const resourceRequest = createRequest();
  resourceRequest.objective = {
    kind: 'RESOURCE',
    reference: { type: 'DOCUMENT', referenceId: 'source-doc' }
  };
  const noResource = await resourceFailure.plan(resourceRequest, 'trusted-context');
  assert.equal(noResource.status, 'INDETERMINATE');
  assert.equal(noResource.issues[0]?.code, 'PLANNING_RESOURCE_UNAVAILABLE');

  const catalogFailure = new SupervisorPlanningService({
    catalog: { ...catalog, listEligible: async () => { throw new Error('catalog unavailable'); } },
    authorization: baseAuthorization
  });
  const noCatalog = await catalogFailure.plan(createRequest(), 'trusted-context');
  assert.equal(noCatalog.status, 'INDETERMINATE');
  assert.equal(noCatalog.issues[0]?.code, 'PLANNING_CATALOG_UNAVAILABLE');
});

test('supervisor planning fails closed on changed catalog snapshots and authorization failures', async () => {
  const catalog = {
    listEligible: async () => [catalogRecord()],
    resolveForExecution: async () => catalogResolution(),
    assertPlanningResolutionsCurrent: async () => false
  };
  const baseAuthorization = {
    resolveTrustedPrincipal: async () => 'owner-id',
    resolveTrustedResource: async (_context: string, reference: AuthorizationResourceReference) => ({
      ...reference,
      contractVersion: '1.0' as const,
      ownerPrincipalId: 'owner-id',
      applicationScope: 'test',
      tenantRef: null,
      sensitivity: 'PERSONAL' as const
    })
  };
  const changedSnapshotService = new SupervisorPlanningService({
    catalog,
    authorization: {
      ...baseAuthorization,
      evaluateAgentRequest: async () => authorizationDecision('ALLOW')
    }
  });
  const changedSnapshot = await changedSnapshotService.plan(createRequest(), 'trusted-context');
  assert.equal(changedSnapshot.status, 'REJECTED');
  assert.equal(changedSnapshot.issues[0]?.code, 'PLANNING_CATALOG_CHANGED');

  const changedResolutionService = new SupervisorPlanningService({
    catalog: {
      ...catalog,
      resolveForExecution: async () => {
        throw new AgentCatalogError('CATALOG_VERSION_NOT_ELIGIBLE');
      }
    },
    authorization: {
      ...baseAuthorization,
      evaluateAgentRequest: async () => authorizationDecision('ALLOW')
    }
  });
  const changedResolution = await changedResolutionService.plan(createRequest(), 'trusted-context');
  assert.equal(changedResolution.status, 'REJECTED');
  assert.equal(changedResolution.issues[0]?.code, 'PLANNING_CATALOG_CHANGED');

  const mismatchedResolutionService = new SupervisorPlanningService({
    catalog: {
      ...catalog,
      resolveForExecution: async () => ({ ...catalogResolution(), version: '2.0.0' })
    },
    authorization: {
      ...baseAuthorization,
      evaluateAgentRequest: async () => authorizationDecision('ALLOW')
    }
  });
  const mismatchedResolution = await mismatchedResolutionService.plan(createRequest(), 'trusted-context');
  assert.equal(mismatchedResolution.status, 'REJECTED');
  assert.equal(mismatchedResolution.issues[0]?.code, 'PLANNING_CATALOG_CHANGED');

  const failedAuthorizationService = new SupervisorPlanningService({
    catalog: { ...catalog, assertPlanningResolutionsCurrent: async () => true },
    authorization: {
      ...baseAuthorization,
      evaluateAgentRequest: async () => {
        throw new Error('policy provider failure');
      }
    }
  });
  const failedAuthorization = await failedAuthorizationService.plan(createRequest(), 'trusted-context');
  assert.equal(failedAuthorization.status, 'INDETERMINATE');
  assert.equal(failedAuthorization.assignments[0]?.authorization.decisionReference, null);
});

function createRequest(): SupervisorPlanningRequest {
  return {
    schemaVersion: '1.0',
    requestId: 'planning-request',
    idempotencyReference: 'planning-request-key',
    objective: { kind: 'BOUNDED_TEXT', text: 'Plan and implement a TypeScript module' },
    specialistTasks: [{
      taskId: 'implement',
      description: 'Implement TypeScript code for a module',
      capabilityId: CAPABILITY_ID,
      dependsOn: [],
      input: { prompt: 'Implement a small TypeScript module.' },
      resourceReferences: [],
      expectedOutput: 'A source module'
    }],
    permittedCapabilityIds: [CAPABILITY_ID],
    deadline: new Date(Date.now() + 60_000).toISOString(),
    constraints: {
      maxSpecialistSteps: 8,
      maxDelegationDepth: 1,
      maxDurationMs: 30_000,
      maxInputBytes: 4_096,
      maxOutputBytes: 4_096
    }
  };
}

function catalogRecord(): AgentCatalogVersionRecord {
  const definition = agentDefinition();
  return {
    agentId: definition.agentId,
    version: definition.version,
    status: 'ACTIVE',
    contractSchemaVersion: '1.0',
    definition,
    capabilities: [{
      capability: definition.capabilities[0]!,
      capabilityKey: 'text-generation',
      displayName: 'Text generation',
      description: 'Generate bounded text output.',
      inputSchemaRef: 'input-schema',
      outputSchemaRef: 'output-schema',
      status: 'ACTIVE',
      adapterType: 'DETERMINISTIC_TEST',
      createdByPrincipalId: 'owner-id'
    }],
    createdByPrincipalId: 'owner-id',
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString()
  };
}

function catalogResolution(): AgentCatalogExecutionResolution {
  const definition = agentDefinition();
  return {
    agentId: definition.agentId,
    version: definition.version,
    capabilityId: CAPABILITY_ID,
    definition,
    capability: definition.capabilities[0]!,
    declaredPermissions: [PERMISSION_ID],
    adapterType: 'DETERMINISTIC_TEST'
  };
}

function agentDefinition(): AgentDefinition {
  const now = new Date(0).toISOString();
  return {
    agentId: 'planner-agent',
    name: 'Planner test specialist',
    description: 'A deterministic specialist used by supervisor planning tests.',
    version: '1.0.0',
    category: 'SPECIALIST',
    status: 'ACTIVE',
    owner: { scope: 'USER', ownerId: 'owner-id' },
    supportedTaskTypes: ['TEXT_GENERATION'],
    supportedIntents: ['CODING'],
    capabilities: [{
      capabilityId: CAPABILITY_ID,
      operation: 'TEXT_GENERATION',
      inputSchema: {
        type: 'object',
        properties: {
          prompt: { type: 'string', maxLength: 100 },
          context: { type: 'string', maxLength: 100 }
        },
        required: ['prompt'],
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        properties: { result: { type: 'string', maxLength: 100 } },
        required: ['result'],
        additionalProperties: false
      },
      requiredPermissions: [PERMISSION_ID],
      limits: { maxInputBytes: 1_024, maxOutputBytes: 1_024, timeoutMs: 5_000 },
      contractVersion: '1.0'
    }],
    requestedPermissions: [PERMISSION_ID],
    dependencies: [],
    createdAt: now,
    updatedAt: now
  };
}

function authorizationDecision(outcome: AuthorizationOutcome): AuthorizationDecision {
  return {
    contractVersion: '1.0',
    decisionId: `decision-${outcome.toLowerCase()}`,
    allowed: outcome === 'ALLOW',
    outcome,
    principalRef: 'owner-id',
    action: 'EXECUTE',
    resource: { resourceType: 'AGENT', resourceId: 'planner-agent' },
    policyReferences: [],
    reasonCodes: outcome === 'ALLOW' ? ['ALLOWED'] : ['APPROVAL_REQUIRED'],
    evaluatedAt: new Date(0).toISOString(),
    approvalRequired: outcome === 'REQUIRES_APPROVAL'
  };
}
