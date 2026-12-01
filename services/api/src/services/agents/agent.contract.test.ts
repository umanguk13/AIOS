import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AgentContractError,
  validateAgentDefinition,
  validateAgentPlan,
  validateAgentPlanStructure,
  validateAgentRequest,
  validateAgentResponse,
  updateAgentPlanStatus,
  type AgentDefinition,
  type AgentPlan,
  type AgentRequest
} from './agent.contract.js';
import { InMemoryAgentRegistry } from './agent.registry.js';

const objectSchema = {
  type: 'object',
  properties: { prompt: { type: 'string', maxLength: 100 } },
  required: ['prompt'],
  additionalProperties: false
} as const;
const outputSchema = {
  type: 'object',
  properties: { answer: { type: 'string', maxLength: 500 } },
  required: ['answer'],
  additionalProperties: false
} as const;

function definition(overrides: Partial<AgentDefinition> = {}): AgentDefinition {
  return {
    agentId: 'text-specialist',
    name: 'Text specialist',
    description: 'Handles bounded text analysis requests.',
    version: '1.0.0',
    category: 'SPECIALIST',
    status: 'ACTIVE',
    owner: { scope: 'PLATFORM' },
    supportedTaskTypes: ['TEXT_ANALYSIS'],
    supportedIntents: ['KNOWLEDGE', 'RESEARCH'],
    capabilities: [{
      capabilityId: 'task.text.analysis',
      operation: 'TEXT_ANALYSIS',
      inputSchema: objectSchema,
      outputSchema,
      requiredPermissions: [],
      limits: { maxInputBytes: 1_024, maxOutputBytes: 4_096, timeoutMs: 120_000 },
      contractVersion: '1.0'
    }],
    requestedPermissions: [],
    dependencies: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  };
}

function registry(...definitions: AgentDefinition[]): InMemoryAgentRegistry {
  const instance = new InMemoryAgentRegistry({ authorizeActivation: () => true });
  definitions.forEach((item) => instance.register(item));
  return instance;
}

function request(overrides: Partial<AgentRequest> = {}): AgentRequest {
  return {
    requestId: 'request-1',
    agentId: 'text-specialist',
    capabilityId: 'task.text.analysis',
    contractVersion: '1.0',
    taskId: 'task-1',
    taskDescription: 'Summarize this report.',
    input: { prompt: 'Summarize the report.' },
    contextReferences: [{ type: 'DOCUMENT', referenceId: 'document-1' }],
    deadline: new Date(Date.now() + 60_000).toISOString(),
    resourceBudgetRef: 'budget-1',
    authorizationContextRef: 'authz-1',
    ...overrides
  };
}

function plan(overrides: Partial<AgentPlan> = {}): AgentPlan {
  return {
    planId: 'plan-1',
    taskId: 'task-1',
    contractVersion: '1.0',
    objective: 'Summarize the supplied report.',
    selectedAgents: [{ agentId: 'text-specialist', version: '1.0.0' }],
    steps: [{
      stepId: 'summarize',
      agentId: 'text-specialist',
      capabilityId: 'task.text.analysis',
      dependsOn: [],
      input: { prompt: 'Summarize the report.' },
      requiredPermissions: []
    }],
    requiredCapabilities: ['task.text.analysis'],
    requiredPermissions: [],
    expectedOutputs: ['A concise report summary.'],
    validationRequirements: ['Result conforms to the declared output schema.'],
    status: 'VALIDATING',
    ...overrides
  };
}

test('agent definitions validate supported operations, capabilities and permissions', () => {
  assert.equal(validateAgentDefinition(definition()).agentId, 'text-specialist');
  assert.throws(() => validateAgentDefinition(definition({ agentId: '' })), errorCode('AGENT_DEFINITION_INVALID'));
  assert.throws(() => validateAgentDefinition(definition({ version: 'v1' })), errorCode('AGENT_DEFINITION_INVALID'));
  assert.throws(() => validateAgentDefinition(definition({ version: '1.0.0-01' })), errorCode('AGENT_DEFINITION_INVALID'));
  assert.throws(() => validateAgentDefinition(definition({
    capabilities: [{ ...definition().capabilities[0], capabilityId: 'task.unknown' } as never]
  })), errorCode('AGENT_DEFINITION_INVALID'));
  assert.throws(() => validateAgentDefinition(definition({
    requestedPermissions: [],
    capabilities: [{
      ...definition().capabilities[0],
      requiredPermissions: ['terminal.execute']
    }]
  })), errorCode('AGENT_DEFINITION_INVALID'));
  assert.throws(() => validateAgentDefinition(definition({
    metadata: { nested: { api_key: 'must-not-be-stored' } }
  })), errorCode('AGENT_DEFINITION_INVALID'));
});

