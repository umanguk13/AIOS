import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AuthorizationAuditRecord } from '../../services/authorization/authorization.service.js';

export class AuthorizationAuditModel extends Model<
InferAttributes<AuthorizationAuditModel>,
InferCreationAttributes<AuthorizationAuditModel>
> {
  declare decisionId: string;
  declare principalRef: string | null;
  declare action: AuthorizationAuditRecord['action'];
  declare resourceType: string | null;
  declare resourceId: string | null;
  declare policyReferences: readonly string[];
  declare outcome: AuthorizationAuditRecord['outcome'];
  declare reasonCodes: readonly string[];
  declare timestamp: Date;
  declare correlationRef: string;
  declare retentionExpiresAt: Date;
  declare readonly createdAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AuthorizationAuditModel {
    AuthorizationAuditModel.init({
      decisionId: { type: DataTypes.UUID, primaryKey: true, field: 'decision_id' },
      principalRef: { type: DataTypes.STRING(128), allowNull: true, field: 'principal_ref' },
      action: { type: DataTypes.STRING(16), allowNull: false },
      resourceType: { type: DataTypes.STRING(32), allowNull: true, field: 'resource_type' },
      resourceId: { type: DataTypes.STRING(128), allowNull: true, field: 'resource_id' },
      policyReferences: { type: DataTypes.JSONB, allowNull: false, field: 'policy_references' },
      outcome: { type: DataTypes.STRING(24), allowNull: false },
      reasonCodes: { type: DataTypes.JSONB, allowNull: false, field: 'reason_codes' },
      timestamp: { type: DataTypes.DATE, allowNull: false },
      correlationRef: { type: DataTypes.STRING(128), allowNull: false, field: 'correlation_ref' },
      retentionExpiresAt: { type: DataTypes.DATE, allowNull: false, field: 'retention_expires_at' },
      createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
    }, {
      sequelize,
      tableName: 'authorization_audit_events',
      modelName: 'AuthorizationAudit',
      timestamps: false,
      underscored: true
    });
    return AuthorizationAuditModel;
  }
}
