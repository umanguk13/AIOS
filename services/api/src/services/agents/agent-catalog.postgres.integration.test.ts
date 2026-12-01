import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DataTypes, QueryTypes, Sequelize } from 'sequelize';
import type { AgentDefinition, AgentPlan } from './agent.contract.js';
import { getDatabaseConfig } from '../../database/sequelize.js';
import { registerModels } from '../../database/models/index.js';
import authorizationMigration from '../../database/migrations/20261115000001-trusted-authorization.js';
import executionMigration from '../../database/migrations/20261116000001-agent-execution.js';
import catalogMigration from '../../database/migrations/20261117000001-agent-catalog.js';
import multiAgentMigration from '../../database/migrations/20261118000001-multi-agent-execution.js';
import type { Logger } from '../../logging/logger.js';
import { TrustedAuthenticationContextRegistry } from '../authorization/authentication-context.registry.js';
import { AgentCatalogError } from './agent-catalog.contract.js';
import { createAgentInvocationTestComposition } from '../agent-invocation/agent-invocation.test-composition.js';
import { AgentExecutionEngine } from '../agent-execution/agent-execution.engine.js';
import type { AgentExecutionRequest } from '../agent-execution/agent-execution.contract.js';
import { SupervisorPlanningService } from '../supervisor-planning/supervisor-planning.service.js';
import type {
  SupervisorPlanningRequest,
  SupervisorPlanningResult
} from '../supervisor-planning/supervisor-planning.contract.js';
import { MultiAgentExecutionService } from '../multi-agent-execution/multi-agent-execution.service.js';
import type { MultiAgentExecutionRequest } from '../multi-agent-execution/multi-agent-execution.contract.js';

const enabled = process.env.RUN_DB_INTEGRATION === 'true';
const logger: Logger = { debug() {}, info() {}, warn() {}, error() {} };
const CAPABILITY_ID = 'task.text.generation';
const PERMISSION_ID = 'agent.execute';

