import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export class AgentExecutionEventModel extends Model<
InferAttributes<AgentExecutionEventModel>,
InferCreationAttributes<AgentExecutionEventModel>
> {
  declare eventId: CreationOptional<string>;
  declare executionId: ForeignKey<string>;
  declare stepId: string | null;
  declare eventType: 'EXECUTION_TRANSITION' | 'STEP_TRANSITION' | 'APPROVAL_REQUESTED' | 'RECOVERY';
  declare previousState: string | null;
  declare nextState: string | null;
  declare reasonCode: string;
  declare correlationId: string;
  declare occurredAt: CreationOptional<Date>;
  declare readonly createdAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AgentExecutionEventModel {
    AgentExecutionEventModel.init({
      eventId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, field: 'event_id' },
      executionId: { type: DataTypes.UUID, allowNull: false, field: 'execution_id' },
      stepId: { type: DataTypes.STRING(128), allowNull: true, field: 'step_id' },
      eventType: { type: DataTypes.STRING(32), allowNull: false, field: 'event_type' },
      previousState: { type: DataTypes.STRING(32), allowNull: true, field: 'previous_state' },
      nextState: { type: DataTypes.STRING(32), allowNull: true, field: 'next_state' },
      reasonCode: { type: DataTypes.STRING(64), allowNull: false, field: 'reason_code' },
      correlationId: { type: DataTypes.STRING(128), allowNull: false, field: 'correlation_id' },
      occurredAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'occurred_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' }
    }, {
      sequelize,
      tableName: 'agent_execution_events',
      modelName: 'AgentExecutionEvent',
      underscored: true,
      updatedAt: false
    });
    return AgentExecutionEventModel;
  }
}
