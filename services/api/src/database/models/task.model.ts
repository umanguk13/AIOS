import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export class Task extends Model<InferAttributes<Task>, InferCreationAttributes<Task>> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<string>;
  declare projectId: ForeignKey<string> | null;
  declare conversationId: ForeignKey<string> | null;
  declare type: string;
  declare status: CreationOptional<TaskStatus>;
  declare title: string;
  declare description: string | null;
  declare input: CreationOptional<Record<string, unknown>>;
  declare output: Record<string, unknown> | null;
  declare error: string | null;
  declare startedAt: Date | null;
  declare completedAt: Date | null;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof Task {
    Task.init(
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
        conversationId: {
          type: DataTypes.UUID,
          allowNull: true,
          field: 'conversation_id'
        },
        type: {
          type: DataTypes.STRING(64),
          allowNull: false
        },
        status: {
          type: DataTypes.STRING(32),
          allowNull: false,
          defaultValue: 'pending',
          validate: { isIn: [['pending', 'running', 'completed', 'failed', 'cancelled']] }
        },
        title: {
          type: DataTypes.STRING(300),
          allowNull: false,
          validate: { notEmpty: true }
        },
        description: {
          type: DataTypes.TEXT,
          allowNull: true
        },
        input: {
          type: DataTypes.JSONB,
          allowNull: false,
          defaultValue: {}
        },
        output: {
          type: DataTypes.JSONB,
          allowNull: true
        },
        error: {
          type: DataTypes.TEXT,
          allowNull: true
        },
        startedAt: {
          type: DataTypes.DATE,
          allowNull: true,
          field: 'started_at'
        },
        completedAt: {
          type: DataTypes.DATE,
          allowNull: true,
          field: 'completed_at'
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE
      },
      {
        sequelize,
        tableName: 'tasks',
        modelName: 'Task',
        underscored: true
      }
    );

    return Task;
  }
}
