import { DataTypes, Sequelize, type QueryInterface } from 'sequelize';

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.createTable('authorization_policies', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      policy_id: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      version: { type: DataTypes.STRING(64), allowNull: false },
      status: { type: DataTypes.STRING(16), allowNull: false },
      effect: { type: DataTypes.STRING(16), allowNull: false },
      principal_types: { type: DataTypes.JSONB, allowNull: false },
      resource_types: { type: DataTypes.JSONB, allowNull: false },
      actions: { type: DataTypes.JSONB, allowNull: false },
      permission_ids: { type: DataTypes.JSONB, allowNull: false },
      scope: { type: DataTypes.STRING(16), allowNull: false },
      resource_id: { type: DataTypes.STRING(128), allowNull: true },
      application_scope: { type: DataTypes.STRING(128), allowNull: true },
      tenant_ref: { type: DataTypes.STRING(128), allowNull: true },
      conditions: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      priority: { type: DataTypes.INTEGER, allowNull: false },
      approval_required: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE authorization_policies ADD CONSTRAINT authorization_policies_status_check CHECK (status IN ('ACTIVE','DISABLED'))"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE authorization_policies ADD CONSTRAINT authorization_policies_effect_check CHECK (effect IN ('ALLOW','DENY'))"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE authorization_policies ADD CONSTRAINT authorization_policies_scope_check CHECK (scope IN ('SELF','RESOURCE','APPLICATION','TENANT','SYSTEM'))"
    );
    await queryInterface.sequelize.query(`
      ALTER TABLE authorization_policies ADD CONSTRAINT authorization_policies_scope_target_check CHECK (
        (scope = 'SELF' AND resource_id IS NULL AND application_scope IS NULL AND tenant_ref IS NULL) OR
        (scope = 'RESOURCE' AND resource_id IS NOT NULL AND application_scope IS NULL AND tenant_ref IS NULL) OR
        (scope = 'APPLICATION' AND resource_id IS NULL AND application_scope IS NOT NULL AND tenant_ref IS NULL) OR
        (scope = 'TENANT' AND resource_id IS NULL AND application_scope IS NULL AND tenant_ref IS NOT NULL) OR
        (scope = 'SYSTEM' AND resource_id IS NULL AND application_scope IS NULL AND tenant_ref IS NULL)
      )
    `);

    await queryInterface.createTable('authorization_grants', {
      grant_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      principal_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      agent_id: { type: DataTypes.STRING(128), allowNull: true },
      permission_id: { type: DataTypes.STRING(128), allowNull: false },
      resource_type: { type: DataTypes.STRING(32), allowNull: false },
      action: { type: DataTypes.STRING(16), allowNull: false },
      scope: { type: DataTypes.STRING(16), allowNull: false },
      resource_id: { type: DataTypes.STRING(128), allowNull: true },
      application_scope: { type: DataTypes.STRING(128), allowNull: true },
      tenant_ref: { type: DataTypes.STRING(128), allowNull: true },
      expires_at: { type: DataTypes.DATE, allowNull: false },
      granted_by: { type: DataTypes.STRING(128), allowNull: false },
      revoked_at: { type: DataTypes.DATE, allowNull: true },
      revoked_by: { type: DataTypes.STRING(128), allowNull: true },
      revocation_reason: { type: DataTypes.STRING(500), allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE authorization_grants ADD CONSTRAINT authorization_grants_scope_check CHECK (scope IN ('SELF','RESOURCE','APPLICATION','TENANT','SYSTEM'))"
    );
    await queryInterface.sequelize.query(`
      ALTER TABLE authorization_grants ADD CONSTRAINT authorization_grants_scope_target_check CHECK (
        (scope = 'SELF' AND resource_id IS NULL AND application_scope IS NULL AND tenant_ref IS NULL) OR
        (scope = 'RESOURCE' AND resource_id IS NOT NULL AND application_scope IS NULL AND tenant_ref IS NULL) OR
        (scope = 'APPLICATION' AND resource_id IS NULL AND application_scope IS NOT NULL AND tenant_ref IS NULL) OR
        (scope = 'TENANT' AND resource_id IS NULL AND application_scope IS NULL AND tenant_ref IS NOT NULL) OR
        (scope = 'SYSTEM' AND resource_id IS NULL AND application_scope IS NULL AND tenant_ref IS NULL)
      )
    `);
    await queryInterface.sequelize.query(
      'ALTER TABLE authorization_grants ADD CONSTRAINT authorization_grants_revocation_check CHECK ((revoked_at IS NULL AND revoked_by IS NULL AND revocation_reason IS NULL) OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND revocation_reason IS NOT NULL))'
    );
    await queryInterface.addIndex('authorization_grants', ['principal_id', 'revoked_at', 'expires_at'], {
      name: 'authorization_grants_principal_lifecycle_idx'
    });
    await queryInterface.addIndex('authorization_grants', ['principal_id', 'agent_id', 'permission_id', 'resource_type', 'action'], {
      name: 'authorization_grants_authority_lookup_idx'
    });
    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX authorization_grants_active_binding_unique ON authorization_grants (
        principal_id,
        COALESCE(agent_id, ''),
        permission_id,
        resource_type,
        action,
        scope,
        COALESCE(resource_id, ''),
        COALESCE(application_scope, ''),
        COALESCE(tenant_ref, '')
      ) WHERE revoked_at IS NULL
    `);

    await queryInterface.createTable('authorization_approvals', {
      approval_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      requester_principal_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      approver_principal_id: { type: DataTypes.STRING(128), allowNull: true },
      task_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'tasks', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      agent_id: { type: DataTypes.STRING(128), allowNull: true },
      requested_action: { type: DataTypes.STRING(16), allowNull: false },
      resource_type: { type: DataTypes.STRING(32), allowNull: false },
      resource_id: { type: DataTypes.STRING(128), allowNull: false },
      requested_scope: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'RESOURCE' },
      reason: { type: DataTypes.STRING(500), allowNull: false },
      requested_permissions: { type: DataTypes.JSONB, allowNull: false },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'PENDING' },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      expires_at: { type: DataTypes.DATE, allowNull: false },
      decision_timestamp: { type: DataTypes.DATE, allowNull: true },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE authorization_approvals ADD CONSTRAINT authorization_approvals_status_check CHECK (status IN ('PENDING','APPROVED','REJECTED','EXPIRED','CANCELLED'))"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE authorization_approvals ADD CONSTRAINT authorization_approvals_requested_scope_check CHECK (requested_scope = 'RESOURCE')"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE authorization_approvals ADD CONSTRAINT authorization_approvals_permissions_check CHECK (jsonb_typeof(requested_permissions) = 'array' AND jsonb_array_length(requested_permissions) > 0)"
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE authorization_approvals ADD CONSTRAINT authorization_approvals_lifecycle_check CHECK (expires_at > created_at AND ((status IN (\'APPROVED\',\'REJECTED\') AND approver_principal_id IS NOT NULL AND decision_timestamp IS NOT NULL) OR (status NOT IN (\'APPROVED\',\'REJECTED\') AND approver_principal_id IS NULL AND decision_timestamp IS NULL)))'
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE authorization_approvals ADD CONSTRAINT authorization_approvals_no_self_approval_check CHECK (approver_principal_id IS NULL OR approver_principal_id <> requester_principal_id::text)'
    );
    await queryInterface.addIndex('authorization_approvals', ['requester_principal_id', 'status', 'expires_at'], {
      name: 'authorization_approvals_requester_lifecycle_idx'
    });

    await queryInterface.createTable('authorization_audit_events', {
      decision_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      principal_ref: { type: DataTypes.STRING(128), allowNull: true },
      action: { type: DataTypes.STRING(16), allowNull: false },
      resource_type: { type: DataTypes.STRING(32), allowNull: true },
      resource_id: { type: DataTypes.STRING(128), allowNull: true },
      policy_references: { type: DataTypes.JSONB, allowNull: false },
      outcome: { type: DataTypes.STRING(24), allowNull: false },
      reason_codes: { type: DataTypes.JSONB, allowNull: false },
      timestamp: { type: DataTypes.DATE, allowNull: false },
      correlation_ref: { type: DataTypes.STRING(128), allowNull: false },
      retention_expires_at: { type: DataTypes.DATE, allowNull: false },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.addIndex('authorization_audit_events', ['principal_ref', 'timestamp'], {
      name: 'authorization_audit_principal_time_idx'
    });
    await queryInterface.addIndex('authorization_audit_events', ['retention_expires_at'], {
      name: 'authorization_audit_retention_idx'
    });
    await queryInterface.sequelize.query(`
      CREATE FUNCTION protect_authorization_audit_events() RETURNS trigger AS $$
      BEGIN
        IF TG_OP = 'UPDATE' THEN
          RAISE EXCEPTION 'Authorization audit events are immutable';
        END IF;
        IF OLD.retention_expires_at > now() THEN
          RAISE EXCEPTION 'Authorization audit event retention has not expired';
        END IF;
        RETURN OLD;
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryInterface.sequelize.query(`
      CREATE TRIGGER authorization_audit_events_immutable
      BEFORE UPDATE OR DELETE ON authorization_audit_events
      FOR EACH ROW EXECUTE FUNCTION protect_authorization_audit_events()
    `);
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.sequelize.query(
      'DROP TRIGGER IF EXISTS authorization_audit_events_immutable ON authorization_audit_events'
    );
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS protect_authorization_audit_events()');
    await queryInterface.dropTable('authorization_audit_events');
    await queryInterface.dropTable('authorization_approvals');
    await queryInterface.dropTable('authorization_grants');
    await queryInterface.dropTable('authorization_policies');
  }
};
