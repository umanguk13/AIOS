import { DataTypes, type QueryInterface } from 'sequelize';

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.createTable('knowledge_sources', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      owner_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      project_id: { type: DataTypes.UUID, allowNull: true },
      conversation_id: { type: DataTypes.UUID, allowNull: true },
      scope: { type: DataTypes.STRING(32), allowNull: false },
      name: { type: DataTypes.STRING(200), allowNull: false },
      description: { type: DataTypes.STRING(2000), allowNull: true },
      source_type: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'UPLOAD' },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'ACTIVE' },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_sources ADD CONSTRAINT knowledge_sources_project_owner_fkey FOREIGN KEY (project_id, owner_id) REFERENCES projects (id, owner_id) ON UPDATE CASCADE ON DELETE RESTRICT'
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_sources ADD CONSTRAINT knowledge_sources_conversation_owner_fkey FOREIGN KEY (conversation_id, owner_id) REFERENCES conversations (id, user_id) ON UPDATE CASCADE ON DELETE RESTRICT'
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_sources ADD CONSTRAINT knowledge_sources_scope_check CHECK (scope IN ('USER','PROJECT','CONVERSATION'))"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_sources ADD CONSTRAINT knowledge_sources_scope_ownership_check CHECK ((scope = 'USER' AND project_id IS NULL AND conversation_id IS NULL) OR (scope = 'PROJECT' AND project_id IS NOT NULL AND conversation_id IS NULL) OR (scope = 'CONVERSATION' AND project_id IS NULL AND conversation_id IS NOT NULL))"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_sources ADD CONSTRAINT knowledge_sources_type_check CHECK (source_type = 'UPLOAD')"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_sources ADD CONSTRAINT knowledge_sources_status_check CHECK (status IN ('ACTIVE','DISABLED','ARCHIVED'))"
    );
    await queryInterface.addIndex('knowledge_sources', ['id', 'owner_id', 'scope'], {
      name: 'knowledge_sources_id_owner_scope_unique',
      unique: true
    });
    await queryInterface.addIndex('knowledge_sources', ['owner_id', 'scope'], { name: 'knowledge_sources_owner_scope_idx' });
    await queryInterface.addIndex('knowledge_sources', ['project_id'], { name: 'knowledge_sources_project_idx' });
    await queryInterface.addIndex('knowledge_sources', ['conversation_id'], { name: 'knowledge_sources_conversation_idx' });

    await queryInterface.createTable('knowledge_documents', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      source_id: { type: DataTypes.UUID, allowNull: false },
      owner_id: { type: DataTypes.UUID, allowNull: false },
      scope: { type: DataTypes.STRING(32), allowNull: false },
      title: { type: DataTypes.STRING(500), allowNull: false },
      content_type: { type: DataTypes.STRING(128), allowNull: false },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'PENDING' },
      current_version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      content_hash: { type: DataTypes.STRING(64), allowNull: false },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_documents ADD CONSTRAINT knowledge_documents_source_owner_fkey FOREIGN KEY (source_id, owner_id, scope) REFERENCES knowledge_sources (id, owner_id, scope) ON UPDATE CASCADE ON DELETE RESTRICT'
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_documents ADD CONSTRAINT knowledge_documents_scope_check CHECK (scope IN ('USER','PROJECT','CONVERSATION'))"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_documents ADD CONSTRAINT knowledge_documents_version_check CHECK (current_version > 0)"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_documents ADD CONSTRAINT knowledge_documents_hash_check CHECK (content_hash ~ '^[0-9a-f]{64}$')"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_documents ADD CONSTRAINT knowledge_documents_status_check CHECK (status IN ('PENDING','PROCESSING','READY','FAILED','ARCHIVED','DELETED'))"
    );
    await queryInterface.addIndex('knowledge_documents', ['id', 'owner_id'], {
      name: 'knowledge_documents_id_owner_unique',
      unique: true
    });
    await queryInterface.addIndex('knowledge_documents', ['owner_id', 'status'], { name: 'knowledge_documents_owner_status_idx' });
    await queryInterface.addIndex('knowledge_documents', ['source_id'], { name: 'knowledge_documents_source_idx' });
    await queryInterface.addIndex('knowledge_documents', ['scope', 'owner_id'], { name: 'knowledge_documents_scope_owner_idx' });
    await queryInterface.addIndex('knowledge_documents', ['id', 'owner_id', 'current_version'], {
      name: 'knowledge_documents_current_version_key_unique',
      unique: true
    });

    await queryInterface.createTable('knowledge_document_versions', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      document_id: { type: DataTypes.UUID, allowNull: false },
      owner_id: { type: DataTypes.UUID, allowNull: false },
      version: { type: DataTypes.INTEGER, allowNull: false },
      content_hash: { type: DataTypes.STRING(64), allowNull: false },
      content_size_bytes: { type: DataTypes.INTEGER, allowNull: false },
      content_type: { type: DataTypes.STRING(128), allowNull: false },
      storage_reference: { type: DataTypes.STRING(36), allowNull: false },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'PENDING' },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_document_versions ADD CONSTRAINT knowledge_document_versions_document_owner_fkey FOREIGN KEY (document_id, owner_id) REFERENCES knowledge_documents (id, owner_id) ON UPDATE CASCADE ON DELETE RESTRICT'
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_document_versions ADD CONSTRAINT knowledge_document_versions_version_check CHECK (version > 0)"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_document_versions ADD CONSTRAINT knowledge_document_versions_size_check CHECK (content_size_bytes > 0)"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_document_versions ADD CONSTRAINT knowledge_document_versions_hash_check CHECK (content_hash ~ '^[0-9a-f]{64}$')"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_document_versions ADD CONSTRAINT knowledge_document_versions_status_check CHECK (status IN ('PENDING','PROCESSING','READY','FAILED','ARCHIVED','DELETED'))"
    );
    await queryInterface.addIndex('knowledge_document_versions', ['document_id', 'version'], {
      name: 'knowledge_document_versions_document_version_unique',
      unique: true
    });
    await queryInterface.addIndex('knowledge_document_versions', ['document_id', 'content_hash'], {
      name: 'knowledge_document_versions_document_hash_unique',
      unique: true
    });
    await queryInterface.addIndex('knowledge_document_versions', ['status'], { name: 'knowledge_document_versions_status_idx' });
    await queryInterface.addIndex('knowledge_document_versions', ['content_hash'], { name: 'knowledge_document_versions_content_hash_idx' });
    await queryInterface.addIndex('knowledge_document_versions', ['document_id', 'owner_id', 'version'], {
      name: 'knowledge_document_versions_document_owner_version_unique',
      unique: true
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_documents ADD CONSTRAINT knowledge_documents_current_version_fkey FOREIGN KEY (id, owner_id, current_version) REFERENCES knowledge_document_versions (document_id, owner_id, version) DEFERRABLE INITIALLY DEFERRED'
    );
    await queryInterface.sequelize.query(`
      CREATE FUNCTION prevent_knowledge_version_content_mutation() RETURNS trigger AS $$
      BEGIN
        IF OLD.status = 'READY' AND (
          NEW.document_id IS DISTINCT FROM OLD.document_id OR
          NEW.version IS DISTINCT FROM OLD.version OR
          NEW.content_hash IS DISTINCT FROM OLD.content_hash OR
          NEW.content_size_bytes IS DISTINCT FROM OLD.content_size_bytes OR
          NEW.content_type IS DISTINCT FROM OLD.content_type OR
          NEW.storage_reference IS DISTINCT FROM OLD.storage_reference
        ) THEN
          RAISE EXCEPTION 'Ready knowledge document version content is immutable';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryInterface.sequelize.query(`
      CREATE TRIGGER knowledge_document_versions_immutable
      BEFORE UPDATE ON knowledge_document_versions
      FOR EACH ROW EXECUTE FUNCTION prevent_knowledge_version_content_mutation()
    `);
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.sequelize.query('DROP TRIGGER IF EXISTS knowledge_document_versions_immutable ON knowledge_document_versions');
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS prevent_knowledge_version_content_mutation()');
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_documents DROP CONSTRAINT IF EXISTS knowledge_documents_current_version_fkey'
    );
    await queryInterface.dropTable('knowledge_document_versions');
    await queryInterface.dropTable('knowledge_documents');
    await queryInterface.dropTable('knowledge_sources');
  }
};
