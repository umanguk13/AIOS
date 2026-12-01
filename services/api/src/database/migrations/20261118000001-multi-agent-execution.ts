import { DataTypes, Sequelize, type QueryInterface } from 'sequelize';

const RUN_STATES = [
  'PENDING', 'RUNNING', 'CANCELLING', 'WAITING_FOR_APPROVAL', 'COMPLETED',
  'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED', 'BUDGET_EXCEEDED', 'INTERRUPTED'
];
const STEP_STATES = [
  'PENDING', 'RUNNING', 'WAITING_FOR_APPROVAL', 'COMPLETED', 'FAILED', 'SKIPPED', 'CANCELLED'
];
const EVENT_TYPES = ['RUN_TRANSITION', 'STEP_TRANSITION', 'CANCEL_REQUESTED', 'RECOVERY'];

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.createTable('multi_agent_runs', {
      run_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      requester_principal_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      request_id: { type: DataTypes.STRING(128), allowNull: false },
      plan_id: { type: DataTypes.STRING(128), allowNull: false },
      plan_version: { type: DataTypes.STRING(16), allowNull: false },
      request_schema_version: { type: DataTypes.STRING(16), allowNull: false },
      request_fingerprint: { type: DataTypes.STRING(64), allowNull: false },
      idempotency_key: { type: DataTypes.STRING(128), allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false },
      deadline: { type: DataTypes.DATE, allowNull: false },
      max_steps: { type: DataTypes.INTEGER, allowNull: false },
      max_duration_ms: { type: DataTypes.INTEGER, allowNull: false },
      max_input_bytes: { type: DataTypes.INTEGER, allowNull: false },
      max_output_bytes: { type: DataTypes.INTEGER, allowNull: false },
      input_bytes_consumed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      output_bytes_consumed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      started_at: { type: DataTypes.DATE, allowNull: true },
      completed_at: { type: DataTypes.DATE, allowNull: true },
      error_code: { type: DataTypes.STRING(64), allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE multi_agent_runs
      ADD CONSTRAINT multi_agent_runs_status_check
      CHECK (status IN (${RUN_STATES.map((state) => `'${state}'`).join(',')}))
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE multi_agent_runs
      ADD CONSTRAINT multi_agent_runs_limits_check
      CHECK (
        plan_version = '1.0' AND request_schema_version = '1.0' AND
        request_fingerprint ~ '^[0-9a-f]{64}$' AND max_steps BETWEEN 1 AND 8 AND
        max_duration_ms BETWEEN 1 AND 120000 AND max_input_bytes BETWEEN 1 AND 32768 AND
        max_output_bytes BETWEEN 1 AND 32768 AND input_bytes_consumed BETWEEN 0 AND max_input_bytes AND
        output_bytes_consumed BETWEEN 0 AND max_output_bytes
      )
    `);
    await queryInterface.addIndex('multi_agent_runs', ['requester_principal_id', 'idempotency_key'], {
      unique: true,
      name: 'multi_agent_runs_owner_idempotency_unique'
    });
    await queryInterface.addIndex('multi_agent_runs', ['requester_principal_id', 'status'], {
      name: 'multi_agent_runs_owner_status_idx'
    });
    await queryInterface.addIndex('multi_agent_runs', ['status', 'created_at'], {
      name: 'multi_agent_runs_recovery_status_idx'
    });

    await queryInterface.createTable('multi_agent_run_steps', {
      run_step_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      run_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'multi_agent_runs', key: 'run_id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      step_id: { type: DataTypes.STRING(128), allowNull: false },
      step_index: { type: DataTypes.INTEGER, allowNull: false },
      agent_id: { type: DataTypes.STRING(128), allowNull: false },
      agent_version: { type: DataTypes.STRING(32), allowNull: false },
      capability_id: { type: DataTypes.STRING(64), allowNull: false },
      depends_on: { type: DataTypes.JSONB, allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false },
      invocation_reference: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'agent_executions', key: 'execution_ref' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      output_reference: { type: DataTypes.UUID, allowNull: true },
      authorization_decision_reference: { type: DataTypes.UUID, allowNull: true },
      input_bytes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      output_bytes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      started_at: { type: DataTypes.DATE, allowNull: true },
      completed_at: { type: DataTypes.DATE, allowNull: true },
      error_code: { type: DataTypes.STRING(64), allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE multi_agent_run_steps
      ADD CONSTRAINT multi_agent_run_steps_status_check
      CHECK (status IN (${STEP_STATES.map((state) => `'${state}'`).join(',')}))
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE multi_agent_run_steps
      ADD CONSTRAINT multi_agent_run_steps_values_check
      CHECK (
        step_index >= 0 AND input_bytes >= 0 AND output_bytes >= 0 AND
        octet_length(depends_on::text) <= 4096
      )
    `);
    await queryInterface.addIndex('multi_agent_run_steps', ['run_id', 'step_id'], {
      unique: true,
      name: 'multi_agent_run_steps_run_step_unique'
    });
    await queryInterface.addIndex('multi_agent_run_steps', ['run_id', 'step_index'], {
      unique: true,
      name: 'multi_agent_run_steps_run_index_unique'
    });
    await queryInterface.addIndex('multi_agent_run_steps', ['run_id', 'status'], {
      name: 'multi_agent_run_steps_run_status_idx'
    });

    await queryInterface.createTable('multi_agent_run_events', {
      event_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      run_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'multi_agent_runs', key: 'run_id' },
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
      ALTER TABLE multi_agent_run_events
      ADD CONSTRAINT multi_agent_run_events_type_check
      CHECK (event_type IN (${EVENT_TYPES.map((event) => `'${event}'`).join(',')}))
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE multi_agent_run_events
      ADD CONSTRAINT multi_agent_run_events_step_fk
      FOREIGN KEY (run_id, step_id)
      REFERENCES multi_agent_run_steps (run_id, step_id)
      ON UPDATE CASCADE ON DELETE RESTRICT
    `);
    await queryInterface.addIndex('multi_agent_run_events', ['run_id', 'occurred_at'], {
      name: 'multi_agent_run_events_run_time_idx'
    });
    await queryInterface.sequelize.query(`
      CREATE FUNCTION protect_multi_agent_run_events() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'Multi-agent run events are immutable';
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryInterface.sequelize.query(`
      CREATE TRIGGER multi_agent_run_events_immutable
      BEFORE UPDATE OR DELETE ON multi_agent_run_events
      FOR EACH ROW EXECUTE FUNCTION protect_multi_agent_run_events()
    `);
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.sequelize.query(
      'DROP TRIGGER IF EXISTS multi_agent_run_events_immutable ON multi_agent_run_events'
    );
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS protect_multi_agent_run_events()');
    await queryInterface.dropTable('multi_agent_run_events');
    await queryInterface.dropTable('multi_agent_run_steps');
    await queryInterface.dropTable('multi_agent_runs');
  }
};
