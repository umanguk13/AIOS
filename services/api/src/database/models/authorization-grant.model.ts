import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AuthorizationGrant } from '../../services/authorization/authorization.service.js';

export class AuthorizationGrantModel extends Model<
InferAttributes<AuthorizationGrantModel>,
InferCreationAttributes<AuthorizationGrantModel>
> {
  declare grantId: CreationOptional<string>;
  declare principalId: ForeignKey<string>;
  declare agentId: string | null;
  declare permissionId: string;
  declare resourceType: AuthorizationGrant['resourceType'];
  declare action: AuthorizationGrant['action'];
  declare scope: AuthorizationGrant['scope'];
  declare resourceId: string | null;
  declare applicationScope: string | null;
  declare tenantRef: string | null;
  declare expiresAt: Date;
  declare grantedBy: string;
  declare revokedAt: Date | null;
  declare revokedBy: string | null;
  declare revocationReason: string | null;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AuthorizationGrantModel {
    AuthorizationGrantModel.init({
      grantId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, field: 'grant_id' },
      principalId: { type: DataTypes.UUID, allowNull: false, field: 'principal_id' },
      agentId: { type: DataTypes.STRING(128), allowNull: true, field: 'agent_id' },
      permissionId: { type: DataTypes.STRING(128), allowNull: false, field: 'permission_id' },
      resourceType: { type: DataTypes.STRING(32), allowNull: false, field: 'resource_type' },
      action: { type: DataTypes.STRING(16), allowNull: false },
      scope: { type: DataTypes.STRING(16), allowNull: false },
      resourceId: { type: DataTypes.STRING(128), allowNull: true, field: 'resource_id' },
      applicationScope: { type: DataTypes.STRING(128), allowNull: true, field: 'application_scope' },
      tenantRef: { type: DataTypes.STRING(128), allowNull: true, field: 'tenant_ref' },
      expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
      grantedBy: { type: DataTypes.STRING(128), allowNull: false, field: 'granted_by' },
      revokedAt: { type: DataTypes.DATE, allowNull: true, field: 'revoked_at' },
      revokedBy: { type: DataTypes.STRING(128), allowNull: true, field: 'revoked_by' },
      revocationReason: { type: DataTypes.STRING(500), allowNull: true, field: 'revocation_reason' },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE
    }, {
      sequelize,
      tableName: 'authorization_grants',
      modelName: 'AuthorizationGrant',
      underscored: true
    });
    return AuthorizationGrantModel;
  }
}
