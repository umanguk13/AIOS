import { DataTypes, type QueryInterface } from 'sequelize';

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.addColumn('knowledge_documents', 'processed_at', {
      type: DataTypes.DATE,
      allowNull: true
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_documents DROP CONSTRAINT knowledge_documents_status_check'
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_documents ADD CONSTRAINT knowledge_documents_status_check CHECK (status IN ('PENDING','PROCESSING','READY','PROCESSED','FAILED','ARCHIVED','DELETED'))"
    );
    await queryInterface.addIndex('knowledge_documents', ['id', 'owner_id', 'scope'], {
      name: 'knowledge_documents_id_owner_scope_unique',
      unique: true
    });
    await queryInterface.addIndex('knowledge_document_versions', ['id', 'document_id', 'owner_id'], {
      name: 'knowledge_document_versions_id_document_owner_unique',
      unique: true
    });
    await queryInterface.createTable('knowledge_document_chunks', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      logical_id: { type: DataTypes.STRING(64), allowNull: false },
      document_id: { type: DataTypes.UUID, allowNull: false },
      document_version_id: { type: DataTypes.UUID, allowNull: false },
      owner_id: { type: DataTypes.UUID, allowNull: false },
      scope: { type: DataTypes.STRING(32), allowNull: false },
      sequence: { type: DataTypes.INTEGER, allowNull: false },
      content: { type: DataTypes.TEXT, allowNull: false },
      content_hash: { type: DataTypes.STRING(64), allowNull: false },
      char_count: { type: DataTypes.INTEGER, allowNull: false },
      token_estimate: { type: DataTypes.INTEGER, allowNull: false },
      content_type: { type: DataTypes.STRING(128), allowNull: false },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_document_chunks ADD CONSTRAINT knowledge_document_chunks_document_owner_scope_fkey FOREIGN KEY (document_id, owner_id, scope) REFERENCES knowledge_documents (id, owner_id, scope) ON UPDATE CASCADE ON DELETE RESTRICT'
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_document_chunks ADD CONSTRAINT knowledge_document_chunks_version_document_owner_fkey FOREIGN KEY (document_version_id, document_id, owner_id) REFERENCES knowledge_document_versions (id, document_id, owner_id) ON UPDATE CASCADE ON DELETE RESTRICT'
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_document_chunks ADD CONSTRAINT knowledge_document_chunks_scope_check CHECK (scope IN ('USER','PROJECT','CONVERSATION'))"
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_document_chunks ADD CONSTRAINT knowledge_document_chunks_sequence_check CHECK (sequence > 0)'
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_document_chunks ADD CONSTRAINT knowledge_document_chunks_content_check CHECK (char_count > 0 AND char_count <= 20000 AND char_length(content) = char_count)'
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_document_chunks ADD CONSTRAINT knowledge_document_chunks_hash_check CHECK (content_hash ~ '^[0-9a-f]{64}$')"
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE knowledge_document_chunks ADD CONSTRAINT knowledge_document_chunks_token_check CHECK (token_estimate >= 0)'
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_document_chunks ADD CONSTRAINT knowledge_document_chunks_metadata_check CHECK (jsonb_typeof(metadata) = 'object' AND octet_length(metadata::text) <= 65536)"
    );
    await queryInterface.addIndex('knowledge_document_chunks', ['document_version_id', 'sequence'], {
      name: 'knowledge_document_chunks_version_sequence_unique',
      unique: true
    });
    await queryInterface.addIndex('knowledge_document_chunks', ['logical_id'], {
      name: 'knowledge_document_chunks_logical_id_unique',
      unique: true
    });
    await queryInterface.addIndex('knowledge_document_chunks', ['document_id', 'owner_id'], {
      name: 'knowledge_document_chunks_document_owner_idx'
    });
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.dropTable('knowledge_document_chunks');
    await queryInterface.removeIndex('knowledge_document_versions', 'knowledge_document_versions_id_document_owner_unique');
    await queryInterface.removeIndex('knowledge_documents', 'knowledge_documents_id_owner_scope_unique');
    await queryInterface.sequelize.query('ALTER TABLE knowledge_documents DROP CONSTRAINT knowledge_documents_status_check');
    await queryInterface.sequelize.query(
      "ALTER TABLE knowledge_documents ADD CONSTRAINT knowledge_documents_status_check CHECK (status IN ('PENDING','PROCESSING','READY','FAILED','ARCHIVED','DELETED'))"
    );
    await queryInterface.removeColumn('knowledge_documents', 'processed_at');
  }
};
