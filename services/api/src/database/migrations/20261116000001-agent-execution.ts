import { DataTypes, Sequelize, type QueryInterface } from 'sequelize';

const EXECUTION_STATES = [
  'CREATED', 'VALIDATING', 'AUTHORIZATION_PENDING', 'APPROVAL_REQUIRED', 'READY',
  'RUNNING', 'PAUSED', 'CANCELLING', 'CANCELLED', 'COMPLETED', 'FAILED', 'EXPIRED'
];
const STEP_STATES = [
  'PENDING', 'VALIDATING', 'AUTHORIZATION_PENDING', 'APPROVAL_REQUIRED',
  'READY', 'RUNNING', 'COMPLETED', 'FAILED', 'SKIPPED', 'CANCELLED', 'EXPIRED'
];

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.createTable('agent_executions', {
      execution_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      request_id: { type: DataTypes.STRING(128), allowNull: false },
      execution_ref: { type: DataTypes.UUID, allowNull: false, unique: true },
      requester_principal_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      agent_id: { type: DataTypes.STRING(128), allowNull: false },
      agent_version: { type: DataTypes.STRING(32), allowNull: false },
      requested_capability: { type: DataTypes.STRING(64), allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false },
      request_schema_version: { type: DataTypes.STRING(16), allowNull: false },
      request_fingerprint: { type: DataTypes.STRING(64), allowNull: false },
      idempotency_key: { type: DataTypes.STRING(128), allowNull: false },
      plan_id: { type: DataTypes.STRING(128), allowNull: false },
      plan_snapshot: { type: DataTypes.JSONB, allowNull: false },
      execution_budget: { type: DataTypes.INTEGER, allowNull: false },
      execution_units_consumed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      max_steps: { type: DataTypes.INTEGER, allowNull: false },
      max_duration_ms: { type: DataTypes.INTEGER, allowNull: false },
      max_retries_per_step: { type: DataTypes.INTEGER, allowNull: false },
      max_input_bytes: { type: DataTypes.INTEGER, allowNull: false },
      max_output_bytes: { type: DataTypes.INTEGER, allowNull: false },
      deadline: { type: DataTypes.DATE, allowNull: false },
      started_at: { type: DataTypes.DATE, allowNull: true },
      completed_at: { type: DataTypes.DATE, allowNull: true },
      error_code: { type: DataTypes.STRING(64), allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_executions
      ADD CONSTRAINT agent_executions_status_check
      CHECK (status IN (${EXECUTION_STATES.map((state) => `'${state}'`).join(',')}))
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_executions
      ADD CONSTRAINT agent_executions_limits_check
      CHECK (
        execution_budget > 0 AND execution_units_consumed >= 0 AND
        execution_units_consumed <= execution_budget AND max_steps > 0 AND max_duration_ms > 0 AND
        max_retries_per_step >= 0 AND max_input_bytes > 0 AND max_output_bytes > 0 AND
        octet_length(plan_snapshot::text) <= 65536 AND
        request_fingerprint ~ '^[0-9a-f]{64}$'
      )
    `);
    await queryInterface.addIndex('agent_executions', ['requester_principal_id', 'idempotency_key'], {
      unique: true,
      name: 'agent_executions_owner_idempotency_unique'
    });
    await queryInterface.addIndex('agent_executions', ['requester_principal_id', 'status'], {
      name: 'agent_executions_owner_status_idx'
    });
    await queryInterface.addIndex('agent_executions', ['status', 'deadline'], {
      name: 'agent_executions_recovery_deadline_idx'
    });

    await queryInterface.createTable('agent_execution_steps', {
      execution_step_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      execution_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'agent_executions', key: 'execution_id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      step_id: { type: DataTypes.STRING(128), allowNull: false },
      agent_id: { type: DataTypes.STRING(128), allowNull: false },
      agent_version: { type: DataTypes.STRING(32), allowNull: false },
      capability_id: { type: DataTypes.STRING(64), allowNull: false },
      step_type: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'AGENT_CAPABILITY' },
      input_ref: { type: DataTypes.UUID, allowNull: false },
      output_ref: { type: DataTypes.UUID, allowNull: true },
      status: { type: DataTypes.STRING(32), allowNull: false },
      started_at: { type: DataTypes.DATE, allowNull: true },
      completed_at: { type: DataTypes.DATE, allowNull: true },
      duration_ms: { type: DataTypes.INTEGER, allowNull: true },
      retry_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      output_bytes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      authorization_decision_ref: { type: DataTypes.UUID, allowNull: true },
      error_code: { type: DataTypes.STRING(64), allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_execution_steps
      ADD CONSTRAINT agent_execution_steps_status_check
      CHECK (status IN (${STEP_STATES.map((state) => `'${state}'`).join(',')}))
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_execution_steps
      ADD CONSTRAINT agent_execution_steps_values_check
      CHECK (
        step_type = 'AGENT_CAPABILITY' AND retry_count >= 0 AND output_bytes >= 0 AND
        (duration_ms IS NULL OR duration_ms >= 0)
      )
    `);
    await queryInterface.addIndex('agent_execution_steps', ['execution_id', 'step_id'], {
      unique: true,
      name: 'agent_execution_steps_execution_step_unique'
    });
    await queryInterface.addIndex('agent_execution_steps', ['execution_id', 'status'], {
      name: 'agent_execution_steps_lifecycle_idx'
    });

    await queryInterface.createTable('agent_execution_events', {
      event_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      execution_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'agent_executions', key: 'execution_id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      step_id: { type: DataTypes.STRING(128), allowNull: true },
      event_type: { type: DataTypes.STRING(32), allowNull: false },
      previous_state: { type: DataTypes.STRING(32), allowNull: true },
      next_state: { type: DataTypes.STRING(32), allowNull: true },
      reason_code: { type: DataTypes.STRING(64), allowNull: false },
      correlation_id: { type: DataTypes.STRING(128), allowNull: false },
      occurred_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_execution_events
      ADD CONSTRAINT agent_execution_events_type_check
      CHECK (event_type IN ('EXECUTION_TRANSITION','STEP_TRANSITION','APPROVAL_REQUESTED','RECOVERY'))
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_execution_events
      ADD CONSTRAINT agent_execution_events_step_fk
      FOREIGN KEY (execution_id, step_id)
      REFERENCES agent_execution_steps (execution_id, step_id)
      ON UPDATE CASCADE ON DELETE RESTRICT
    `);
    await queryInterface.addIndex('agent_execution_events', ['execution_id', 'occurred_at'], {
      name: 'agent_execution_events_execution_time_idx'
    });
    await queryInterface.addIndex('agent_execution_events', ['step_id', 'occurred_at'], {
      name: 'agent_execution_events_step_time_idx'
    });
    await queryInterface.sequelize.query(`
      CREATE FUNCTION protect_agent_execution_events() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'Agent execution events are immutable';
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryInterface.sequelize.query(`
      CREATE TRIGGER agent_execution_events_immutable
      BEFORE UPDATE OR DELETE ON agent_execution_events
      FOR EACH ROW EXECUTE FUNCTION protect_agent_execution_events()
    `);

    await queryInterface.createTable('agent_execution_approvals', {
      execution_approval_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      execution_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'agent_executions', key: 'execution_id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      step_id: { type: DataTypes.STRING(128), allowNull: false },
      approval_id: {
        type: DataTypes.UUID,
        allowNull: false,
        unique: true,
        references: { model: 'authorization_approvals', key: 'approval_id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      permission_id: { type: DataTypes.STRING(128), allowNull: false },
      resource_type: { type: DataTypes.STRING(32), allowNull: false },
      resource_id: { type: DataTypes.STRING(128), allowNull: false },
      action: { type: DataTypes.STRING(16), allowNull: false },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_execution_approvals
      ADD CONSTRAINT agent_execution_approvals_step_fk
      FOREIGN KEY (execution_id, step_id)
      REFERENCES agent_execution_steps (execution_id, step_id)
      ON UPDATE CASCADE ON DELETE RESTRICT
    `);
    await queryInterface.addIndex('agent_execution_approvals', ['execution_id', 'step_id'], {
      name: 'agent_execution_approvals_execution_step_idx'
    });
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.sequelize.query(
      'DROP TRIGGER IF EXISTS agent_execution_events_immutable ON agent_execution_events'
    );
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS protect_agent_execution_events()');
    await queryInterface.dropTable('agent_execution_approvals');
    await queryInterface.dropTable('agent_execution_events');
    await queryInterface.dropTable('agent_execution_steps');
    await queryInterface.dropTable('agent_executions');
  }
};