test('registry rejects duplicate identifiers, gates activation, filters deterministically, and disables agents', () => {
  const deniedRegistry = new InMemoryAgentRegistry({ authorizeActivation: () => false });
  assert.throws(() => deniedRegistry.register(definition()), errorCode('AGENT_PERMISSION_DENIED'));

  const agents = registry(definition(), definition({
    agentId: 'conversation-agent',
    name: 'Conversation agent',
    supportedTaskTypes: ['CONVERSATION'],
    supportedIntents: ['CONVERSATION'],
    capabilities: [{
      ...definition().capabilities[0],
      capabilityId: 'task.conversation',
      operation: 'CONVERSATION'
    }]
  }));
  assert.deepEqual(agents.listEligible({ intent: 'KNOWLEDGE' }).map((item) => item.agentId), ['text-specialist']);
  assert.deepEqual(agents.listEligible({ capabilityId: 'task.conversation' }).map((item) => item.agentId), ['conversation-agent']);
  assert.throws(() => agents.register(definition()), errorCode('AGENT_REGISTRATION_CONFLICT'));
  assert.equal(agents.disable('text-specialist').status, 'DISABLED');
  assert.deepEqual(agents.listEligible().map((item) => item.agentId), ['conversation-agent']);
  assert.equal(agents.isContractCompatible('1.0'), true);
  assert.equal(agents.isContractCompatible('2.0'), false);
  assert.throws(() => agents.updateStatus('conversation-agent', 'UNKNOWN' as never),
    errorCode('AGENT_DEFINITION_INVALID'));
});

test('agent requests enforce correlation, schemas, active registration, version and trusted authorization', () => {
  const agents = registry(definition());
  const authorization = { authorize: () => true };
  const validRequest = request();
  assert.deepEqual(validateAgentRequest(validRequest, agents, authorization), validRequest);
  assert.throws(() => validateAgentRequest(request({ taskId: undefined, correlationRef: undefined }), agents, authorization),
    errorCode('AGENT_REQUEST_INVALID'));
  assert.throws(() => validateAgentRequest(request({ contractVersion: '2.0' as '1.0' }), agents, authorization),
    errorCode('AGENT_CONTRACT_UNSUPPORTED'));
  assert.throws(() => validateAgentRequest(request({ input: { prompt: 42 } }), agents, authorization),
    errorCode('AGENT_REQUEST_INVALID'));
  assert.throws(() => validateAgentRequest(request({
    deadline: '2099-01-01T00:00:00.000Z'
  }), agents, authorization), errorCode('AGENT_REQUEST_INVALID'));
  assert.throws(() => validateAgentRequest(request({
    deadline: '2026-02-31T00:00:00.000Z'
  }), agents, authorization), errorCode('AGENT_REQUEST_INVALID'));
  assert.throws(() => validateAgentRequest(request(), agents, { authorize: () => false }),
    errorCode('AGENT_PERMISSION_DENIED'));
  const protectedAgent = definition({
    requestedPermissions: ['files.read'],
    capabilities: [{
      ...definition().capabilities[0],
      requiredPermissions: ['files.read']
    }]
  });
  assert.throws(() => validateAgentRequest(request(), registry(protectedAgent), { authorize: () => false }),
    errorCode('AGENT_PERMISSION_DENIED'));
  assert.throws(() => validateAgentRequest(request({ agentId: 'missing-agent' }), agents, authorization),
    errorCode('AGENT_NOT_FOUND'));
  agents.disable('text-specialist');
  assert.throws(() => validateAgentRequest(request(), agents, authorization), errorCode('AGENT_DISABLED'));
});

