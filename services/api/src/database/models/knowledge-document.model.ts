import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { KnowledgeScope, KnowledgeDocumentStatus } from '../../services/rag/contracts/knowledge.contracts.js';

export class KnowledgeDocumentModel extends Model<
InferAttributes<KnowledgeDocumentModel>,
InferCreationAttributes<KnowledgeDocumentModel>
> {
  declare id: CreationOptional<string>;
  declare sourceId: ForeignKey<string>;
  declare ownerId: ForeignKey<string>;
  declare scope: KnowledgeScope;
  declare title: string;
  declare contentType: string;
  declare status: KnowledgeDocumentStatus;
  declare currentVersion: number;
  declare contentHash: string;
  declare processedAt: Date | null;
  declare metadata: CreationOptional<Record<string, unknown>>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof KnowledgeDocumentModel {
    KnowledgeDocumentModel.init({
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      sourceId: { type: DataTypes.UUID, allowNull: false, field: 'source_id' },
      ownerId: { type: DataTypes.UUID, allowNull: false, field: 'owner_id' },
      scope: { type: DataTypes.STRING(32), allowNull: false },
      title: { type: DataTypes.STRING(500), allowNull: false },
      contentType: { type: DataTypes.STRING(128), allowNull: false, field: 'content_type' },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'PENDING' },
      currentVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, field: 'current_version' },
      contentHash: { type: DataTypes.STRING(64), allowNull: false, field: 'content_hash' },
      processedAt: { type: DataTypes.DATE, allowNull: true, field: 'processed_at' },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE
    }, {
      sequelize,
      tableName: 'knowledge_documents',
      modelName: 'KnowledgeDocument',
      underscored: true,
      indexes: [
        { name: 'knowledge_documents_owner_status_idx', fields: ['owner_id', 'status'] },
        { name: 'knowledge_documents_source_idx', fields: ['source_id'] },
        { name: 'knowledge_documents_scope_owner_idx', fields: ['scope', 'owner_id'] }
      ]
    });
    return KnowledgeDocumentModel;
  }
}
