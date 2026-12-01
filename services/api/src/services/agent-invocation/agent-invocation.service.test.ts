import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Sequelize } from 'sequelize';
import { registerModels } from '../../database/models/index.js';
import type { AgentDefinition, AgentPlan } from '../agents/agent.contract.js';
import type { AgentCatalogExecutionResolution } from '../agents/agent-catalog.contract.js';
import type { AgentExecutionRequest } from '../agent-execution/agent-execution.contract.js';
import type { AgentExecutionAdapter } from '../agent-execution/agent-execution.adapter.js';
import type { AgentInvocationServiceDependencies } from './agent-invocation.service.js';
import { AgentInvocationService } from './agent-invocation.service.js';

test('invocation rejects unsupported request fields and schema versions before catalog access', async () => {
  const { service, calls, close } = createService();
  try {
    const request = createRequest();
    await assert.rejects(() => service.invoke({ ...request, code: 'not executable' }, 'trusted-context'), {
      code: 'EXECUTION_REQUEST_INVALID'
    });
    await assert.rejects(() => service.invoke({ ...request, schemaVersion: '9.0' }, 'trusted-context'), {
      code: 'EXECUTION_SCHEMA_UNSUPPORTED'
    });
    assert.equal(calls.catalogResolutions, 0);
    assert.equal(calls.executionCalls, 0);
  } finally {
    await close();
  }
});

test('invocation requires a single exact catalog-bound capability and a registered adapter', async () => {
  const { service, calls, close } = createService();
  try {
    const request = createRequest();
    const multipleAgents = {
      ...request,
      plan: {
        ...request.plan,
        selectedAgents: [
          ...request.plan.selectedAgents,
          { agentId: 'other-agent', version: '1.0.0' }
        ]
      }
    };
    await assert.rejects(() => service.invoke(multipleAgents, 'trusted-context'), {
      code: 'INVOCATION_PLAN_INVALID'
    });
    assert.equal(calls.catalogResolutions, 0);

    await assert.rejects(() => service.invoke(request, 'trusted-context'), {
      code: 'INVOCATION_ADAPTER_UNAVAILABLE'
    });
    assert.equal(calls.catalogResolutions, 1);
    assert.equal(calls.executionCalls, 0);
  } finally {
    await close();
  }
});

test('invocation rejects adapters other than the deterministic test adapter', async () => {
  const adapter: AgentExecutionAdapter = {
    validateCapability: () => undefined,
    validateInput: () => undefined,
    execute: async () => null,
    validateResult: () => undefined,
    cancel: async () => true
  };
  const { service, calls, close } = createService(adapter);
  try {
    await assert.rejects(() => service.invoke(createRequest(), 'trusted-context'), {
      code: 'INVOCATION_ADAPTER_UNAVAILABLE'
    });
    assert.equal(calls.catalogResolutions, 1);
    assert.equal(calls.executionCalls, 0);
  } finally {
    await close();
  }
});

function createService(adapter?: AgentExecutionAdapter): {
  service: AgentInvocationService;
  calls: { catalogResolutions: number; executionCalls: number };
  close: () => Promise<void>;
} {
  const sequelize = new Sequelize({
    dialect: 'postgres',
    host: 'localhost',
    database: 'invocation-test',
    username: 'test',
    password: 'test',
    logging: false
  });
  const models = registerModels(sequelize);
  const calls = { catalogResolutions: 0, executionCalls: 0 };
  const definition = createDefinition();
  const resolution: AgentCatalogExecutionResolution = {
    agentId: definition.agentId,
    version: definition.version,
    capabilityId: 'task.text.generation',
    definition,
    capability: definition.capabilities[0]!,
    declaredPermissions: ['agent.execute'],
    adapterType: 'DETERMINISTIC_TEST'
  };
  const dependencies: AgentInvocationServiceDependencies = {
    models,
    catalog: {
      resolveForExecution: async () => {
        calls.catalogResolutions += 1;
        return resolution;
      },
      assertInvocationResolutionCurrent: async () => true
    },
    authorization: {
      resolveTrustedPrincipal: async () => randomUUID()
    },
    engine: {
      executeResolved: async () => {
        calls.executionCalls += 1;
        return emptyExecutionResult();
      },
      getIdempotentReplay: async () => null,
      getExecution: async () => emptyExecutionResult(),
      cancel: async () => ({ requested: false, confirmed: false, execution: emptyExecutionResult() })
    },
    adapters: { get: () => adapter }
  };
  return {
    service: new AgentInvocationService(dependencies),
    calls,
    close: () => sequelize.close()
  };
}

function createRequest(): AgentExecutionRequest {
  const plan: AgentPlan = {
    planId: 'plan-invocation-test',
    taskId: 'task-invocation-test',
    contractVersion: '1.0',
    objective: 'Run one validated capability.',
    selectedAgents: [{ agentId: 'invocation-agent', version: '1.0.0' }],
    steps: [{
      stepId: 'step-one',
      agentId: 'invocation-agent',
      capabilityId: 'task.text.generation',
      dependsOn: [],
      input: { prompt: 'hello' },
      requiredPermissions: ['agent.execute']
    }],
    requiredCapabilities: ['task.text.generation'],
    requiredPermissions: ['agent.execute'],
    expectedOutputs: ['A response.'],
    validationRequirements: ['Validate output schema.'],
    status: 'VALIDATING'
  };
  return {
    schemaVersion: '1.0',
    requestId: 'invocation-request',
    agentId: 'invocation-agent',
    agentVersion: '1.0.0',
    requestedCapability: 'task.text.generation',
    plan,
    idempotencyKey: 'invocation-test-key',
    deadline: new Date(Date.now() + 10_000).toISOString(),
    budget: {
      executionUnits: 1,
      maxSteps: 1,
      maxDurationMs: 10_000,
      maxRetriesPerStep: 0,
      maxInputBytes: 1024,
      maxOutputBytes: 1024
    }
  };
}

function createDefinition(): AgentDefinition {
  const now = new Date().toISOString();
  return {
    agentId: 'invocation-agent',
    name: 'Invocation test agent',
    description: 'An invocation service unit test fixture.',
    version: '1.0.0',
    category: 'SPECIALIST',
    status: 'ACTIVE',
    owner: { scope: 'USER', ownerId: randomUUID() },
    supportedTaskTypes: ['TEXT_GENERATION'],
    supportedIntents: ['OTHER_UNKNOWN'],
    capabilities: [{
      capabilityId: 'task.text.generation',
      operation: 'TEXT_GENERATION',
      inputSchema: {
        type: 'object',
        properties: { prompt: { type: 'string', maxLength: 100 } },
        required: ['prompt'],
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        properties: { answer: { type: 'string', maxLength: 100 } },
        required: ['answer'],
        additionalProperties: false
      },
      requiredPermissions: ['agent.execute'],
      limits: { maxInputBytes: 1024, maxOutputBytes: 1024, timeoutMs: 5_000 },
      contractVersion: '1.0'
    }],
    requestedPermissions: ['agent.execute'],
    dependencies: [],
    createdAt: now,
    updatedAt: now
  };
}

function emptyExecutionResult() {
  return {
    schemaVersion: '1.0' as const,
    executionRef: randomUUID(),
    state: 'FAILED' as const,
    steps: [],
    errorCode: null,
    replayed: false
  };
}
