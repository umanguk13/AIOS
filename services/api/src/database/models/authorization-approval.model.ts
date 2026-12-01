import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type {
  AuthorizationAction,
  AuthorizationApproval,
  AuthorizationResourceType,
  AuthorizationScope
} from '../../services/authorization/authorization.service.js';

export class AuthorizationApprovalModel extends Model<
InferAttributes<AuthorizationApprovalModel>,
InferCreationAttributes<AuthorizationApprovalModel>
> {
  declare approvalId: CreationOptional<string>;
  declare requesterPrincipalId: ForeignKey<string>;
  declare approverPrincipalId: string | null;
  declare taskId: ForeignKey<string> | null;
  declare agentId: string | null;
  declare requestedAction: AuthorizationAction;
  declare resourceType: AuthorizationResourceType;
  declare resourceId: string;
  declare requestedScope: AuthorizationScope;
  declare reason: string;
  declare requestedPermissions: readonly string[];
  declare status: AuthorizationApproval['status'];
  declare createdAt: CreationOptional<Date>;
  declare expiresAt: Date;
  declare decisionTimestamp: Date | null;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AuthorizationApprovalModel {
    AuthorizationApprovalModel.init({
      approvalId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, field: 'approval_id' },
      requesterPrincipalId: { type: DataTypes.UUID, allowNull: false, field: 'requester_principal_id' },
      approverPrincipalId: { type: DataTypes.STRING(128), allowNull: true, field: 'approver_principal_id' },
      taskId: { type: DataTypes.UUID, allowNull: true, field: 'task_id' },
      agentId: { type: DataTypes.STRING(128), allowNull: true, field: 'agent_id' },
      requestedAction: { type: DataTypes.STRING(16), allowNull: false, field: 'requested_action' },
      resourceType: { type: DataTypes.STRING(32), allowNull: false, field: 'resource_type' },
      resourceId: { type: DataTypes.STRING(128), allowNull: false, field: 'resource_id' },
      requestedScope: { type: DataTypes.STRING(16), allowNull: false, field: 'requested_scope' },
      reason: { type: DataTypes.STRING(500), allowNull: false },
      requestedPermissions: { type: DataTypes.JSONB, allowNull: false, field: 'requested_permissions' },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'PENDING' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
      decisionTimestamp: { type: DataTypes.DATE, allowNull: true, field: 'decision_timestamp' },
      updatedAt: DataTypes.DATE
    }, {
      sequelize,
      tableName: 'authorization_approvals',
      modelName: 'AuthorizationApproval',
      underscored: true
    });
    return AuthorizationApprovalModel;
  }
}
