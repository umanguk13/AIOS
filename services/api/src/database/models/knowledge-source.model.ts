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

export type KnowledgeSourceStatus = 'ACTIVE' | 'DISABLED' | 'ARCHIVED';

export class KnowledgeSourceModel extends Model<
InferAttributes<KnowledgeSourceModel>,
InferCreationAttributes<KnowledgeSourceModel>
> {
  declare id: CreationOptional<string>;
  declare ownerId: ForeignKey<string>;
  declare projectId: ForeignKey<string> | null;
  declare conversationId: ForeignKey<string> | null;
  declare scope: KnowledgeScope;
  declare name: string;
  declare description: string | null;
  declare sourceType: 'UPLOAD';
  declare status: CreationOptional<KnowledgeSourceStatus>;
  declare metadata: CreationOptional<KnowledgeMetadata>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof KnowledgeSourceModel {
    KnowledgeSourceModel.init({
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      ownerId: { type: DataTypes.UUID, allowNull: false, field: 'owner_id' },
      projectId: { type: DataTypes.UUID, allowNull: true, field: 'project_id' },
      conversationId: { type: DataTypes.UUID, allowNull: true, field: 'conversation_id' },
      scope: { type: DataTypes.STRING(32), allowNull: false },
      name: { type: DataTypes.STRING(200), allowNull: false },
      description: { type: DataTypes.STRING(2000), allowNull: true },
      sourceType: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'UPLOAD' as const, field: 'source_type' },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'ACTIVE' },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE
    }, {
      sequelize,
      tableName: 'knowledge_sources',
      modelName: 'KnowledgeSource',
      underscored: true,
      validate: {
        validScopeOwnership() {
          const valid = this.scope === 'USER'
            ? this.projectId === null && this.conversationId === null
            : this.scope === 'PROJECT'
              ? this.projectId !== null && this.conversationId === null
              : this.scope === 'CONVERSATION' && this.projectId === null && this.conversationId !== null;
          if (!valid) throw new Error('Knowledge source scope ownership fields are inconsistent.');
        }
      }
    });
    return KnowledgeSourceModel;
  }
}
