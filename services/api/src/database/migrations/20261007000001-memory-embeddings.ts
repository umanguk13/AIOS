import { DataTypes, type QueryInterface } from 'sequelize';

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.addIndex('memories', ['id', 'user_id'], {
      name: 'memories_id_user_id_unique',
      unique: true
    });
    await queryInterface.createTable('memory_embeddings', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      memory_id: { type: DataTypes.UUID, allowNull: false },
      source_type: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'MEMORY' },
      source_id: { type: DataTypes.UUID, allowNull: false },
      provider: { type: DataTypes.STRING(64), allowNull: false },
      model: { type: DataTypes.STRING(128), allowNull: false },
      dimensions: { type: DataTypes.INTEGER, allowNull: false },
      vector: { type: DataTypes.JSONB, allowNull: false },
      content_hash: { type: DataTypes.STRING(64), allowNull: false },
      embedding_version: { type: DataTypes.STRING(32), allowNull: false },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE memory_embeddings ADD CONSTRAINT memory_embeddings_memory_user_fkey FOREIGN KEY (memory_id, user_id) REFERENCES memories (id, user_id) ON UPDATE CASCADE ON DELETE RESTRICT'
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE memory_embeddings ADD CONSTRAINT memory_embeddings_source_check CHECK (source_type = 'MEMORY' AND source_id = memory_id)"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE memory_embeddings ADD CONSTRAINT memory_embeddings_dimensions_check CHECK (dimensions BETWEEN 1 AND 8192 AND jsonb_typeof(vector) = 'array' AND jsonb_array_length(vector) = dimensions)"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE memory_embeddings ADD CONSTRAINT memory_embeddings_hash_check CHECK (content_hash ~ '^[0-9a-f]{64}$')"
    );
    await queryInterface.addIndex('memory_embeddings', ['user_id', 'memory_id'], {
      name: 'memory_embeddings_user_memory_idx'
    });
    await queryInterface.addIndex(
      'memory_embeddings',
      ['memory_id', 'provider', 'model', 'embedding_version', 'dimensions', 'content_hash'],
      { name: 'memory_embeddings_content_unique', unique: true }
    );
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.dropTable('memory_embeddings');
    await queryInterface.removeIndex('memories', 'memories_id_user_id_unique');
  }
};