test('agent responses are matched to their request and validated against capability output', () => {
  const agents = registry(definition());
  const agentRequest = request();
  const response = {
    requestId: agentRequest.requestId,
    agentId: agentRequest.agentId,
    contractVersion: '1.0',
    status: 'SUCCEEDED',
    result: { answer: 'A short summary.' },
    warnings: [],
    evidenceReferences: [{ type: 'DOCUMENT', referenceId: 'document-1' }],
    completedAt: new Date().toISOString(),
    durationMs: 100
  };
  assert.equal(validateAgentResponse(response, agentRequest, agents).status, 'SUCCEEDED');
  assert.throws(() => validateAgentResponse({ ...response, requestId: 'other' }, agentRequest, agents),
    errorCode('AGENT_RESPONSE_INVALID'));
  assert.throws(() => validateAgentResponse({ ...response, result: { unsupported: true } }, agentRequest, agents),
    errorCode('AGENT_RESPONSE_INVALID'));
  assert.throws(() => validateAgentResponse({ ...response, status: 'UNKNOWN' }, agentRequest, agents),
    errorCode('AGENT_RESPONSE_INVALID'));
  assert.throws(() => validateAgentResponse({ ...response, durationMs: 120_001 }, agentRequest, agents),
    errorCode('AGENT_RESPONSE_INVALID'));
});

test('agent plans require active compatible agents, authorized declared permissions, and acyclic dependencies', () => {
  const agents = registry(definition());
  const authorization = { authorize: () => true };
  assert.equal(validateAgentPlan(plan(), agents, authorization, 'authz-1').status, 'READY');

  assert.throws(() => validateAgentPlan(plan({
    steps: [{ ...plan().steps[0], dependsOn: ['missing-step'] }]
  }), agents, authorization, 'authz-1'), errorCode('AGENT_PLAN_INVALID'));

  assert.throws(() => validateAgentPlan(plan({
    steps: [
      { ...plan().steps[0], stepId: 'first', dependsOn: ['second'] },
      { ...plan().steps[0], stepId: 'second', dependsOn: ['first'] }
    ]
  }), agents, authorization, 'authz-1'), errorCode('AGENT_PLAN_INVALID'));

  assert.throws(() => validateAgentPlan(plan({
    requiredPermissions: ['terminal.execute']
  }), agents, authorization, 'authz-1'), errorCode('AGENT_PLAN_INVALID'));

  assert.throws(() => validateAgentPlan(plan(), agents, { authorize: () => false }, 'authz-1'),
    errorCode('AGENT_PERMISSION_DENIED'));

  const rejected = updateAgentPlanStatus(plan(), 'REJECTED');
  assert.equal(rejected.status, 'REJECTED');
  assert.throws(() => validateAgentPlan(rejected, agents, authorization, 'authz-1'),
    errorCode('AGENT_PLAN_REJECTED'));
  assert.throws(() => updateAgentPlanStatus(rejected, 'READY'), errorCode('AGENT_PLAN_INVALID'));
});

test('structural plan validation separates shape checks from authorization', () => {
  const agents = registry(definition());
  const validated = validateAgentPlanStructure(plan(), agents, 'authz-1');
  assert.equal(validated.status, 'VALIDATING');
  assert.throws(() => validateAgentPlanStructure(plan(), agents, ''),
    errorCode('AGENT_PLAN_INVALID'));
});

test('request and response errors have bounded safe diagnostics', () => {
  assert.throws(() => validateAgentRequest(request({
    contextReferences: Array.from({ length: 21 }, (_, index) => ({ type: 'TASK', referenceId: `task-${index}` }))
  }), registry(definition()), { authorize: () => true }), errorCode('AGENT_REQUEST_INVALID'));

  const error = {
    code: 'PROVIDER_FAILURE',
    category: 'PROVIDER',
    retryable: true,
    userMessage: 'The requested provider is temporarily unavailable.',
    diagnosticRef: 'diag-1'
  };
  const agentRequest = request();
  const validResponse = {
    requestId: agentRequest.requestId,
    agentId: agentRequest.agentId,
    contractVersion: '1.0',
    status: 'FAILED',
    result: { answer: '' },
    warnings: [],
    evidenceReferences: [],
    completedAt: new Date().toISOString(),
    durationMs: 50,
    error
  };
  assert.equal(validateAgentResponse(validResponse, agentRequest, registry(definition())).error?.diagnosticRef, 'diag-1');
  assert.throws(() => validateAgentResponse({
    ...validResponse,
    error: { ...error, userMessage: 'Provider password is abc' }
  }, agentRequest, registry(definition())), errorCode('AGENT_RESPONSE_INVALID'));
});

function errorCode(code: string): (error: unknown) => boolean {
  return (error: unknown) => error instanceof AgentContractError && error.code === code;
}
