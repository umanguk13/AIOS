import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export type ConversationStatus = 'active' | 'archived';

export class Conversation extends Model<InferAttributes<Conversation>, InferCreationAttributes<Conversation>> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<string>;
  declare projectId: ForeignKey<string> | null;
  declare title: string | null;
  declare status: CreationOptional<ConversationStatus>;
  declare metadata: CreationOptional<Record<string, unknown>>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof Conversation {
    Conversation.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true
        },
        userId: {
          type: DataTypes.UUID,
          allowNull: false,
          field: 'user_id'
        },
        projectId: {
          type: DataTypes.UUID,
          allowNull: true,
          field: 'project_id'
        },
        title: {
          type: DataTypes.STRING(300),
          allowNull: true
        },
        status: {
          type: DataTypes.STRING(32),
          allowNull: false,
          defaultValue: 'active',
          validate: { isIn: [['active', 'archived']] }
        },
        metadata: {
          type: DataTypes.JSONB,
          allowNull: false,
          defaultValue: {}
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE
      },
      {
        sequelize,
        tableName: 'conversations',
        modelName: 'Conversation',
        underscored: true
      }
    );

    return Conversation;
  }
}
