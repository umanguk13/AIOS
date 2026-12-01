import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DataTypes, QueryTypes, Sequelize } from 'sequelize';
import type { AgentDefinition, AgentPlan } from '../agents/agent.contract.js';
import { getDatabaseConfig } from '../../database/sequelize.js';
import { registerModels } from '../../database/models/index.js';
import authorizationMigration from '../../database/migrations/20261115000001-trusted-authorization.js';
import executionMigration from '../../database/migrations/20261116000001-agent-execution.js';
import type { Logger } from '../../logging/logger.js';
import { TrustedAuthenticationContextRegistry } from '../authorization/authentication-context.registry.js';
import { createTrustedAuthorizationComposition } from '../authorization/trusted-authorization.composition.js';
import { AgentExecutionEngine } from './agent-execution.engine.js';
import type { AgentExecutionRequest } from './agent-execution.contract.js';
import { DeterministicAgentExecutionAdapter } from './agent-execution.adapter.js';

const enabled = process.env.RUN_DB_INTEGRATION === 'true';
const logger: Logger = { debug() {}, info() {}, warn() {}, error() {} };
const AGENT_ID = 'integration-agent';
const CAPABILITY_ID = 'task.text.generation';

test('agent execution persists lifecycle, ownership, idempotency, approvals and recovery in PostgreSQL', {
  skip: !enabled
}, async () => {
  const config = getDatabaseConfig('test');
  const root = new Sequelize(config);
  const schema = `agent_execution_${randomUUID().replaceAll('-', '')}`;
  let scoped: Sequelize | undefined;
  let schemaCreated = false;
  try {
    await root.authenticate();
    const identity = (await root.query<{
      database_name: string;
      role_name: string;
      is_superuser: boolean;
      can_create_database: boolean;
      can_create_role: boolean;
      server_version: string;
    }>(
      `SELECT current_database() AS database_name, current_user AS role_name, version() AS server_version,
        role_info.rolsuper AS is_superuser, role_info.rolcreatedb AS can_create_database,
        role_info.rolcreaterole AS can_create_role
       FROM pg_roles AS role_info WHERE role_info.rolname = current_user`,
      { type: QueryTypes.SELECT }
    ))[0];
    assert.ok(identity);
    assert.equal(identity.database_name, 'aios_test');
    assert.equal(identity.role_name, config.username);
    const administratorRole = config.username === 'postgres';
    assert.equal(identity.is_superuser, administratorRole);
    assert.equal(identity.can_create_database, administratorRole);
    assert.equal(identity.can_create_role, administratorRole);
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
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true }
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
    await executionMigration.down(queryInterface);
    const rolledBack = await scoped.query<{ table_name: string | null }>(
      "SELECT to_regclass('agent_executions') AS table_name",
      { type: QueryTypes.SELECT }
    );
    assert.equal(rolledBack[0]?.table_name, null);
    await executionMigration.up(queryInterface);
    const executionIndexes = await scoped.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes
       WHERE schemaname = current_schema()
         AND tablename IN ('agent_executions', 'agent_execution_steps', 'agent_execution_events',
           'agent_execution_approvals')`,
      { type: QueryTypes.SELECT }
    );
    assert.ok(executionIndexes.some((index) => index.indexname === 'agent_executions_owner_idempotency_unique'));
    assert.ok(executionIndexes.some((index) => index.indexname === 'agent_execution_steps_execution_step_unique'));
    assert.ok(executionIndexes.some((index) => index.indexname === 'agent_execution_events_execution_time_idx'));
    assert.ok(executionIndexes.some((index) => index.indexname === 'agent_execution_approvals_execution_step_idx'));

    const models = registerModels(scoped);
    const owner = await models.User.create({
      email: `agent-owner-${randomUUID()}@example.test`,
      displayName: 'Agent execution owner'
    });
    const otherOwner = await models.User.create({
      email: `agent-other-${randomUUID()}@example.test`,
      displayName: 'Other execution owner'
    });
    const approver = await models.User.create({
      email: `agent-approver-${randomUUID()}@example.test`,
      displayName: 'Agent execution approver'
    });
    const otherConversation = await models.Conversation.create({
      userId: otherOwner.id,
      projectId: null,
      title: 'Private conversation'
    });
    const contexts = new TrustedAuthenticationContextRegistry();
    const ownerContext = contexts.register({ userId: owner.id, provider: 'integration', subject: 'owner' });
    const otherContext = contexts.register({ userId: otherOwner.id, provider: 'integration', subject: 'other' });
    const approverContext = contexts.register({ userId: approver.id, provider: 'integration', subject: 'approver' });
    assert.ok(ownerContext);
    assert.ok(otherContext);
    assert.ok(approverContext);

    const agent = createAgentDefinition();
    const authorization = createTrustedAuthorizationComposition(
      models,
      contexts,
      30,
      logger,
      { resolve: (agentId) => agentId === AGENT_ID ? { ownerPrincipalId: null } : null }
    );
    const agentPolicy = {
      policyId: `agent-execution-${randomUUID()}`,
      version: '1',
      status: 'ACTIVE' as const,
      effect: 'ALLOW' as const,
      principalTypes: ['USER'] as const,
      resourceTypes: ['AGENT'] as const,
      actions: ['EXECUTE'] as const,
      permissionIds: ['agent.execute'] as const,
      scope: 'RESOURCE' as const,
      resourceId: AGENT_ID,
      conditions: [],
      priority: 10,
      approvalRequired: false
    };
    await authorization.savePolicy(agentPolicy);
    await authorization.addGrant({
      principalId: owner.id,
      agentId: AGENT_ID,
      permissionId: 'agent.execute',
      resourceType: 'AGENT',
      action: 'EXECUTE',
      scope: 'RESOURCE',
      resourceId: AGENT_ID,
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString()
    }, owner.id);

    const adapter = new DeterministicAgentExecutionAdapter([
      scenario('first', 'SUCCESS', { answer: 'deterministic result' }),
      scenario('changed', 'SUCCESS', { answer: 'changed result' }),
      scenario('approval', 'SUCCESS', { answer: 'approved result' }),
      scenario('cancel', 'SUCCESS', { answer: 'cancelled result' }),
      scenario('recover', 'SUCCESS', { answer: 'recovery result' }),
      scenario('large-first', 'SUCCESS', { answer: 'x'.repeat(600) }),
      scenario('large-second', 'SUCCESS', { answer: 'y'.repeat(500) })
    ]);
    const agents = { get: (agentId: string) => agentId === AGENT_ID ? agent : undefined };
    const engine = new AgentExecutionEngine({
      models,
      agents,
      authorization,
      authenticationContexts: contexts,
      adapter,
      logger
    });

    const firstRequest = createRequest('first', 'idempotency-first');
    const first = await engine.execute(firstRequest, ownerContext);
    assert.equal(first.state, 'COMPLETED');
    assert.deepEqual(first.steps[0]?.output, { answer: 'deterministic result' });
    const firstExecution = await models.AgentExecution.findOne({ where: { executionRef: first.executionRef } });
    assert.ok(firstExecution);
    const firstEvents = await models.AgentExecutionEvent.findAll({
      where: { executionId: firstExecution.executionId },
      order: [['occurredAt', 'ASC']]
    });
    assert.ok(firstEvents.length > 0);
    assert.ok(firstEvents.every((event) => !('input' in event.toJSON()) && !('output' in event.toJSON())));
    await assert.rejects(() => firstEvents[0].update({ reasonCode: 'MUTATED' }));
    await assert.rejects(() => firstEvents[0].destroy());
    const firstStep = await models.AgentExecutionStep.findOne({
      where: { executionId: firstExecution.executionId, stepId: 'generate' }
    });
    assert.ok(firstStep);
    assert.equal(firstStep.outputBytes, Buffer.byteLength(JSON.stringify({ answer: 'deterministic result' }), 'utf8'));
    const replay = await engine.execute(firstRequest, ownerContext);
    assert.equal(replay.replayed, true);
    assert.equal(replay.state, 'COMPLETED');
    const changedRequest: AgentExecutionRequest = {
      ...firstRequest,
      plan: {
        ...firstRequest.plan,
        steps: firstRequest.plan.steps.map((step) => ({ ...step, input: { prompt: 'changed' } }))
      }
    };
    await assert.rejects(engine.execute(changedRequest, ownerContext), {
      code: 'EXECUTION_IDEMPOTENCY_CONFLICT'
    });
    await assert.rejects(engine.execute({
      ...createRequest('first', 'idempotency-private'),
      conversationReference: otherConversation.id
    }, ownerContext), {
      code: 'EXECUTION_OWNERSHIP_DENIED'
    });
    const overBudget = await engine.execute(createMultiStepRequest(), ownerContext);
    assert.equal(overBudget.state, 'FAILED');
    assert.equal(overBudget.errorCode, 'EXECUTION_LIMIT_EXCEEDED');
    await assert.rejects(engine.getExecution(first.executionRef, otherContext), {
      code: 'EXECUTION_NOT_FOUND'
    });

    await authorization.savePolicy({ ...agentPolicy, approvalRequired: true });
    const approvalExecution = await engine.execute(createRequest('approval', 'idempotency-approval'), ownerContext);
    assert.equal(approvalExecution.state, 'APPROVAL_REQUIRED');
    const approvalLink = await models.AgentExecutionApproval.findOne({
      where: { executionId: (await models.AgentExecution.findOne({
        where: { executionRef: approvalExecution.executionRef }
      }))?.executionId }
    });
    assert.ok(approvalLink);
    const rejectedSelfApproval = await engine.approveAndResume(
      approvalExecution.executionRef,
      approvalLink.approvalId,
      ownerContext
    );
    assert.equal(rejectedSelfApproval.accepted, false);

    await addApprovalGrant(authorization, approver.id, approvalLink.approvalId, 'approval.approve', 'APPROVE');
    await authorization.savePolicy(approvalPolicy(
      approvalLink.approvalId,
      'approval.approve',
      'APPROVE'
    ));
    const concurrentApprovals = await Promise.all([
      engine.approveAndResume(approvalExecution.executionRef, approvalLink.approvalId, approverContext),
      engine.approveAndResume(approvalExecution.executionRef, approvalLink.approvalId, approverContext)
    ]);
    assert.deepEqual(concurrentApprovals.map((result) => result.accepted).sort(), [false, true]);
    assert.equal((await engine.getExecution(approvalExecution.executionRef, ownerContext)).state, 'COMPLETED');

    const cancellationExecution = await engine.execute(createRequest('cancel', 'idempotency-cancel'), ownerContext);
    assert.equal(cancellationExecution.state, 'APPROVAL_REQUIRED');
    const cancellationLink = await models.AgentExecutionApproval.findOne({
      include: [{
        model: models.AgentExecution,
        as: 'execution',
        where: { executionRef: cancellationExecution.executionRef }
      }]
    });
    assert.ok(cancellationLink);
    await addApprovalGrant(authorization, owner.id, cancellationLink.approvalId, 'approval.cancel', 'UPDATE');
    await authorization.savePolicy(approvalPolicy(
      cancellationLink.approvalId,
      'approval.cancel',
      'UPDATE'
    ));
    const cancelled = await engine.cancel(cancellationExecution.executionRef, ownerContext);
    assert.equal(cancelled.confirmed, true);
    assert.equal(cancelled.execution.state, 'CANCELLED');
    assert.equal((await models.AuthorizationApproval.findByPk(cancellationLink.approvalId))?.status, 'CANCELLED');

    const interrupted = await engine.execute(createRequest('recover', 'idempotency-recovery'), ownerContext);
    assert.equal(interrupted.state, 'APPROVAL_REQUIRED');
    const recoveryContexts = new TrustedAuthenticationContextRegistry();
    const recoveryOwnerContext = recoveryContexts.register({
      userId: owner.id,
      provider: 'integration',
      subject: 'restarted-owner'
    });
    assert.ok(recoveryOwnerContext);
    const recoveryAuthorization = createTrustedAuthorizationComposition(
      models,
      recoveryContexts,
      30,
      logger,
      { resolve: (agentId) => agentId === AGENT_ID ? { ownerPrincipalId: null } : null }
    );
    const recoveryEngine = new AgentExecutionEngine({
      models,
      agents,
      authorization: recoveryAuthorization,
      authenticationContexts: recoveryContexts,
      adapter,
      logger
    });
    assert.equal(await recoveryEngine.reconcileInterruptedExecutions(), 1);
    assert.equal((await recoveryEngine.getExecution(interrupted.executionRef, recoveryOwnerContext)).state, 'FAILED');

    await executionMigration.down(queryInterface);
    await authorizationMigration.down(queryInterface);
  } finally {
    if (scoped) await scoped.close();
    if (schemaCreated) await root.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await root.close();
  }
});

function createAgentDefinition(): AgentDefinition {
  return {
    agentId: AGENT_ID,
    name: 'Integration agent',
    description: 'Deterministic agent used for PostgreSQL integration tests.',
    version: '1.0.0',
    category: 'SPECIALIST',
    status: 'ACTIVE',
    owner: { scope: 'PLATFORM' },
    supportedTaskTypes: ['TEXT_GENERATION'],
    supportedIntents: ['OTHER_UNKNOWN'],
    capabilities: [{
      capabilityId: CAPABILITY_ID,
      operation: 'TEXT_GENERATION',
      inputSchema: {
        type: 'object',
        properties: { prompt: { type: 'string', maxLength: 100 } },
        required: ['prompt'],
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        properties: { answer: { type: 'string', maxLength: 900 } },
        required: ['answer'],
        additionalProperties: false
      },
      requiredPermissions: [],
      limits: { maxInputBytes: 1024, maxOutputBytes: 1024, timeoutMs: 5000 },
      contractVersion: '1.0'
    }],
    requestedPermissions: [],
    dependencies: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function createRequest(prompt: string, idempotencyKey: string): AgentExecutionRequest {
  const plan: AgentPlan = {
    planId: `plan-${idempotencyKey}`,
    taskId: `task-${idempotencyKey}`,
    contractVersion: '1.0',
    objective: 'Run one deterministic text generation step.',
    selectedAgents: [{ agentId: AGENT_ID, version: '1.0.0' }],
    steps: [{
      stepId: 'generate',
      agentId: AGENT_ID,
      capabilityId: CAPABILITY_ID,
      dependsOn: [],
      input: { prompt },
      requiredPermissions: []
    }],
    requiredCapabilities: [CAPABILITY_ID],
    requiredPermissions: [],
    expectedOutputs: ['A deterministic answer.'],
    validationRequirements: ['Output conforms to the declared schema.'],
    status: 'VALIDATING'
  };
  return {
    schemaVersion: '1.0',
    requestId: `request-${idempotencyKey}`,
    agentId: AGENT_ID,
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

function scenario(
  prompt: string,
  outcome: 'SUCCESS',
  output: { answer: string }
) {
  return {
    agentId: AGENT_ID,
    capabilityId: CAPABILITY_ID,
    input: { prompt },
    outcome,
    output
  } as const;
}

function createMultiStepRequest(): AgentExecutionRequest {
  const request = createRequest('large-first', 'idempotency-output-budget');
  const plan: AgentPlan = {
    ...request.plan,
    steps: [
      ...request.plan.steps.map((step) => ({ ...step, stepId: 'first-output' })),
      {
        ...request.plan.steps[0]!,
        stepId: 'second-output',
        dependsOn: ['first-output'],
        input: { prompt: 'large-second' }
      }
    ]
  };
  return {
    ...request,
    requestId: 'request-output-budget',
    plan,
    deadline: new Date(Date.now() + 5_000).toISOString(),
    budget: {
      ...request.budget,
      executionUnits: 2,
      maxSteps: 2,
      maxOutputBytes: 1024
    }
  };
}

function approvalPolicy(
  approvalId: string,
  permissionId: 'approval.approve' | 'approval.cancel',
  action: 'APPROVE' | 'UPDATE'
) {
  return {
    policyId: `policy-${permissionId}-${approvalId}`,
    version: '1',
    status: 'ACTIVE' as const,
    effect: 'ALLOW' as const,
    principalTypes: ['USER'] as const,
    resourceTypes: ['APPROVAL'] as const,
    actions: [action] as const,
    permissionIds: [permissionId],
    scope: 'RESOURCE' as const,
    resourceId: approvalId,
    conditions: [],
    priority: 10
  };
}

async function addApprovalGrant(
  authorization: ReturnType<typeof createTrustedAuthorizationComposition>,
  principalId: string,
  approvalId: string,
  permissionId: 'approval.approve' | 'approval.cancel',
  action: 'APPROVE' | 'UPDATE'
): Promise<void> {
  await authorization.addGrant({
    principalId,
    permissionId,
    resourceType: 'APPROVAL',
    action,
    scope: 'RESOURCE',
    resourceId: approvalId,
    expiresAt: new Date(Date.now() + 60 * 60_000).toISOString()
  }, principalId);
}