test('agent catalog resolves trusted versions into controlled, owned, idempotent executions in PostgreSQL', {
  skip: !enabled
}, async () => {
  const config = getDatabaseConfig('test');
  const root = new Sequelize(config);
  const schema = `agent_catalog_${randomUUID().replaceAll('-', '')}`;
  let scoped: Sequelize | undefined;
  let schemaCreated = false;
  try {
    await root.authenticate();
    const identity = (await root.query<{
      database_name: string;
      role_name: string;
      is_superuser: boolean;
      server_version: string;
    }>(
      `SELECT current_database() AS database_name, current_user AS role_name, version() AS server_version,
        role_info.rolsuper AS is_superuser
       FROM pg_roles AS role_info WHERE role_info.rolname = current_user`,
      { type: QueryTypes.SELECT }
    ))[0];
    assert.ok(identity);
    assert.equal(identity.database_name, 'aios_test');
    assert.equal(identity.role_name, config.username);
    assert.ok(identity.server_version.length > 0);

    await root.getQueryInterface().createSchema(schema);
    schemaCreated = true;
    const dialectOptions = typeof config.dialectOptions === 'object' && config.dialectOptions !== null
      ? config.dialectOptions
      : {};
    scoped = new Sequelize({
      ...config,
      dialectOptions: { ...dialectOptions, options: `-c search_path=${schema}` }
    });
    await scoped.authenticate();
    const queryInterface = scoped.getQueryInterface();
    await queryInterface.createTable('users', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      email: { type: DataTypes.STRING(320), allowNull: false },
      display_name: { type: DataTypes.STRING(200), allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'active' },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await queryInterface.createTable('tasks', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      user_id: { type: DataTypes.UUID, allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'pending' }
    });
    await queryInterface.createTable('conversations', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      user_id: { type: DataTypes.UUID, allowNull: false },
      project_id: { type: DataTypes.UUID, allowNull: true },
      title: { type: DataTypes.STRING(300), allowNull: true },
      status: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'active' },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await authorizationMigration.up(queryInterface);
    await executionMigration.up(queryInterface);
    await catalogMigration.up(queryInterface);
    await assertCatalogSchema(scoped);

    await catalogMigration.down(queryInterface);
    const downObjects = await scoped.query<{ objectName: string; present: boolean }>(
      `SELECT object_name AS "objectName", to_regclass(object_name) IS NOT NULL AS present
       FROM unnest(ARRAY[
         'agent_catalog_definitions','agent_catalog_versions','agent_catalog_capabilities',
         'agent_catalog_capability_permissions','agent_catalog_events'
       ]) AS objects(object_name)`,
      { type: QueryTypes.SELECT }
    );
    assert.ok(downObjects.every((object) => !object.present));
    const trustedTables = await scoped.query<{ table_name: string | null }>(
      `SELECT to_regclass('authorization_policies') AS table_name`,
      { type: QueryTypes.SELECT }
    );
    assert.ok(trustedTables[0]?.table_name);

    await catalogMigration.up(queryInterface);
    await assertCatalogSchema(scoped);
    const models = registerModels(scoped);
    const owner = await models.User.create({
      email: `catalog-owner-${randomUUID()}@example.test`,
      displayName: 'Catalog owner'
    });
    const contexts = new TrustedAuthenticationContextRegistry();
    const authenticationContextRef = contexts.register({
      userId: owner.id,
      provider: 'integration',
      subject: 'catalog-owner'
    });
    assert.ok(authenticationContextRef);
    const composition = createAgentInvocationTestComposition({
      models,
      authenticationContexts: contexts,
      auditRetentionDays: 30,
      logger,
      scenarios: [
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'invoke' },
          outcome: 'SUCCESS', output: { answer: 'deterministic invocation result' } },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'parallel' },
          outcome: 'SUCCESS', output: { answer: 'parallel result' } },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'race' },
          outcome: 'SUCCESS', output: { answer: 'race result' } },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'cancel' },
          outcome: 'SUCCESS', output: { answer: 'cancel result' }, delayMs: 1_000 },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'failure' },
          outcome: 'FAILURE' },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'approval' },
          outcome: 'SUCCESS', output: { answer: 'approval result' } },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'multi-source' },
          outcome: 'SUCCESS', output: { answer: 'bounded handoff' } },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID,
          input: { prompt: 'multi-target', context: 'bounded handoff' },
          outcome: 'SUCCESS', output: { answer: 'combined result' } },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'multi-failure' },
          outcome: 'FAILURE' },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'multi-cancel' },
          outcome: 'SUCCESS', output: { answer: 'cancellation boundary' }, delayMs: 1_000 },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'multi-cancel-next' },
          outcome: 'SUCCESS', output: { answer: 'must not run' } },
        { agentId: 'catalog-agent', capabilityId: CAPABILITY_ID, input: { prompt: 'multi-race' },
          outcome: 'SUCCESS', output: { answer: 'single execution' }, delayMs: 100 }
      ]
    });
    const { catalog, authorization, invocation } = composition;
    await authorization.savePolicy({
      policyId: `catalog-activation-${randomUUID()}`,
      version: '1',
      status: 'ACTIVE',
      effect: 'ALLOW',
      principalTypes: ['USER'],
      resourceTypes: ['AGENT'],
      actions: ['ADMINISTER'],
      permissionIds: ['agent.activate'],
      scope: 'RESOURCE',
      resourceId: 'catalog-agent',
      conditions: [],
      priority: 10
    });
    await authorization.addGrant({
      principalId: owner.id,
      permissionId: 'agent.activate',
      resourceType: 'AGENT',
      action: 'ADMINISTER',
      scope: 'RESOURCE',
      resourceId: 'catalog-agent',
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString()
    }, owner.id);
    const executionPolicy = {
      policyId: `catalog-execution-${randomUUID()}`,
      version: '1',
      status: 'ACTIVE',
      effect: 'ALLOW',
      principalTypes: ['USER'],
      resourceTypes: ['AGENT'],
      actions: ['EXECUTE'],
      permissionIds: ['agent.execute'],
      scope: 'RESOURCE',
      resourceId: 'catalog-agent',
      conditions: [],
      priority: 10
    } as const;
    await authorization.savePolicy(executionPolicy);

    const definition = await catalog.createDefinition({
      agentId: 'catalog-agent',
      stableKey: 'catalog-agent-key',
      owner: { scope: 'USER', ownerId: owner.id }
    }, authenticationContextRef);
    assert.equal(definition.status, 'DRAFT');
    await assert.rejects(() => catalog.createDefinition({
      agentId: 'duplicate-agent',
      stableKey: 'duplicate-key',
      owner: { scope: 'USER', ownerId: randomUUID() }
    }, authenticationContextRef), { code: 'CATALOG_OWNERSHIP_DENIED' });

    const unknownPermissionDefinition = createAgentDefinition(owner.id, '1.0.1');
    await assert.rejects(() => catalog.createVersion({
      definition: {
        ...unknownPermissionDefinition,
        requestedPermissions: ['unregistered.permission'],
        capabilities: [{
          ...unknownPermissionDefinition.capabilities[0]!,
          requiredPermissions: ['unregistered.permission']
        }]
      },
      capabilities: [{
        capabilityId: CAPABILITY_ID,
        displayName: 'Text generation',
        description: 'Unknown permission must fail validation.',
        adapterType: 'DETERMINISTIC_TEST'
      }]
    }, authenticationContextRef), { code: 'CATALOG_DEFINITION_INVALID' });

    const first = await catalog.createVersion({
      definition: createAgentDefinition(owner.id, '1.0.0'),
      capabilities: [{
        capabilityId: CAPABILITY_ID,
        displayName: 'Text generation',
        description: 'Deterministic text generation declaration.',
        adapterType: 'DETERMINISTIC_TEST'
      }]
    }, authenticationContextRef);
    assert.equal(first.status, 'DRAFT');
    assert.deepEqual(first.capabilities[0]?.capability.requiredPermissions, [PERMISSION_ID]);
    assert.equal(await models.AuthorizationGrant.count({
      where: { principalId: owner.id, permissionId: 'agent.execute' }
    }), 0);
    const executionGrantId = await authorization.addGrant({
      principalId: owner.id,
      agentId: 'catalog-agent',
      permissionId: 'agent.execute',
      resourceType: 'AGENT',
      action: 'EXECUTE',
      scope: 'RESOURCE',
      resourceId: 'catalog-agent',
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString()
    }, owner.id);
    await assert.rejects(() => catalog.createVersion({
      definition: createAgentDefinition(owner.id, '1.0.0'),
      capabilities: [{
        capabilityId: CAPABILITY_ID,
        displayName: 'Text generation',
        description: 'Duplicate version.',
        adapterType: 'DETERMINISTIC_TEST'
      }]
    }, authenticationContextRef), { code: 'CATALOG_DUPLICATE' });

    await catalog.validateVersion('catalog-agent', '1.0.0', authenticationContextRef);
    await catalog.publishVersion('catalog-agent', '1.0.0', authenticationContextRef);
    const publishedVersionRow = await models.AgentCatalogVersion.findOne({
      where: { catalogAgentId: (await models.AgentCatalogDefinition.findOne({
        where: { agentId: 'catalog-agent' }
      }))?.catalogAgentId, version: '1.0.0' }
    });
    assert.ok(publishedVersionRow);
    await assert.rejects(() => publishedVersionRow.update({ name: 'mutated published version' }));
    const published = await catalog.getVersion('catalog-agent', '1.0.0', authenticationContextRef);
    assert.equal(published.status, 'PUBLISHED');

    await catalog.activateVersion('catalog-agent', '1.0.0', authenticationContextRef);
    const resolution = await catalog.resolveForExecution(
      'catalog-agent', '1.0.0', CAPABILITY_ID, authenticationContextRef
    );
    assert.equal(resolution.version, '1.0.0');
    assert.deepEqual(resolution.declaredPermissions, [PERMISSION_ID]);
    const planningService = new SupervisorPlanningService({ catalog, authorization });
    const planningRequest: SupervisorPlanningRequest = {
      schemaVersion: '1.0',
      requestId: 'catalog-planning-request',
      idempotencyReference: 'catalog-planning-idempotency',
      objective: { kind: 'BOUNDED_TEXT', text: 'Plan and implement a TypeScript module' },
      specialistTasks: [{
        taskId: 'implement-module',
        description: 'Implement TypeScript code for a module',
        capabilityId: CAPABILITY_ID,
        dependsOn: [],
        input: { prompt: 'Create a deterministic integration-test module.' },
        resourceReferences: [],
        expectedOutput: 'A generated TypeScript module'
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
    const executionCountBeforePlanning = await models.AgentExecution.count();
    const planned = await planningService.plan(planningRequest, authenticationContextRef);
    assert.equal(planned.status, 'READY_FOR_LATER_EXECUTION');
    assert.equal(planned.assignments[0]?.agentId, 'catalog-agent');
    assert.equal(await models.AgentExecution.count(), executionCountBeforePlanning);
    await multiAgentMigration.up(queryInterface);
    await assertMultiAgentSchema(scoped);
    await multiAgentMigration.down(queryInterface);
    const multiAgentTablesAfterDown = await scoped.query<{ tableName: string | null }>(
      `SELECT to_regclass(table_name) AS "tableName"
       FROM unnest(ARRAY['multi_agent_runs','multi_agent_run_steps','multi_agent_run_events'])
         AS objects(table_name)`,
      { type: QueryTypes.SELECT }
    );
    assert.ok(multiAgentTablesAfterDown.every((table) => table.tableName === null));
    assert.ok((await scoped.query<{ tableName: string | null }>(
      "SELECT to_regclass('agent_catalog_definitions') AS \"tableName\"",
      { type: QueryTypes.SELECT }
    ))[0]?.tableName);
    await multiAgentMigration.up(queryInterface);
    await assertMultiAgentSchema(scoped);
    const otherOwner = await models.User.create({
      email: `catalog-other-${randomUUID()}@example.test`,
      displayName: 'Other catalog owner'
    });
    const otherContext = contexts.register({
      userId: otherOwner.id,
      provider: 'integration',
      subject: 'catalog-other'
    });
    assert.ok(otherContext);
    const otherConversation = await models.Conversation.create({
      userId: otherOwner.id,
      projectId: null,
      title: 'Private invocation conversation'
    });
    await assert.rejects(() => catalog.resolveForExecution(
      'catalog-agent', '1.0.0', CAPABILITY_ID, otherContext
    ), { code: 'CATALOG_OWNERSHIP_DENIED' });

    const firstInvocationRequest = createInvocationRequest('invoke', 'catalog-invocation-first');
    const firstInvocation = await invocation.invoke(firstInvocationRequest, authenticationContextRef);
    assert.equal(firstInvocation.status, 'COMPLETED');
    assert.equal(firstInvocation.agentVersion, '1.0.0');
    assert.equal(firstInvocation.capabilityId, CAPABILITY_ID);
    assert.ok(firstInvocation.steps[0]?.outputReference);
    assert.ok(firstInvocation.steps[0]?.authorizationDecisionReference);
    assert.equal('output' in (firstInvocation.steps[0] ?? {}), false);
    const persistedInvocation = await models.AgentExecution.findOne({
      where: { executionRef: firstInvocation.executionRef }
    });
    assert.ok(persistedInvocation);
    assert.equal(persistedInvocation.agentVersion, '1.0.0');
    assert.equal(persistedInvocation.requestedCapability, CAPABILITY_ID);
    const idempotentReplay = await invocation.invoke(firstInvocationRequest, authenticationContextRef);
    assert.equal(idempotentReplay.executionRef, firstInvocation.executionRef);
    assert.equal(idempotentReplay.replayed, true);
    const changedInvocationRequest = createInvocationRequest('changed prompt', 'catalog-invocation-first');
    await assert.rejects(
      () => invocation.invoke(changedInvocationRequest, authenticationContextRef),
      { code: 'EXECUTION_IDEMPOTENCY_CONFLICT' }
    );

    const multiAgent = new MultiAgentExecutionService({ models, invocation, authorization, logger });
    const multiTaskRequest: SupervisorPlanningRequest = {
      ...planningRequest,
      requestId: 'catalog-multi-planning',
      idempotencyReference: 'catalog-multi-planning-key',
      specialistTasks: [
        {
          ...planningRequest.specialistTasks[0]!,
          taskId: 'prepare',
          input: { prompt: 'multi-source' },
          dependsOn: []
        },
        {
          ...planningRequest.specialistTasks[0]!,
          taskId: 'finish',
          input: { prompt: 'multi-target' },
          dependsOn: ['prepare']
        }
      ],
      outputHandoffs: [{
        fromTaskId: 'prepare',
        outputKey: 'answer',
        toTaskId: 'finish',
        inputKey: 'context'
      }]
    };
    const multiPlan = await planningService.plan(multiTaskRequest, authenticationContextRef);
    assert.equal(multiPlan.status, 'READY_FOR_LATER_EXECUTION');
    const multiRequest = createMultiAgentRequest(multiPlan, randomUUID(), 'multi-run-idempotency');
    const multiResult = await multiAgent.execute(multiRequest, authenticationContextRef);
    assert.equal(multiResult.status, 'COMPLETED');
    assert.deepEqual(multiResult.steps.map((step) => step.status), ['COMPLETED', 'COMPLETED']);
    assert.ok(multiResult.steps.every((step) => step.outputReference));
    assert.equal(JSON.stringify(multiResult).includes('bounded handoff'), false);
    const persistedMultiRun = await models.MultiAgentRun.findByPk(multiResult.runId);
    assert.ok(persistedMultiRun);
    assert.equal(persistedMultiRun.inputBytesConsumed, Buffer.byteLength(JSON.stringify({ prompt: 'multi-source' }))
      + Buffer.byteLength(JSON.stringify({ prompt: 'multi-target', context: 'bounded handoff' })));
    assert.equal(persistedMultiRun.outputBytesConsumed, Buffer.byteLength(JSON.stringify({ answer: 'bounded handoff' }))
      + Buffer.byteLength(JSON.stringify({ answer: 'combined result' })));
    const persistedMultiSteps = await models.MultiAgentRunStep.findAll({
      where: { runId: multiResult.runId },
      order: [['stepIndex', 'ASC']]
    });
    assert.equal('input' in (persistedMultiSteps[0]?.toJSON() ?? {}), false);
    const multiEvents = await models.MultiAgentRunEvent.findAll({ where: { runId: multiResult.runId } });
    assert.ok(multiEvents.length >= 6);
    await assert.rejects(() => multiEvents[0]?.update({ reasonCode: 'MUTATED' }));
    await assert.rejects(() => multiEvents[0]?.destroy());
    const multiReplay = await multiAgent.execute(multiRequest, authenticationContextRef);
    assert.equal(multiReplay.runId, multiResult.runId);
    assert.equal(multiReplay.replayed, true);
    await assert.rejects(() => multiAgent.execute({
      ...multiRequest,
      runId: randomUUID()
    }, authenticationContextRef), { code: 'MULTI_AGENT_IDEMPOTENCY_CONFLICT' });
    assert.equal(await models.MultiAgentRun.count(), 1);
    assert.equal(await models.AgentExecution.count(), executionCountBeforePlanning + 3);

    const otherOwnerMultiRequest = createMultiAgentRequest(multiPlan, randomUUID(), 'multi-other-owner-key');
    await assert.rejects(
      () => multiAgent.execute(otherOwnerMultiRequest, otherContext),
      { code: 'MULTI_AGENT_OWNERSHIP_DENIED' }
    );
    const crossOwnerResourceRequest = {
      ...createMultiAgentRequest(planned, randomUUID(), 'multi-cross-owner-resource'),
      conversationReference: otherConversation.id
    };
    await assert.rejects(
      () => multiAgent.execute(crossOwnerResourceRequest, authenticationContextRef),
      { code: 'MULTI_AGENT_OWNERSHIP_DENIED' }
    );

    const failurePlanRequest: SupervisorPlanningRequest = {
      ...planningRequest,
      requestId: 'catalog-multi-failure-planning',
      idempotencyReference: 'catalog-multi-failure-plan-key',
      specialistTasks: [
        { ...planningRequest.specialistTasks[0]!, taskId: 'fail-first', input: { prompt: 'multi-failure' } },
        {
          ...planningRequest.specialistTasks[0]!,
          taskId: 'skip-next',
          input: { prompt: 'multi-target' },
          dependsOn: ['fail-first']
        }
      ]
    };
    const failurePlan = await planningService.plan(failurePlanRequest, authenticationContextRef);
    const failedRun = await multiAgent.execute(
      createMultiAgentRequest(failurePlan, randomUUID(), 'multi-failure-run-key'),
      authenticationContextRef
    );
    assert.equal(failedRun.status, 'FAILED');
    assert.deepEqual(failedRun.steps.map((step) => step.status), ['FAILED', 'SKIPPED']);

    const cancellationPlanRequest: SupervisorPlanningRequest = {
      ...planningRequest,
      requestId: 'catalog-multi-cancel-planning',
      idempotencyReference: 'catalog-multi-cancel-plan-key',
      specialistTasks: [
        { ...planningRequest.specialistTasks[0]!, taskId: 'cancel-first', input: { prompt: 'multi-cancel' } },
        {
          ...planningRequest.specialistTasks[0]!,
          taskId: 'cancel-next',
          input: { prompt: 'multi-cancel-next' },
          dependsOn: ['cancel-first']
        }
      ]
    };
    const cancellationPlan = await planningService.plan(cancellationPlanRequest, authenticationContextRef);
    const cancellationMultiRequest = createMultiAgentRequest(
      cancellationPlan, randomUUID(), 'multi-cancel-run-key'
    );
    const multiCancellationRun = multiAgent.execute(cancellationMultiRequest, authenticationContextRef);
    let activeMultiRun = await models.MultiAgentRun.findByPk(cancellationMultiRequest.runId);
    let activeMultiStep = await models.MultiAgentRunStep.findOne({
      where: { runId: cancellationMultiRequest.runId, status: 'RUNNING' }
    });
    for (let attempt = 0; attempt < 100 && !activeMultiStep; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      activeMultiRun = await models.MultiAgentRun.findByPk(cancellationMultiRequest.runId);
      activeMultiStep = await models.MultiAgentRunStep.findOne({
        where: { runId: cancellationMultiRequest.runId, status: 'RUNNING' }
      });
    }
    assert.equal(activeMultiRun?.status, 'RUNNING');
    assert.ok(activeMultiStep);
    const multiCancellation = await multiAgent.cancel(cancellationMultiRequest.runId, authenticationContextRef);
    assert.equal(multiCancellation.requested, true);
    assert.equal(multiCancellation.confirmed, false);
    const cancelledMultiRun = await multiCancellationRun;
    assert.equal(cancelledMultiRun.status, 'CANCELLED');
    assert.deepEqual(cancelledMultiRun.steps.map((step) => step.status), ['COMPLETED', 'CANCELLED']);

    const concurrentPlanRequest: SupervisorPlanningRequest = {
      ...planningRequest,
      requestId: 'catalog-multi-race-planning',
      idempotencyReference: 'catalog-multi-race-plan-key',
      specialistTasks: [{ ...planningRequest.specialistTasks[0]!, input: { prompt: 'multi-race' } }]
    };
    const concurrentPlan = await planningService.plan(concurrentPlanRequest, authenticationContextRef);
    const concurrentMultiRequest = createMultiAgentRequest(
      concurrentPlan, randomUUID(), 'multi-concurrent-run-key'
    );
    const executionsBeforeConcurrentMultiRun = await models.AgentExecution.count();
    const concurrentMultiRuns = await Promise.all([
      multiAgent.execute(concurrentMultiRequest, authenticationContextRef),
      multiAgent.execute(concurrentMultiRequest, authenticationContextRef)
    ]);
    assert.equal(concurrentMultiRuns[0]?.runId, concurrentMultiRuns[1]?.runId);
    assert.equal(concurrentMultiRuns.filter((run) => run.replayed).length, 1);
    assert.equal(await models.MultiAgentRunStep.count({
      where: { runId: concurrentMultiRequest.runId }
    }), 1);
    assert.equal(await models.AgentExecution.count(), executionsBeforeConcurrentMultiRun + 1);
    const cancellationRequest = createInvocationRequest('cancel', 'catalog-invocation-cancel');
    const cancellationRun = invocation.invoke(cancellationRequest, authenticationContextRef);
    let cancellationExecution = await models.AgentExecution.findOne({
      where: { idempotencyKey: cancellationRequest.idempotencyKey }
    });
    for (let attempt = 0; attempt < 100
      && cancellationExecution?.status !== 'RUNNING'; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      cancellationExecution = await models.AgentExecution.findOne({
        where: { idempotencyKey: cancellationRequest.idempotencyKey }
      });
    }
    assert.ok(cancellationExecution);
    assert.equal(cancellationExecution?.status, 'RUNNING');
    const cancellation = await invocation.cancel(cancellationExecution.executionRef, authenticationContextRef);
    const cancellationRunResult = await cancellationRun;
    assert.equal(cancellation.confirmed, true);
    assert.equal(cancellation.invocation.status, 'CANCELLED');
    assert.equal(cancellationRunResult.status, 'CANCELLED');

    const crossOwnerConversationRequest = {
      ...createInvocationRequest('invoke', 'catalog-invocation-cross-conversation'),
      conversationReference: otherConversation.id
    };
    await assert.rejects(
      () => invocation.invoke(crossOwnerConversationRequest, authenticationContextRef),
      { code: 'EXECUTION_OWNERSHIP_DENIED' }
    );
    const privateTaskId = randomUUID();
    await scoped.query(
      'INSERT INTO tasks (id, user_id, status) VALUES (:id, :userId, :status)',
      { replacements: { id: privateTaskId, userId: otherOwner.id, status: 'pending' } }
    );
    const crossOwnerTaskRequest = createInvocationRequest('invoke', 'catalog-invocation-cross-task');
    crossOwnerTaskRequest.taskReference = privateTaskId;
    crossOwnerTaskRequest.plan = { ...crossOwnerTaskRequest.plan, taskId: privateTaskId };
    await assert.rejects(
      () => invocation.invoke(crossOwnerTaskRequest, authenticationContextRef),
      { code: 'EXECUTION_OWNERSHIP_DENIED' }
    );

    const concurrentRequest = createInvocationRequest('parallel', 'catalog-invocation-parallel');
    const concurrentRequests = await Promise.all([
      invocation.invoke(concurrentRequest, authenticationContextRef),
      invocation.invoke(concurrentRequest, authenticationContextRef)
    ]);
    assert.equal(concurrentRequests[0]?.executionRef, concurrentRequests[1]?.executionRef);

    const failedInvocation = await invocation.invoke(
      createInvocationRequest('failure', 'catalog-invocation-failure'),
      authenticationContextRef
    );
    assert.equal(failedInvocation.status, 'FAILED');
    assert.ok(failedInvocation.errorCode);

    const approvalMultiPlanRequest: SupervisorPlanningRequest = {
      ...planningRequest,
      requestId: 'catalog-multi-approval-planning',
      idempotencyReference: 'catalog-multi-approval-plan-key',
      specialistTasks: [
        {
          ...planningRequest.specialistTasks[0]!,
          taskId: 'approval-first',
          input: { prompt: 'approval' },
          dependsOn: []
        },
        {
          ...planningRequest.specialistTasks[0]!,
          taskId: 'approval-next',
          input: { prompt: 'multi-target' },
          dependsOn: ['approval-first']
        }
      ],
      outputHandoffs: [{
        fromTaskId: 'approval-first',
        outputKey: 'answer',
        toTaskId: 'approval-next',
        inputKey: 'context'
      }]
    };
    const approvalMultiPlan = await planningService.plan(
      approvalMultiPlanRequest,
      authenticationContextRef
    );
    assert.equal(approvalMultiPlan.status, 'READY_FOR_LATER_EXECUTION');
    await authorization.savePolicy({ ...executionPolicy, approvalRequired: true });
    const approvalMultiRequest = createMultiAgentRequest(
      approvalMultiPlan,
      randomUUID(),
      'multi-approval-run-key'
    );
    const executionsBeforeApprovalMultiRun = await models.AgentExecution.count();
    const approvalMultiRun = await multiAgent.execute(approvalMultiRequest, authenticationContextRef);
    assert.equal(approvalMultiRun.status, 'WAITING_FOR_APPROVAL');
    assert.deepEqual(approvalMultiRun.steps.map((step) => step.status), [
      'WAITING_FOR_APPROVAL', 'PENDING'
    ]);
    assert.equal(await models.AgentExecution.count(), executionsBeforeApprovalMultiRun + 1);
    assert.equal(await multiAgent.reconcileInterruptedRuns(), 1);
    const interruptedMultiRun = await multiAgent.getRun(approvalMultiRequest.runId, authenticationContextRef);
    assert.equal(interruptedMultiRun.status, 'INTERRUPTED');
    assert.deepEqual(interruptedMultiRun.steps.map((step) => step.status), ['FAILED', 'SKIPPED']);
    const restartedExecution = new AgentExecutionEngine({
      models,
      agents: { get: () => undefined },
      authorization,
      authenticationContexts: contexts,
      logger
    });
    const recoveryCount = await restartedExecution.reconcileInterruptedExecutions();
    assert.ok(recoveryCount >= 1);
    const approvalChildInvocationRef = approvalMultiRun.steps[0]?.invocationReference;
    assert.ok(approvalChildInvocationRef);
    const interruptedChild = await models.AgentExecution.findOne({
      where: { executionRef: approvalChildInvocationRef }
    });
    assert.equal(interruptedChild?.status, 'FAILED');
    const interruptedReplay = await multiAgent.execute(approvalMultiRequest, authenticationContextRef);
    assert.equal(interruptedReplay.status, 'INTERRUPTED');
    assert.equal(interruptedReplay.replayed, true);

    const approvalInvocation = await invocation.invoke(
      createInvocationRequest('approval', 'catalog-invocation-approval'),
      authenticationContextRef
    );
    assert.equal(approvalInvocation.status, 'APPROVAL_REQUIRED');
    const approvalExecution = await models.AgentExecution.findOne({
      where: { executionRef: approvalInvocation.executionRef }
    });
    assert.ok(approvalExecution);
    const approvalLink = await models.AgentExecutionApproval.findOne({
      where: { executionId: approvalExecution.executionId }
    });
    assert.ok(approvalLink);
    const selfApproval = await composition.execution.approveAndResume(
      approvalInvocation.executionRef,
      approvalLink.approvalId,
      authenticationContextRef
    );
    assert.equal(selfApproval.accepted, false);

    await authorization.revokeGrant(executionGrantId, owner.id, 'Invocation revocation test.');
    const revokedGrantInvocation = await invocation.invoke(
      createInvocationRequest('invoke', 'catalog-invocation-revoked-grant'),
      authenticationContextRef
    );
    assert.equal(revokedGrantInvocation.status, 'FAILED');
    assert.equal(revokedGrantInvocation.errorCode, 'EXECUTION_AUTHORIZATION_DENIED');

    assert.equal((await catalog.listEligible({}, authenticationContextRef)).length, 1);
    await assert.rejects(
      () => catalog.resolveForExecution(
        'catalog-agent', '9.9.9', CAPABILITY_ID, authenticationContextRef
      ),
      { code: 'CATALOG_NOT_FOUND' }
    );
    await assert.rejects(
      () => catalog.resolveForExecution(
        'catalog-agent', '1.0.0', 'task.text.analysis', authenticationContextRef
      ),
      { code: 'CATALOG_CAPABILITY_NOT_FOUND' }
    );
    await assert.rejects(
      () => invocation.invoke(createInvocationRequest('invoke', 'catalog-invocation-no-context'), ''),
      { code: 'EXECUTION_AUTHORIZATION_INDETERMINATE' }
    );
    await assert.rejects(() => catalog.activateVersion(
      'catalog-agent',
      '1.0.0',
      authenticationContextRef
    ), AgentCatalogError);

    const concurrentDisables = await Promise.allSettled([
      catalog.disableVersion('catalog-agent', '1.0.0', authenticationContextRef),
      catalog.disableVersion('catalog-agent', '1.0.0', authenticationContextRef)
    ]);
    assert.equal(concurrentDisables.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(concurrentDisables.filter((result) => result.status === 'rejected').length, 1);
    await assert.rejects(
      () => invocation.invoke(createInvocationRequest('invoke', 'catalog-invocation-disabled'), authenticationContextRef),
      { code: 'CATALOG_VERSION_NOT_ELIGIBLE' }
    );
    await assert.rejects(
      () => catalog.resolveForExecution(
        'catalog-agent', '1.0.0', CAPABILITY_ID, authenticationContextRef
      ),
      { code: 'CATALOG_VERSION_NOT_ELIGIBLE' }
    );
    await catalog.activateVersion('catalog-agent', '1.0.0', authenticationContextRef);
    const racingRequest = createInvocationRequest('race', 'catalog-invocation-disable-race');
    const [racingInvocation, concurrentDisable] = await Promise.allSettled([
      invocation.invoke(racingRequest, authenticationContextRef),
      catalog.disableVersion('catalog-agent', '1.0.0', authenticationContextRef)
    ]);
    assert.equal(concurrentDisable.status, 'fulfilled');
    if (racingInvocation.status === 'fulfilled') {
      assert.equal(racingInvocation.value.agentVersion, '1.0.0');
      const raceHistory = await models.AgentExecution.findOne({
        where: { executionRef: racingInvocation.value.executionRef }
      });
      assert.equal(raceHistory?.agentVersion, '1.0.0');
    } else {
      assert.ok(['CATALOG_VERSION_NOT_ELIGIBLE', 'EXECUTION_AGENT_DISABLED']
        .includes(racingInvocation.reason?.code));
      assert.equal(await models.AgentExecution.count({
        where: { idempotencyKey: racingRequest.idempotencyKey }
      }), 0);
    }
    await catalog.activateVersion('catalog-agent', '1.0.0', authenticationContextRef);
    await catalog.deprecateVersion('catalog-agent', '1.0.0', authenticationContextRef);
    await assert.rejects(
      () => invocation.invoke(createInvocationRequest('invoke', 'catalog-invocation-deprecated'), authenticationContextRef),
      { code: 'CATALOG_VERSION_NOT_ELIGIBLE' }
    );
    await assert.rejects(
      () => catalog.resolveForExecution(
        'catalog-agent', '1.0.0', CAPABILITY_ID, authenticationContextRef
      ),
      { code: 'CATALOG_VERSION_NOT_ELIGIBLE' }
    );
    await catalog.archiveVersion('catalog-agent', '1.0.0', authenticationContextRef);
    await assert.rejects(
      () => catalog.activateVersion('catalog-agent', '1.0.0', authenticationContextRef),
      { code: 'CATALOG_INVALID_TRANSITION' }
    );
    assert.ok(await catalog.getVersion('catalog-agent', '1.0.0', authenticationContextRef));

    const events = await models.AgentCatalogEvent.findAll({ where: { agentId: 'catalog-agent' } });
    assert.ok(events.length >= 8);
    await assert.rejects(() => events[0]?.update({ reasonCode: 'MUTATED' }));
    await assert.rejects(() => events[0]?.destroy());
    assert.equal(await models.AuthorizationGrant.count({
      where: { principalId: owner.id, permissionId: 'agent.execute' }
    }), 1);
    const historicalExecution = await models.AgentExecution.findOne({
      where: { executionRef: firstInvocation.executionRef }
    });
    assert.equal(historicalExecution?.agentVersion, '1.0.0');
  } finally {
    if (scoped) await scoped.close();
    if (schemaCreated) await root.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await root.close();
  }
});

async function assertCatalogSchema(sequelize: Sequelize): Promise<void> {
  const tables = await sequelize.query<{ tableName: string }>(
    `SELECT table_name AS "tableName" FROM information_schema.tables
     WHERE table_schema = current_schema() AND table_name LIKE 'agent_catalog_%'`,
    { type: QueryTypes.SELECT }
  );
  assert.deepEqual(tables.map((table) => table.tableName).sort(), [
    'agent_catalog_capabilities',
    'agent_catalog_capability_permissions',
    'agent_catalog_definitions',
    'agent_catalog_events',
    'agent_catalog_versions'
  ]);
  const indexes = await sequelize.query<{ indexname: string }>(
    `SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()`,
    { type: QueryTypes.SELECT }
  );
  assert.ok(indexes.some((index) => index.indexname === 'agent_catalog_versions_agent_version_unique'));
  assert.ok(indexes.some((index) => index.indexname === 'agent_catalog_versions_one_active_idx'));
  const triggers = await sequelize.query<{ triggerName: string }>(
    `SELECT trigger_name AS "triggerName" FROM information_schema.triggers WHERE trigger_schema = current_schema()`,
    { type: QueryTypes.SELECT }
  );
  assert.ok(triggers.some((trigger) => trigger.triggerName === 'agent_catalog_version_immutable'));
  assert.ok(triggers.some((trigger) => trigger.triggerName === 'agent_catalog_events_immutable'));
}

async function assertMultiAgentSchema(sequelize: Sequelize): Promise<void> {
  const tables = await sequelize.query<{ tableName: string }>(
    `SELECT table_name AS "tableName" FROM information_schema.tables
     WHERE table_schema = current_schema() AND table_name LIKE 'multi_agent_%'`,
    { type: QueryTypes.SELECT }
  );
  assert.deepEqual(tables.map((table) => table.tableName).sort(), [
    'multi_agent_run_events',
    'multi_agent_run_steps',
    'multi_agent_runs'
  ]);
  const indexes = await sequelize.query<{ indexname: string }>(
    `SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()`,
    { type: QueryTypes.SELECT }
  );
  assert.ok(indexes.some((index) => index.indexname === 'multi_agent_runs_owner_idempotency_unique'));
  assert.ok(indexes.some((index) => index.indexname === 'multi_agent_run_steps_run_index_unique'));
  const triggers = await sequelize.query<{ triggerName: string }>(
    `SELECT trigger_name AS "triggerName" FROM information_schema.triggers
     WHERE trigger_schema = current_schema()`,
    { type: QueryTypes.SELECT }
  );
  assert.ok(triggers.some((trigger) => trigger.triggerName === 'multi_agent_run_events_immutable'));
}

function createMultiAgentRequest(
  plan: SupervisorPlanningResult,
  runId: string,
  idempotencyKey: string
): MultiAgentExecutionRequest {
  return {
    schemaVersion: '1.0',
    runId,
    requestId: `multi-request-${randomUUID()}`,
    idempotencyKey,
    planVersion: '1.0',
    plan,
    deadline: new Date(Date.now() + 60_000).toISOString(),
    budget: {
      maxSteps: plan.plan?.steps.length ?? 1,
      maxDurationMs: 30_000,
      maxInputBytes: 4_096,
      maxOutputBytes: 4_096
    }
  };
}

function createAgentDefinition(ownerId: string, version: string): AgentDefinition {
  const now = new Date().toISOString();
  return {
    agentId: 'catalog-agent',
    name: 'Catalog integration agent',
    description: 'An agent definition used only by the catalog integration test.',
    version,
    category: 'SPECIALIST',
    status: 'DRAFT',
    owner: { scope: 'USER', ownerId },
    supportedTaskTypes: ['TEXT_GENERATION'],
    supportedIntents: ['CODING', 'OTHER_UNKNOWN'],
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
        properties: { answer: { type: 'string', maxLength: 100 } },
        required: ['answer'],
        additionalProperties: false
      },
      requiredPermissions: [PERMISSION_ID],
      limits: { maxInputBytes: 1024, maxOutputBytes: 1024, timeoutMs: 5000 },
      contractVersion: '1.0'
    }],
    requestedPermissions: [PERMISSION_ID],
    dependencies: [],
    createdAt: now,
    updatedAt: now
  };
}

