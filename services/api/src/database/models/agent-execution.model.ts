import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AgentJsonValue } from '../../services/agents/agent.contract.js';
import type { AgentExecutionState } from '../../services/agent-execution/agent-execution.contract.js';

export class AgentExecutionModel extends Model<
InferAttributes<AgentExecutionModel>,
InferCreationAttributes<AgentExecutionModel>
> {
  declare executionId: CreationOptional<string>;
  declare requestId: string;
  declare executionRef: CreationOptional<string>;
  declare requesterPrincipalId: ForeignKey<string>;
  declare agentId: string;
  declare agentVersion: string;
  declare requestedCapability: string;
  declare status: AgentExecutionState;
  declare requestSchemaVersion: string;
  declare requestFingerprint: string;
  declare idempotencyKey: string;
  declare planId: string;
  declare planSnapshot: AgentJsonValue;
  declare executionBudget: number;
  declare executionUnitsConsumed: number;
  declare maxSteps: number;
  declare maxDurationMs: number;
  declare maxRetriesPerStep: number;
  declare maxInputBytes: number;
  declare maxOutputBytes: number;
  declare deadline: Date;
  declare startedAt: Date | null;
  declare completedAt: Date | null;
  declare errorCode: string | null;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AgentExecutionModel {
    AgentExecutionModel.init({
      executionId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, field: 'execution_id' },
      requestId: { type: DataTypes.STRING(128), allowNull: false, field: 'request_id' },
      executionRef: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, allowNull: false, unique: true, field: 'execution_ref' },
      requesterPrincipalId: { type: DataTypes.UUID, allowNull: false, field: 'requester_principal_id' },
      agentId: { type: DataTypes.STRING(128), allowNull: false, field: 'agent_id' },
      agentVersion: { type: DataTypes.STRING(32), allowNull: false, field: 'agent_version' },
      requestedCapability: { type: DataTypes.STRING(64), allowNull: false, field: 'requested_capability' },
      status: { type: DataTypes.STRING(32), allowNull: false },
      requestSchemaVersion: { type: DataTypes.STRING(16), allowNull: false, field: 'request_schema_version' },
      requestFingerprint: { type: DataTypes.STRING(64), allowNull: false, field: 'request_fingerprint' },
      idempotencyKey: { type: DataTypes.STRING(128), allowNull: false, field: 'idempotency_key' },
      planId: { type: DataTypes.STRING(128), allowNull: false, field: 'plan_id' },
      planSnapshot: { type: DataTypes.JSONB, allowNull: false, field: 'plan_snapshot' },
      executionBudget: { type: DataTypes.INTEGER, allowNull: false, field: 'execution_budget' },
      executionUnitsConsumed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'execution_units_consumed' },
      maxSteps: { type: DataTypes.INTEGER, allowNull: false, field: 'max_steps' },
      maxDurationMs: { type: DataTypes.INTEGER, allowNull: false, field: 'max_duration_ms' },
      maxRetriesPerStep: { type: DataTypes.INTEGER, allowNull: false, field: 'max_retries_per_step' },
      maxInputBytes: { type: DataTypes.INTEGER, allowNull: false, field: 'max_input_bytes' },
      maxOutputBytes: { type: DataTypes.INTEGER, allowNull: false, field: 'max_output_bytes' },
      deadline: { type: DataTypes.DATE, allowNull: false },
      startedAt: { type: DataTypes.DATE, allowNull: true, field: 'started_at' },
      completedAt: { type: DataTypes.DATE, allowNull: true, field: 'completed_at' },
      errorCode: { type: DataTypes.STRING(64), allowNull: true, field: 'error_code' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' }
    }, {
      sequelize,
      tableName: 'agent_executions',
      modelName: 'AgentExecution',
      underscored: true
    });
    return AgentExecutionModel;
  }
}
