import { DataTypes, literal, type QueryInterface } from 'sequelize';

const table = 'memories';
const ownershipConstraint = 'memories_scope_ownership_check';

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.addIndex('projects', ['id', 'owner_id'], {
      name: 'projects_id_owner_id_unique',
      unique: true
    });
    await queryInterface.addIndex('conversations', ['id', 'user_id'], {
      name: 'conversations_id_user_id_unique',
      unique: true
    });
    await queryInterface.createTable(table, {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      project_id: { type: DataTypes.UUID, allowNull: true },
      conversation_id: { type: DataTypes.UUID, allowNull: true },
      scope: { type: DataTypes.STRING(32), allowNull: false },
      type: { type: DataTypes.STRING(40), allowNull: false },
      key: { type: DataTypes.STRING(128), allowNull: false },
      value: { type: DataTypes.JSONB, allowNull: false },
      description: { type: DataTypes.STRING(2000), allowNull: true },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'ACTIVE' },
      source: { type: DataTypes.STRING(32), allowNull: false },
      confidence: { type: DataTypes.DOUBLE, allowNull: false, defaultValue: 1 },
      importance: { type: DataTypes.DOUBLE, allowNull: false, defaultValue: 0.5 },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      expires_at: { type: DataTypes.DATE, allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });

    await queryInterface.sequelize.query(
      'ALTER TABLE memories ADD CONSTRAINT memories_project_user_fkey FOREIGN KEY (project_id, user_id) REFERENCES projects (id, owner_id) ON UPDATE CASCADE ON DELETE RESTRICT'
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE memories ADD CONSTRAINT memories_conversation_user_fkey FOREIGN KEY (conversation_id, user_id) REFERENCES conversations (id, user_id) ON UPDATE CASCADE ON DELETE RESTRICT'
    );
    await queryInterface.sequelize.query(
      `ALTER TABLE memories ADD CONSTRAINT ${ownershipConstraint} CHECK ((scope = 'USER' AND project_id IS NULL AND conversation_id IS NULL) OR (scope = 'PROJECT' AND project_id IS NOT NULL AND conversation_id IS NULL) OR (scope = 'CONVERSATION' AND project_id IS NULL AND conversation_id IS NOT NULL))`
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE memories ADD CONSTRAINT memories_scope_check CHECK (scope IN ('USER','PROJECT','CONVERSATION'))"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE memories ADD CONSTRAINT memories_type_check CHECK (type IN ('USER_PREFERENCE','USER_FACT','PROJECT_FACT','PROJECT_PREFERENCE','TASK_CONTEXT','SYSTEM_CONTEXT'))"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE memories ADD CONSTRAINT memories_status_check CHECK (status IN ('ACTIVE','INACTIVE','ARCHIVED'))"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE memories ADD CONSTRAINT memories_source_check CHECK (source IN ('USER_EXPLICIT','SYSTEM_CREATED','ASSISTANT_SUGGESTED','IMPORTED'))"
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE memories ADD CONSTRAINT memories_confidence_check CHECK (confidence >= 0 AND confidence <= 1)'
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE memories ADD CONSTRAINT memories_importance_check CHECK (importance >= 0 AND importance <= 1)'
    );

    await queryInterface.addIndex(table, ['user_id', 'status', 'importance', 'updated_at', 'id'], {
      name: 'memories_user_status_importance_updated_idx'
    });
    await queryInterface.addIndex(table, ['user_id', 'project_id', 'status'], { name: 'memories_project_status_idx' });
    await queryInterface.addIndex(table, ['user_id', 'conversation_id', 'status'], { name: 'memories_conversation_status_idx' });
    await queryInterface.addIndex(table, ['expires_at'], { name: 'memories_expires_at_idx' });
    await queryInterface.addIndex(table, ['user_id', 'key'], {
      name: 'memories_active_user_key_unique',
      unique: true,
      where: literal("scope = 'USER' AND status = 'ACTIVE'")
    });
    await queryInterface.addIndex(table, ['user_id', 'project_id', 'key'], {
      name: 'memories_active_project_key_unique',
      unique: true,
      where: literal("scope = 'PROJECT' AND status = 'ACTIVE'")
    });
    await queryInterface.addIndex(table, ['user_id', 'conversation_id', 'key'], {
      name: 'memories_active_conversation_key_unique',
      unique: true,
      where: literal("scope = 'CONVERSATION' AND status = 'ACTIVE'")
    });
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.dropTable(table);
    await queryInterface.removeIndex('conversations', 'conversations_id_user_id_unique');
    await queryInterface.removeIndex('projects', 'projects_id_owner_id_unique');
  }
};
