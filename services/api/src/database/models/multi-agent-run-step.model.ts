import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { MultiAgentStepState } from '../../services/multi-agent-execution/multi-agent-execution.contract.js';

export class MultiAgentRunStepModel extends Model<
InferAttributes<MultiAgentRunStepModel>,
InferCreationAttributes<MultiAgentRunStepModel>
> {
  declare runStepId: CreationOptional<string>;
  declare runId: ForeignKey<string>;
  declare stepId: string;
  declare stepIndex: number;
  declare agentId: string;
  declare agentVersion: string;
  declare capabilityId: string;
  declare dependsOn: string[];
  declare status: MultiAgentStepState;
  declare invocationReference: string | null;
  declare outputReference: string | null;
  declare authorizationDecisionReference: string | null;
  declare inputBytes: number;
  declare outputBytes: number;
  declare startedAt: Date | null;
  declare completedAt: Date | null;
  declare errorCode: string | null;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof MultiAgentRunStepModel {
    MultiAgentRunStepModel.init({
      runStepId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, field: 'run_step_id' },
      runId: { type: DataTypes.UUID, allowNull: false, field: 'run_id' },
      stepId: { type: DataTypes.STRING(128), allowNull: false, field: 'step_id' },
      stepIndex: { type: DataTypes.INTEGER, allowNull: false, field: 'step_index' },
      agentId: { type: DataTypes.STRING(128), allowNull: false, field: 'agent_id' },
      agentVersion: { type: DataTypes.STRING(32), allowNull: false, field: 'agent_version' },
      capabilityId: { type: DataTypes.STRING(64), allowNull: false, field: 'capability_id' },
      dependsOn: { type: DataTypes.JSONB, allowNull: false, field: 'depends_on' },
      status: { type: DataTypes.STRING(32), allowNull: false },
      invocationReference: { type: DataTypes.UUID, allowNull: true, field: 'invocation_reference' },
      outputReference: { type: DataTypes.UUID, allowNull: true, field: 'output_reference' },
      authorizationDecisionReference: { type: DataTypes.UUID, allowNull: true, field: 'authorization_decision_reference' },
      inputBytes: { type: DataTypes.INTEGER, allowNull: false, field: 'input_bytes' },
      outputBytes: { type: DataTypes.INTEGER, allowNull: false, field: 'output_bytes' },
      startedAt: { type: DataTypes.DATE, allowNull: true, field: 'started_at' },
      completedAt: { type: DataTypes.DATE, allowNull: true, field: 'completed_at' },
      errorCode: { type: DataTypes.STRING(64), allowNull: true, field: 'error_code' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' }
    }, {
      sequelize,
      tableName: 'multi_agent_run_steps',
      modelName: 'MultiAgentRunStep',
      underscored: true,
      indexes: [
        { unique: true, fields: ['run_id', 'step_id'] },
        { unique: true, fields: ['run_id', 'step_index'] },
        { fields: ['run_id', 'status'] }
      ]
    });
    return MultiAgentRunStepModel;
  }
}
