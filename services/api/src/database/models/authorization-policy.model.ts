import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AuthorizationPolicy } from '../../services/authorization/authorization.service.js';

export class AuthorizationPolicyModel extends Model<
InferAttributes<AuthorizationPolicyModel>,
InferCreationAttributes<AuthorizationPolicyModel>
> {
  declare id: CreationOptional<string>;
  declare policyId: string;
  declare version: string;
  declare status: AuthorizationPolicy['status'];
  declare effect: AuthorizationPolicy['effect'];
  declare principalTypes: AuthorizationPolicy['principalTypes'];
  declare resourceTypes: AuthorizationPolicy['resourceTypes'];
  declare actions: AuthorizationPolicy['actions'];
  declare permissionIds: AuthorizationPolicy['permissionIds'];
  declare scope: AuthorizationPolicy['scope'];
  declare resourceId: string | null;
  declare applicationScope: string | null;
  declare tenantRef: string | null;
  declare conditions: AuthorizationPolicy['conditions'];
  declare priority: number;
  declare approvalRequired: boolean;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AuthorizationPolicyModel {
    AuthorizationPolicyModel.init({
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      policyId: { type: DataTypes.STRING(128), allowNull: false, unique: true, field: 'policy_id' },
      version: { type: DataTypes.STRING(64), allowNull: false },
      status: { type: DataTypes.STRING(16), allowNull: false },
      effect: { type: DataTypes.STRING(16), allowNull: false },
      principalTypes: { type: DataTypes.JSONB, allowNull: false, field: 'principal_types' },
      resourceTypes: { type: DataTypes.JSONB, allowNull: false, field: 'resource_types' },
      actions: { type: DataTypes.JSONB, allowNull: false },
      permissionIds: { type: DataTypes.JSONB, allowNull: false, field: 'permission_ids' },
      scope: { type: DataTypes.STRING(16), allowNull: false },
      resourceId: { type: DataTypes.STRING(128), allowNull: true, field: 'resource_id' },
      applicationScope: { type: DataTypes.STRING(128), allowNull: true, field: 'application_scope' },
      tenantRef: { type: DataTypes.STRING(128), allowNull: true, field: 'tenant_ref' },
      conditions: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      priority: { type: DataTypes.INTEGER, allowNull: false },
      approvalRequired: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'approval_required' },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE
    }, {
      sequelize,
      tableName: 'authorization_policies',
      modelName: 'AuthorizationPolicy',
      underscored: true
    });
    return AuthorizationPolicyModel;
  }
}
