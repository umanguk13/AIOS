import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Sequelize, QueryTypes, DataTypes } from 'sequelize';
import { getDatabaseConfig } from '../../database/sequelize.js';
import { registerModels } from '../../database/models/index.js';
import { TrustedAuthenticationContextRegistry } from './authentication-context.registry.js';
import { createTrustedAuthorizationComposition } from './trusted-authorization.composition.js';
import type { AuthorizationPolicy } from './authorization.service.js';
import migration from '../../database/migrations/20261115000001-trusted-authorization.js';
import type { Logger } from '../../logging/logger.js';

const enabled = process.env.RUN_DB_INTEGRATION === 'true';
const logger: Logger = { debug() {}, info() {}, warn() {}, error() {} };

async function assertAuthorizationPolicyAbsent(sequelize: Sequelize): Promise<void> {
  const rows = await sequelize.query<{ table_present: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = current_schema()
         AND table_name = 'authorization_policies'
     ) AS table_present`,
    { type: QueryTypes.SELECT }
  );
  assert.equal(rows[0]?.table_present, false);
}

test('trusted authorization migration, ownership, revocation, approvals, audit and role restrictions', {
  skip: !enabled
}, async () => {
  const config = getDatabaseConfig('test');
  const root = new Sequelize(config);
  const schema = `authorization_${randomUUID().replaceAll('-', '')}`;
  let scoped: Sequelize | undefined;
  let schemaCreated = false;
  try {
    await root.authenticate();
    const role = (await root.query<{ username: string; superuser: boolean; createdb: boolean; createrole: boolean }>(
      'SELECT current_user AS username, rolsuper AS superuser, rolcreatedb AS createdb, rolcreaterole AS createrole FROM pg_roles WHERE rolname = current_user',
      { type: QueryTypes.SELECT }
    ))[0];
    assert.ok(role);
    const isPostgresAdmin = config.username === 'postgres';
    assert.equal(role.username, config.username);
    assert.equal(role.superuser, isPostgresAdmin);
    assert.equal(role.createdb, isPostgresAdmin);
    assert.equal(role.createrole, isPostgresAdmin);

    await root.getQueryInterface().createSchema(schema);
    schemaCreated = true;
    const options = typeof config.dialectOptions === 'object' && config.dialectOptions !== null
      ? config.dialectOptions
      : {};
    scoped = new Sequelize({
      ...config,
      dialectOptions: { ...options, options: `-c search_path=${schema}` }
    });
    await scoped.authenticate();
    const queryInterface = scoped.getQueryInterface();
    await queryInterface.createTable('users', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      email: { type: DataTypes.STRING(320), allowNull: false },
      display_name: { type: DataTypes.STRING(200), allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false },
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

    await migration.up(queryInterface);
    await migration.down(queryInterface);
    await assertAuthorizationPolicyAbsent(scoped);
    await migration.up(queryInterface);

    const models = registerModels(scoped);
    const userA = await models.User.create({
      email: `auth-a-${randomUUID()}@example.test`,
      displayName: 'Authorization owner'
    });
    const userB = await models.User.create({
      email: `auth-b-${randomUUID()}@example.test`,
      displayName: 'Authorization peer'
    });
    const conversation = await models.Conversation.create({
      userId: userA.id,
      projectId: null,
      title: 'Authorization integration fixture'
    });
    const contexts = new TrustedAuthenticationContextRegistry();
    const contextA = contexts.register({ userId: userA.id, provider: 'integration', subject: 'owner' });
    const contextB = contexts.register({ userId: userB.id, provider: 'integration', subject: 'peer' });
    assert.ok(contextA);
    assert.ok(contextB);
    const authorization = createTrustedAuthorizationComposition(models, contexts, 30, logger);
    await models.AuthorizationAudit.create({
      decisionId: randomUUID(),
      principalRef: userA.id,
      action: 'READ',
      resourceType: 'CONVERSATION',
      resourceId: conversation.id,
      policyReferences: [],
      outcome: 'DENY',
      reasonCodes: ['MISSING_PERMISSION'],
      timestamp: new Date(),
      correlationRef: `audit-insert-${randomUUID()}`,
      retentionExpiresAt: new Date(Date.now() + 60_000)
    });
    const request = {
      authenticationContextRef: contextA,
      resource: { resourceType: 'CONVERSATION' as const, resourceId: conversation.id },
      action: 'READ',
      permissionId: 'conversation.read',
      correlationRef: `authorization-${randomUUID()}`
    };
    const noDefaultAuthority = await authorization.evaluate(request);
    assert.equal(noDefaultAuthority.allowed, false);
    assert.equal(noDefaultAuthority.reasonCodes[0], 'MISSING_PERMISSION');
    const basePolicy: AuthorizationPolicy = {
      policyId: `authorization-${randomUUID()}`,
      version: '1',
      status: 'ACTIVE',
      effect: 'ALLOW',
      principalTypes: ['USER'],
      resourceTypes: ['CONVERSATION'],
      actions: ['READ'],
      permissionIds: ['conversation.read'],
      scope: 'SELF',
      conditions: [],
      priority: 10
    };
    await authorization.savePolicy(basePolicy);
    const grantA = await authorization.addGrant({
      principalId: userA.id,
      permissionId: 'conversation.read',
      resourceType: 'CONVERSATION',
      action: 'READ',
      scope: 'SELF',
      expiresAt: new Date(Date.now() + 60_000).toISOString()
    }, userA.id);
    await authorization.addGrant({
      principalId: userB.id,
      permissionId: 'conversation.read',
      resourceType: 'CONVERSATION',
      action: 'READ',
      scope: 'SELF',
      expiresAt: new Date(Date.now() + 60_000).toISOString()
    }, userA.id);
    const allowedDecision = await authorization.evaluate(request);
    assert.equal(allowedDecision.allowed, true, `${allowedDecision.outcome}:${allowedDecision.reasonCodes.join(',')}`);
    assert.equal((await authorization.evaluate({ ...request, authenticationContextRef: contextB })).allowed, false);

    await authorization.revokeGrant(grantA, userA.id, 'integration revocation');
    const expiredGrantId = await authorization.addGrant({
      principalId: userA.id,
      permissionId: 'conversation.read',
      resourceType: 'CONVERSATION',
      action: 'READ',
      scope: 'SELF',
      expiresAt: new Date(Date.now() - 60_000).toISOString()
    }, userA.id);
    const revokedOrExpired = await authorization.evaluate(request);
    assert.equal(revokedOrExpired.allowed, false);
    assert.equal(revokedOrExpired.reasonCodes[0], 'GRANT_EXPIRED');
    await authorization.revokeGrant(expiredGrantId, userA.id, 'integration expiry cleanup');

    await authorization.savePolicy({ ...basePolicy, approvalRequired: true });
    await authorization.addGrant({
      principalId: userA.id,
      permissionId: 'conversation.read',
      resourceType: 'CONVERSATION',
      action: 'READ',
      scope: 'SELF',
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString()
    }, userA.id);
    const approvalRequest = { ...request, correlationRef: `approval-${randomUUID()}` };
    assert.equal((await authorization.evaluate(approvalRequest)).outcome, 'REQUIRES_APPROVAL');
    const approval = await authorization.requestApproval(approvalRequest, 'Integration approval test');
    await authorization.savePolicy({
      policyId: `approval-${randomUUID()}`,
      version: '1',
      status: 'ACTIVE',
      effect: 'ALLOW',
      principalTypes: ['USER'],
      resourceTypes: ['APPROVAL'],
      actions: ['APPROVE'],
      permissionIds: ['approval.approve'],
      scope: 'RESOURCE',
      resourceId: approval.approvalId,
      conditions: [],
      priority: 10
    });
    await authorization.addGrant({
      principalId: userB.id,
      permissionId: 'approval.approve',
      resourceType: 'APPROVAL',
      action: 'APPROVE',
      scope: 'RESOURCE',
      resourceId: approval.approvalId,
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString()
    }, userA.id);
    assert.equal(await authorization.transitionApproval(approval.approvalId, 'APPROVED', contextA), false);
    const concurrentApprovals = await Promise.all([
      authorization.transitionApproval(approval.approvalId, 'APPROVED', contextB),
      authorization.transitionApproval(approval.approvalId, 'APPROVED', contextB)
    ]);
    assert.deepEqual(concurrentApprovals.sort(), [false, true]);
    assert.deepEqual(await authorization.validateStoredApproval(approval.approvalId, contextB, {
      action: 'READ',
      resource: request.resource,
      requestedPermissions: ['conversation.read']
    }), { valid: true, approved: true, reasonCode: 'ALLOWED' });

    const failedAuditHook = (): never => { throw new Error('injected audit failure'); };
    models.AuthorizationAudit.addHook('beforeBulkCreate', 'authorization-integration-failure', failedAuditHook);
    try {
      const failedAudit = await authorization.evaluate(approvalRequest);
      assert.equal(failedAudit.outcome, 'INDETERMINATE');
      assert.deepEqual(failedAudit.reasonCodes, ['AUDIT_UNAVAILABLE']);
      assert.deepEqual(await authorization.validateStoredApproval(approval.approvalId, contextB, {
        action: 'READ',
        resource: request.resource,
        requestedPermissions: ['conversation.read']
      }), { valid: false, approved: false, reasonCode: 'AUDIT_UNAVAILABLE' });
    } finally {
      models.AuthorizationAudit.removeHook('beforeBulkCreate', 'authorization-integration-failure');
    }

    const storedAudit = await models.AuthorizationAudit.findAll({ limit: 100 });
    assert.ok(storedAudit.length > 0);
    assert.ok(storedAudit.every((event) => !('prompt' in event.toJSON()) && !('content' in event.toJSON())));
    await assert.rejects(() => storedAudit[0].update({ correlationRef: 'mutated-audit' }));
    await assert.rejects(() => storedAudit[0].destroy());
    const expiredAudit = await models.AuthorizationAudit.create({
      decisionId: randomUUID(),
      principalRef: userA.id,
      action: 'READ',
      resourceType: 'CONVERSATION',
      resourceId: conversation.id,
      policyReferences: [],
      outcome: 'DENY',
      reasonCodes: ['MISSING_PERMISSION'],
      timestamp: new Date(),
      correlationRef: `expired-audit-${randomUUID()}`,
      retentionExpiresAt: new Date(Date.now() - 1)
    });
    assert.equal(await authorization.pruneExpiredAuditEvents(), 1);
    assert.equal(await models.AuthorizationAudit.findByPk(expiredAudit.decisionId), null);
    await migration.down(queryInterface);
    await assertAuthorizationPolicyAbsent(scoped);
    await migration.up(queryInterface);
    await migration.down(queryInterface);
  } finally {
    if (scoped) await scoped.close();
    if (schemaCreated) await root.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await root.close();
  }
});
