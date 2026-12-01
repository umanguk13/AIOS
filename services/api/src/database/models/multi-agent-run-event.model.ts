import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export type MultiAgentRunEventType = 'RUN_TRANSITION' | 'STEP_TRANSITION' | 'CANCEL_REQUESTED' | 'RECOVERY';

export class MultiAgentRunEventModel extends Model<
InferAttributes<MultiAgentRunEventModel>,
InferCreationAttributes<MultiAgentRunEventModel>
> {
  declare eventId: CreationOptional<string>;
  declare runId: ForeignKey<string>;
  declare stepId: string | null;
  declare eventType: MultiAgentRunEventType;
  declare previousState: string | null;
  declare nextState: string | null;
  declare reasonCode: string;
  declare correlationId: string;
  declare occurredAt: CreationOptional<Date>;
  declare readonly createdAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof MultiAgentRunEventModel {
    MultiAgentRunEventModel.init({
      eventId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, field: 'event_id' },
      runId: { type: DataTypes.UUID, allowNull: false, field: 'run_id' },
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
      tableName: 'multi_agent_run_events',
      modelName: 'MultiAgentRunEvent',
      underscored: true,
      updatedAt: false,
      indexes: [{ fields: ['run_id', 'occurred_at'] }]
    });
    return MultiAgentRunEventModel;
  }
}
