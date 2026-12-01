import { DataTypes, Sequelize, type QueryInterface } from 'sequelize';

const DEFINITION_STATES = ['DRAFT', 'ACTIVE', 'DISABLED', 'DEPRECATED', 'ARCHIVED'];
const VERSION_STATES = [
  'DRAFT', 'VALIDATING', 'VALIDATED', 'PUBLISHED', 'ACTIVE', 'DISABLED', 'DEPRECATED', 'ARCHIVED'
];
const CAPABILITY_STATES = VERSION_STATES;
const AGENT_PERMISSIONS = [
  'conversation.read', 'knowledge.read', 'knowledge.write', 'files.read', 'files.write',
  'browser.read', 'browser.interact', 'terminal.execute', 'workflow.execute',
  'agent.execute', 'agent.activate'
];
const EVENT_TYPES = [
  'DEFINITION_CREATED', 'VERSION_CREATED', 'VERSION_VALIDATING', 'VERSION_VALIDATED', 'VERSION_PUBLISHED',
  'VERSION_ACTIVATED', 'VERSION_DISABLED', 'VERSION_DEPRECATED', 'VERSION_ARCHIVED',
  'MUTATION_DENIED'
];

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.createTable('agent_catalog_definitions', {
      catalog_agent_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      agent_id: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      stable_key: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      owner_scope: { type: DataTypes.STRING(16), allowNull: false },
      owner_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'DRAFT' },
      provisioning_source: { type: DataTypes.STRING(32), allowNull: false },
      created_by_principal_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      metadata_version: { type: DataTypes.STRING(16), allowNull: false },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_catalog_definitions
      ADD CONSTRAINT agent_catalog_definitions_scope_check CHECK (owner_scope = 'USER'),
      ADD CONSTRAINT agent_catalog_definitions_status_check
        CHECK (status IN (${DEFINITION_STATES.map((state) => `'${state}'`).join(',')})),
      ADD CONSTRAINT agent_catalog_definitions_provenance_check
        CHECK (provisioning_source = 'TRUSTED_INTERNAL_SERVICE'),
      ADD CONSTRAINT agent_catalog_definitions_metadata_version_check
        CHECK (metadata_version = '1.0')
    `);
    await queryInterface.addIndex('agent_catalog_definitions', ['owner_scope', 'owner_id', 'status'], {
      name: 'agent_catalog_definitions_owner_status_idx'
    });

    await queryInterface.createTable('agent_catalog_versions', {
      agent_version_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      catalog_agent_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'agent_catalog_definitions', key: 'catalog_agent_id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      version: { type: DataTypes.STRING(32), allowNull: false },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'DRAFT' },
      contract_schema_version: { type: DataTypes.STRING(16), allowNull: false },
      name: { type: DataTypes.STRING(120), allowNull: false },
      description: { type: DataTypes.STRING(2_000), allowNull: false },
      category: { type: DataTypes.STRING(16), allowNull: false },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      supported_task_types: { type: DataTypes.ARRAY(DataTypes.STRING(32)), allowNull: false },
      supported_intents: { type: DataTypes.ARRAY(DataTypes.STRING(64)), allowNull: false },
      requested_permissions: { type: DataTypes.ARRAY(DataTypes.STRING(128)), allowNull: false },
      dependencies: { type: DataTypes.ARRAY(DataTypes.STRING(128)), allowNull: false },
      model_configuration: { type: DataTypes.JSONB, allowNull: true },
      created_by_principal_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.addConstraint('agent_catalog_versions', {
      fields: ['catalog_agent_id', 'version'],
      type: 'unique',
      name: 'agent_catalog_versions_agent_version_unique'
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_catalog_versions
      ADD CONSTRAINT agent_catalog_versions_status_check
        CHECK (status IN (${VERSION_STATES.map((state) => `'${state}'`).join(',')})),
      ADD CONSTRAINT agent_catalog_versions_contract_check CHECK (contract_schema_version = '1.0'),
      ADD CONSTRAINT agent_catalog_versions_category_check CHECK (category IN ('SUPERVISOR','SPECIALIST','CRITIC')),
      ADD CONSTRAINT agent_catalog_versions_values_check CHECK (
        jsonb_typeof(metadata) = 'object' AND octet_length(metadata::text) <= 8192 AND
        (model_configuration IS NULL OR
          (jsonb_typeof(model_configuration) = 'object' AND octet_length(model_configuration::text) <= 8192)) AND
        cardinality(supported_task_types) BETWEEN 1 AND 10 AND
        cardinality(supported_intents) BETWEEN 1 AND 8 AND
        cardinality(requested_permissions) <= 11 AND
        cardinality(dependencies) <= 100
      )
    `);
    await queryInterface.addIndex('agent_catalog_versions', ['catalog_agent_id', 'status', 'version'], {
      name: 'agent_catalog_versions_lifecycle_idx'
    });
    await queryInterface.addIndex('agent_catalog_versions', ['status', 'updated_at'], {
      name: 'agent_catalog_versions_status_updated_idx'
    });
    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX agent_catalog_versions_one_active_idx
      ON agent_catalog_versions (catalog_agent_id) WHERE status = 'ACTIVE'
    `);

    await queryInterface.createTable('agent_catalog_capabilities', {
      agent_capability_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      agent_version_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'agent_catalog_versions', key: 'agent_version_id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      capability_id: { type: DataTypes.STRING(64), allowNull: false },
      display_name: { type: DataTypes.STRING(120), allowNull: false },
      description: { type: DataTypes.STRING(500), allowNull: false },
      operation: { type: DataTypes.STRING(32), allowNull: false },
      input_schema_ref: { type: DataTypes.STRING(255), allowNull: false },
      input_schema: { type: DataTypes.JSONB, allowNull: false },
      output_schema_ref: { type: DataTypes.STRING(255), allowNull: false },
      output_schema: { type: DataTypes.JSONB, allowNull: false },
      capability_version: { type: DataTypes.STRING(16), allowNull: false },
      contract_version: { type: DataTypes.STRING(16), allowNull: false },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'DRAFT' },
      adapter_type: { type: DataTypes.STRING(32), allowNull: false },
      max_input_bytes: { type: DataTypes.INTEGER, allowNull: false },
      max_output_bytes: { type: DataTypes.INTEGER, allowNull: false },
      timeout_ms: { type: DataTypes.INTEGER, allowNull: false },
      created_by_principal_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.addConstraint('agent_catalog_capabilities', {
      fields: ['agent_version_id', 'capability_id'],
      type: 'unique',
      name: 'agent_catalog_capabilities_version_key_unique'
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_catalog_capabilities
      ADD CONSTRAINT agent_catalog_capabilities_status_check
        CHECK (status IN (${CAPABILITY_STATES.map((state) => `'${state}'`).join(',')})),
      ADD CONSTRAINT agent_catalog_capabilities_adapter_check
        CHECK (adapter_type IN ('UNAVAILABLE','DETERMINISTIC_TEST')),
      ADD CONSTRAINT agent_catalog_capabilities_schema_check CHECK (
        capability_version = '1.0' AND contract_version = '1.0' AND
        jsonb_typeof(input_schema) = 'object' AND octet_length(input_schema::text) <= 65536 AND
        jsonb_typeof(output_schema) = 'object' AND octet_length(output_schema::text) <= 65536 AND
        max_input_bytes > 0 AND max_output_bytes > 0 AND timeout_ms > 0
      )
    `);
    await queryInterface.addIndex('agent_catalog_capabilities', ['capability_id', 'status'], {
      name: 'agent_catalog_capabilities_lookup_idx'
    });
    await queryInterface.addIndex('agent_catalog_capabilities', ['agent_version_id', 'status'], {
      name: 'agent_catalog_capabilities_lifecycle_idx'
    });

    await queryInterface.createTable('agent_catalog_capability_permissions', {
      agent_capability_id: {
        type: DataTypes.UUID,
        allowNull: false,
        primaryKey: true,
        references: { model: 'agent_catalog_capabilities', key: 'agent_capability_id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      permission_id: { type: DataTypes.STRING(128), allowNull: false, primaryKey: true }
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_catalog_capability_permissions
      ADD CONSTRAINT agent_catalog_capability_permissions_known_check
      CHECK (permission_id IN (${AGENT_PERMISSIONS.map((permissionId) => `'${permissionId}'`).join(',')}))
    `);
    await queryInterface.addIndex('agent_catalog_capability_permissions', ['permission_id'], {
      name: 'agent_catalog_capability_permissions_lookup_idx'
    });

    await queryInterface.createTable('agent_catalog_events', {
      catalog_event_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      catalog_agent_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'agent_catalog_definitions', key: 'catalog_agent_id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      agent_version_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'agent_catalog_versions', key: 'agent_version_id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      agent_id: { type: DataTypes.STRING(128), allowNull: false },
      version: { type: DataTypes.STRING(32), allowNull: true },
      actor_principal_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      event_type: { type: DataTypes.STRING(32), allowNull: false },
      previous_state: { type: DataTypes.STRING(24), allowNull: true },
      next_state: { type: DataTypes.STRING(24), allowNull: true },
      reason_code: { type: DataTypes.STRING(64), allowNull: false },
      correlation_ref: { type: DataTypes.STRING(128), allowNull: false },
      occurred_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE agent_catalog_events
      ADD CONSTRAINT agent_catalog_events_type_check
      CHECK (event_type IN (${EVENT_TYPES.map((eventType) => `'${eventType}'`).join(',')}))
    `);
    await queryInterface.addIndex('agent_catalog_events', ['agent_id', 'occurred_at'], {
      name: 'agent_catalog_events_agent_time_idx'
    });
    await queryInterface.addIndex('agent_catalog_events', ['catalog_agent_id', 'occurred_at'], {
      name: 'agent_catalog_events_definition_time_idx'
    });

    await queryInterface.sequelize.query(`
      CREATE FUNCTION protect_agent_catalog_definition_identity() RETURNS trigger AS $$
      BEGIN
        IF TG_OP = 'DELETE' THEN
          IF OLD.status <> 'DRAFT'
            OR EXISTS (SELECT 1 FROM agent_catalog_versions WHERE catalog_agent_id = OLD.catalog_agent_id)
            OR EXISTS (SELECT 1 FROM agent_catalog_events WHERE catalog_agent_id = OLD.catalog_agent_id) THEN
            RAISE EXCEPTION 'Agent catalog definition identity is immutable';
          END IF;
          RETURN OLD;
        END IF;
        IF (to_jsonb(NEW) - ARRAY['status','updated_at']) IS DISTINCT FROM
          (to_jsonb(OLD) - ARRAY['status','updated_at']) THEN
          RAISE EXCEPTION 'Agent catalog definition identity is immutable';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryInterface.sequelize.query(`
      CREATE TRIGGER agent_catalog_definition_identity_immutable
      BEFORE UPDATE OR DELETE ON agent_catalog_definitions
      FOR EACH ROW EXECUTE FUNCTION protect_agent_catalog_definition_identity()
    `);
    await queryInterface.sequelize.query(`
      CREATE FUNCTION protect_published_agent_catalog_version() RETURNS trigger AS $$
      BEGIN
        IF TG_OP = 'DELETE' THEN
          IF OLD.status NOT IN ('DRAFT','VALIDATING','VALIDATED') THEN
            RAISE EXCEPTION 'Published agent catalog versions are immutable';
          END IF;
          RETURN OLD;
        END IF;
        IF OLD.status NOT IN ('DRAFT','VALIDATING','VALIDATED') AND
          (to_jsonb(NEW) - ARRAY['status','updated_at']) IS DISTINCT FROM
          (to_jsonb(OLD) - ARRAY['status','updated_at']) THEN
          RAISE EXCEPTION 'Published agent catalog versions are immutable';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryInterface.sequelize.query(`
      CREATE TRIGGER agent_catalog_version_immutable
      BEFORE UPDATE OR DELETE ON agent_catalog_versions
      FOR EACH ROW EXECUTE FUNCTION protect_published_agent_catalog_version()
    `);
    await queryInterface.sequelize.query(`
      CREATE FUNCTION protect_published_agent_catalog_capability() RETURNS trigger AS $$
      DECLARE parent_status text;
      BEGIN
        SELECT status INTO parent_status FROM agent_catalog_versions
        WHERE agent_version_id = OLD.agent_version_id;
        IF parent_status NOT IN ('DRAFT','VALIDATING','VALIDATED') THEN
          IF TG_OP = 'DELETE' OR
            (to_jsonb(NEW) - ARRAY['status','updated_at']) IS DISTINCT FROM
            (to_jsonb(OLD) - ARRAY['status','updated_at']) THEN
            RAISE EXCEPTION 'Published agent catalog capabilities are immutable';
          END IF;
        END IF;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryInterface.sequelize.query(`
      CREATE TRIGGER agent_catalog_capability_immutable
      BEFORE UPDATE OR DELETE ON agent_catalog_capabilities
      FOR EACH ROW EXECUTE FUNCTION protect_published_agent_catalog_capability()
    `);
    await queryInterface.sequelize.query(`
      CREATE FUNCTION protect_published_agent_catalog_permissions() RETURNS trigger AS $$
      DECLARE parent_status text;
      BEGIN
        SELECT versions.status INTO parent_status
        FROM agent_catalog_versions AS versions
        JOIN agent_catalog_capabilities AS capabilities
          ON capabilities.agent_version_id = versions.agent_version_id
        WHERE capabilities.agent_capability_id = OLD.agent_capability_id;
        IF parent_status NOT IN ('DRAFT','VALIDATING','VALIDATED') THEN
          RAISE EXCEPTION 'Published agent catalog permissions are immutable';
        END IF;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryInterface.sequelize.query(`
      CREATE TRIGGER agent_catalog_capability_permissions_immutable
      BEFORE UPDATE OR DELETE ON agent_catalog_capability_permissions
      FOR EACH ROW EXECUTE FUNCTION protect_published_agent_catalog_permissions()
    `);
    await queryInterface.sequelize.query(`
      CREATE FUNCTION protect_agent_catalog_events() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'Agent catalog events are immutable';
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryInterface.sequelize.query(`
      CREATE TRIGGER agent_catalog_events_immutable
      BEFORE UPDATE OR DELETE ON agent_catalog_events
      FOR EACH ROW EXECUTE FUNCTION protect_agent_catalog_events()
    `);
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.sequelize.query(
      'DROP TRIGGER IF EXISTS agent_catalog_events_immutable ON agent_catalog_events'
    );
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS protect_agent_catalog_events()');
    await queryInterface.sequelize.query(
      'DROP TRIGGER IF EXISTS agent_catalog_capability_permissions_immutable ON agent_catalog_capability_permissions'
    );
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS protect_published_agent_catalog_permissions()');
    await queryInterface.sequelize.query(
      'DROP TRIGGER IF EXISTS agent_catalog_capability_immutable ON agent_catalog_capabilities'
    );
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS protect_published_agent_catalog_capability()');
    await queryInterface.sequelize.query(
      'DROP TRIGGER IF EXISTS agent_catalog_version_immutable ON agent_catalog_versions'
    );
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS protect_published_agent_catalog_version()');
    await queryInterface.sequelize.query(
      'DROP TRIGGER IF EXISTS agent_catalog_definition_identity_immutable ON agent_catalog_definitions'
    );
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS protect_agent_catalog_definition_identity()');
    await queryInterface.dropTable('agent_catalog_events');
    await queryInterface.dropTable('agent_catalog_capability_permissions');
    await queryInterface.dropTable('agent_catalog_capabilities');
    await queryInterface.dropTable('agent_catalog_versions');
    await queryInterface.dropTable('agent_catalog_definitions');
  }
};
