import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export type MessageRole = 'system' | 'user' | 'assistant' | 'tool';

export class Message extends Model<InferAttributes<Message>, InferCreationAttributes<Message>> {
  declare id: CreationOptional<string>;
  declare conversationId: ForeignKey<string>;
  declare userId: ForeignKey<string> | null;
  declare requestId: string | null;
  declare role: MessageRole;
  declare content: string;
  declare metadata: CreationOptional<Record<string, unknown>>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof Message {
    Message.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true
        },
        conversationId: {
          type: DataTypes.UUID,
          allowNull: false,
          field: 'conversation_id'
        },
        userId: {
          type: DataTypes.UUID,
          allowNull: true,
          field: 'user_id'
        },
        requestId: {
          type: DataTypes.STRING(128),
          allowNull: true,
          field: 'request_id'
        },
        role: {
          type: DataTypes.STRING(32),
          allowNull: false,
          validate: { isIn: [['system', 'user', 'assistant', 'tool']] }
        },
        content: {
          type: DataTypes.TEXT,
          allowNull: false,
          validate: { notEmpty: true }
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
        tableName: 'messages',
        modelName: 'Message',
        underscored: true
      }
    );

    return Message;
  }
}
