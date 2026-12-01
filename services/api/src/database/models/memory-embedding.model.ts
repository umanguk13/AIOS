import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export class MemoryEmbedding extends Model<InferAttributes<MemoryEmbedding>, InferCreationAttributes<MemoryEmbedding>> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<string>;
  declare memoryId: ForeignKey<string>;
  declare sourceType: 'MEMORY';
  declare sourceId: string;
  declare provider: string;
  declare model: string;
  declare dimensions: number;
  declare vector: number[];
  declare contentHash: string;
  declare embeddingVersion: string;
  declare metadata: CreationOptional<Record<string, string | number | boolean>>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof MemoryEmbedding {
    MemoryEmbedding.init({
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
      },
      userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
      memoryId: { type: DataTypes.UUID, allowNull: false, field: 'memory_id' },
      sourceType: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'MEMORY' },
      sourceId: { type: DataTypes.UUID, allowNull: false, field: 'source_id' },
      provider: { type: DataTypes.STRING(64), allowNull: false },
      model: { type: DataTypes.STRING(128), allowNull: false },
      dimensions: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1, max: 8192 } },
      vector: {
        type: DataTypes.JSONB,
        allowNull: false,
        validate: {
          validVector(value: number[]) {
            if (!Array.isArray(value) || value.length < 1 || value.length > 8192
              || value.some((entry) => typeof entry !== 'number' || !Number.isFinite(entry))) {
              throw new Error('embedding vector must contain finite numeric values.');
            }
          }
        }
      },
      contentHash: { type: DataTypes.STRING(64), allowNull: false },
      embeddingVersion: { type: DataTypes.STRING(32), allowNull: false },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE
    }, {
      sequelize,
      tableName: 'memory_embeddings',
      modelName: 'MemoryEmbedding',
      underscored: true,
      validate: {
        vectorDimensionsMatch() {
          if (Array.isArray(this.vector) && this.vector.length !== this.dimensions) {
            throw new Error('embedding vector length must match dimensions.');
          }
        },
        sourceMatchesMemory() {
          if (this.sourceType !== 'MEMORY' || this.sourceId !== this.memoryId) {
            throw new Error('memory embedding source must match its memory.');
          }
        }
      },
      indexes: [
        { name: 'memory_embeddings_user_memory_idx', fields: ['user_id', 'memory_id'] },
        {
          name: 'memory_embeddings_content_unique',
          unique: true,
          fields: ['memory_id', 'provider', 'model', 'embedding_version', 'dimensions', 'content_hash']
        }
      ]
    });
    return MemoryEmbedding;
  }
}
