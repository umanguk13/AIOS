import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AgentExecutionStepState } from '../../services/agent-execution/agent-execution.contract.js';

export class AgentExecutionStepModel extends Model<
InferAttributes<AgentExecutionStepModel>,
InferCreationAttributes<AgentExecutionStepModel>
> {
  declare executionStepId: CreationOptional<string>;
  declare executionId: ForeignKey<string>;
  declare stepId: string;
  declare agentId: string;
  declare agentVersion: string;
  declare capabilityId: string;
  declare stepType: 'AGENT_CAPABILITY';
  declare inputRef: CreationOptional<string>;
  declare outputRef: string | null;
  declare status: AgentExecutionStepState;
  declare startedAt: Date | null;
  declare completedAt: Date | null;
  declare durationMs: number | null;
  declare retryCount: number;
  declare outputBytes: number;
  declare authorizationDecisionRef: string | null;
  declare errorCode: string | null;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AgentExecutionStepModel {
    AgentExecutionStepModel.init({
      executionStepId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, field: 'execution_step_id' },
      executionId: { type: DataTypes.UUID, allowNull: false, field: 'execution_id' },
      stepId: { type: DataTypes.STRING(128), allowNull: false, field: 'step_id' },
      agentId: { type: DataTypes.STRING(128), allowNull: false, field: 'agent_id' },
      agentVersion: { type: DataTypes.STRING(32), allowNull: false, field: 'agent_version' },
      capabilityId: { type: DataTypes.STRING(64), allowNull: false, field: 'capability_id' },
      stepType: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'AGENT_CAPABILITY', field: 'step_type' },
      inputRef: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, allowNull: false, field: 'input_ref' },
      outputRef: { type: DataTypes.UUID, allowNull: true, field: 'output_ref' },
      status: { type: DataTypes.STRING(32), allowNull: false },
      startedAt: { type: DataTypes.DATE, allowNull: true, field: 'started_at' },
      completedAt: { type: DataTypes.DATE, allowNull: true, field: 'completed_at' },
      durationMs: { type: DataTypes.INTEGER, allowNull: true, field: 'duration_ms' },
      retryCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'retry_count' },
      outputBytes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'output_bytes' },
      authorizationDecisionRef: { type: DataTypes.UUID, allowNull: true, field: 'authorization_decision_ref' },
      errorCode: { type: DataTypes.STRING(64), allowNull: true, field: 'error_code' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' }
    }, {
      sequelize,
      tableName: 'agent_execution_steps',
      modelName: 'AgentExecutionStep',
      underscored: true,
      indexes: [{ unique: true, fields: ['execution_id', 'step_id'] }]
    });
    return AgentExecutionStepModel;
  }
}
