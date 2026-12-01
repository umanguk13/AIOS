import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export class AgentExecutionApprovalModel extends Model<
InferAttributes<AgentExecutionApprovalModel>,
InferCreationAttributes<AgentExecutionApprovalModel>
> {
  declare executionApprovalId: CreationOptional<string>;
  declare executionId: ForeignKey<string>;
  declare stepId: string;
  declare approvalId: ForeignKey<string>;
  declare permissionId: string;
  declare resourceType: string;
  declare resourceId: string;
  declare action: string;
  declare readonly createdAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AgentExecutionApprovalModel {
    AgentExecutionApprovalModel.init({
      executionApprovalId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, field: 'execution_approval_id' },
      executionId: { type: DataTypes.UUID, allowNull: false, field: 'execution_id' },
      stepId: { type: DataTypes.STRING(128), allowNull: false, field: 'step_id' },
      approvalId: { type: DataTypes.UUID, allowNull: false, unique: true, field: 'approval_id' },
      permissionId: { type: DataTypes.STRING(128), allowNull: false, field: 'permission_id' },
      resourceType: { type: DataTypes.STRING(32), allowNull: false, field: 'resource_type' },
      resourceId: { type: DataTypes.STRING(128), allowNull: false, field: 'resource_id' },
      action: { type: DataTypes.STRING(16), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' }
    }, {
      sequelize,
      tableName: 'agent_execution_approvals',
      modelName: 'AgentExecutionApproval',
      underscored: true,
      updatedAt: false
    });
    return AgentExecutionApprovalModel;
  }
}
