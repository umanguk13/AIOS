import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { MultiAgentRunState } from '../../services/multi-agent-execution/multi-agent-execution.contract.js';

export class MultiAgentRunModel extends Model<
InferAttributes<MultiAgentRunModel>,
InferCreationAttributes<MultiAgentRunModel>
> {
  declare runId: string;
  declare requesterPrincipalId: ForeignKey<string>;
  declare requestId: string;
  declare planId: string;
  declare planVersion: string;
  declare requestSchemaVersion: string;
  declare requestFingerprint: string;
  declare idempotencyKey: string;
  declare status: MultiAgentRunState;
  declare deadline: Date;
  declare maxSteps: number;
  declare maxDurationMs: number;
  declare maxInputBytes: number;
  declare maxOutputBytes: number;
  declare inputBytesConsumed: number;
  declare outputBytesConsumed: number;
  declare startedAt: Date | null;
  declare completedAt: Date | null;
  declare errorCode: string | null;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof MultiAgentRunModel {
    MultiAgentRunModel.init({
      runId: { type: DataTypes.UUID, primaryKey: true, field: 'run_id' },
      requesterPrincipalId: { type: DataTypes.UUID, allowNull: false, field: 'requester_principal_id' },
      requestId: { type: DataTypes.STRING(128), allowNull: false, field: 'request_id' },
      planId: { type: DataTypes.STRING(128), allowNull: false, field: 'plan_id' },
      planVersion: { type: DataTypes.STRING(16), allowNull: false, field: 'plan_version' },
      requestSchemaVersion: { type: DataTypes.STRING(16), allowNull: false, field: 'request_schema_version' },
      requestFingerprint: { type: DataTypes.STRING(64), allowNull: false, field: 'request_fingerprint' },
      idempotencyKey: { type: DataTypes.STRING(128), allowNull: false, field: 'idempotency_key' },
      status: { type: DataTypes.STRING(32), allowNull: false },
      deadline: { type: DataTypes.DATE, allowNull: false },
      maxSteps: { type: DataTypes.INTEGER, allowNull: false, field: 'max_steps' },
      maxDurationMs: { type: DataTypes.INTEGER, allowNull: false, field: 'max_duration_ms' },
      maxInputBytes: { type: DataTypes.INTEGER, allowNull: false, field: 'max_input_bytes' },
      maxOutputBytes: { type: DataTypes.INTEGER, allowNull: false, field: 'max_output_bytes' },
      inputBytesConsumed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'input_bytes_consumed' },
      outputBytesConsumed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'output_bytes_consumed' },
      startedAt: { type: DataTypes.DATE, allowNull: true, field: 'started_at' },
      completedAt: { type: DataTypes.DATE, allowNull: true, field: 'completed_at' },
      errorCode: { type: DataTypes.STRING(64), allowNull: true, field: 'error_code' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' }
    }, {
      sequelize,
      tableName: 'multi_agent_runs',
      modelName: 'MultiAgentRun',
      underscored: true,
      indexes: [
        { unique: true, fields: ['requester_principal_id', 'idempotency_key'] },
        { fields: ['requester_principal_id', 'status'] },
        { fields: ['status', 'created_at'] }
      ]
    });
    return MultiAgentRunModel;
  }
}