function createInvocationRequest(prompt: string, idempotencyKey: string): AgentExecutionRequest {
  const plan: AgentPlan = {
    planId: `plan-${idempotencyKey}`,
    taskId: `task-${idempotencyKey}`,
    contractVersion: '1.0',
    objective: 'Run one catalog-bound deterministic capability.',
    selectedAgents: [{ agentId: 'catalog-agent', version: '1.0.0' }],
    steps: [{
      stepId: 'generate',
      agentId: 'catalog-agent',
      capabilityId: CAPABILITY_ID,
      dependsOn: [],
      input: { prompt },
      requiredPermissions: [PERMISSION_ID]
    }],
    requiredCapabilities: [CAPABILITY_ID],
    requiredPermissions: [PERMISSION_ID],
    expectedOutputs: ['A deterministic answer.'],
    validationRequirements: ['Output conforms to the catalog capability schema.'],
    status: 'VALIDATING'
  };
  return {
    schemaVersion: '1.0',
    requestId: `request-${idempotencyKey}`,
    agentId: 'catalog-agent',
    agentVersion: '1.0.0',
    requestedCapability: CAPABILITY_ID,
    plan,
    idempotencyKey,
    deadline: new Date(Date.now() + 5_000).toISOString(),
    budget: {
      executionUnits: 1,
      maxSteps: 1,
      maxDurationMs: 5_000,
      maxRetriesPerStep: 0,
      maxInputBytes: 1024,
      maxOutputBytes: 1024
    }
  };
}
