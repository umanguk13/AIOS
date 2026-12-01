import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { KnowledgeMetadata, KnowledgeScope } from '../../services/rag/contracts/knowledge.contracts.js';

export class KnowledgeDocumentChunk extends Model<
InferAttributes<KnowledgeDocumentChunk>,
InferCreationAttributes<KnowledgeDocumentChunk>
> {
  declare id: string;
  declare logicalId: string;
  declare documentId: ForeignKey<string>;
  declare documentVersionId: ForeignKey<string>;
  declare ownerId: ForeignKey<string>;
  declare scope: KnowledgeScope;
  declare sequence: number;
  declare content: string;
  declare contentHash: string;
  declare charCount: number;
  declare tokenEstimate: number;
  declare contentType: string;
  declare metadata: KnowledgeMetadata;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof KnowledgeDocumentChunk {
    KnowledgeDocumentChunk.init({
      id: { type: DataTypes.UUID, primaryKey: true },
      logicalId: { type: DataTypes.STRING(64), allowNull: false, field: 'logical_id' },
      documentId: { type: DataTypes.UUID, allowNull: false, field: 'document_id' },
      documentVersionId: { type: DataTypes.UUID, allowNull: false, field: 'document_version_id' },
      ownerId: { type: DataTypes.UUID, allowNull: false, field: 'owner_id' },
      scope: { type: DataTypes.STRING(32), allowNull: false },
      sequence: { type: DataTypes.INTEGER, allowNull: false },
      content: { type: DataTypes.TEXT, allowNull: false },
      contentHash: { type: DataTypes.STRING(64), allowNull: false, field: 'content_hash' },
      charCount: { type: DataTypes.INTEGER, allowNull: false, field: 'char_count' },
      tokenEstimate: { type: DataTypes.INTEGER, allowNull: false, field: 'token_estimate' },
      contentType: { type: DataTypes.STRING(128), allowNull: false, field: 'content_type' },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE
    }, {
      sequelize,
      tableName: 'knowledge_document_chunks',
      modelName: 'KnowledgeDocumentChunk',
      underscored: true,
      indexes: [
        { name: 'knowledge_document_chunks_version_sequence_unique', fields: ['document_version_id', 'sequence'], unique: true },
        { name: 'knowledge_document_chunks_logical_id_unique', fields: ['logical_id'], unique: true },
        { name: 'knowledge_document_chunks_document_owner_idx', fields: ['document_id', 'owner_id'] }
      ]
    });
    return KnowledgeDocumentChunk;
  }
}
