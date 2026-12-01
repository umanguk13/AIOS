import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { KnowledgeDocumentVersionStatus } from '../../services/rag/contracts/knowledge.contracts.js';

export class KnowledgeDocumentVersionModel extends Model<
InferAttributes<KnowledgeDocumentVersionModel>,
InferCreationAttributes<KnowledgeDocumentVersionModel>
> {
  declare id: CreationOptional<string>;
  declare documentId: ForeignKey<string>;
  declare ownerId: ForeignKey<string>;
  declare version: number;
  declare contentHash: string;
  declare contentSizeBytes: number;
  declare contentType: string;
  declare storageReference: string;
  declare status: KnowledgeDocumentVersionStatus;
  declare metadata: CreationOptional<Record<string, unknown>>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof KnowledgeDocumentVersionModel {
    KnowledgeDocumentVersionModel.init({
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      documentId: { type: DataTypes.UUID, allowNull: false, field: 'document_id' },
      ownerId: { type: DataTypes.UUID, allowNull: false, field: 'owner_id' },
      version: { type: DataTypes.INTEGER, allowNull: false },
      contentHash: { type: DataTypes.STRING(64), allowNull: false, field: 'content_hash' },
      contentSizeBytes: { type: DataTypes.INTEGER, allowNull: false, field: 'content_size_bytes' },
      contentType: { type: DataTypes.STRING(128), allowNull: false, field: 'content_type' },
      storageReference: { type: DataTypes.STRING(36), allowNull: false, field: 'storage_reference' },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'PENDING' },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE
    }, {
      sequelize,
      tableName: 'knowledge_document_versions',
      modelName: 'KnowledgeDocumentVersion',
      underscored: true,
      indexes: [
        { name: 'knowledge_document_versions_document_version_unique', fields: ['document_id', 'version'], unique: true },
        { name: 'knowledge_document_versions_document_hash_unique', fields: ['document_id', 'content_hash'], unique: true },
        { name: 'knowledge_document_versions_status_idx', fields: ['status'] },
        { name: 'knowledge_document_versions_content_hash_idx', fields: ['content_hash'] }
      ]
    });
    return KnowledgeDocumentVersionModel;
  }
}
