import {
  DataTypes,
  Model,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AgentPermission } from '../../services/agents/agent.contract.js';

export class AgentCatalogCapabilityPermissionModel extends Model<
InferAttributes<AgentCatalogCapabilityPermissionModel>,
InferCreationAttributes<AgentCatalogCapabilityPermissionModel>
> {
  declare agentCapabilityId: ForeignKey<string>;
  declare permissionId: AgentPermission;

  static initialize(sequelize: Sequelize): typeof AgentCatalogCapabilityPermissionModel {
    AgentCatalogCapabilityPermissionModel.init({
      agentCapabilityId: { type: DataTypes.UUID, allowNull: false, primaryKey: true, field: 'agent_capability_id' },
      permissionId: { type: DataTypes.STRING(128), allowNull: false, primaryKey: true, field: 'permission_id' }
    }, {
      sequelize,
      tableName: 'agent_catalog_capability_permissions',
      modelName: 'AgentCatalogCapabilityPermission',
      timestamps: false,
      underscored: true
    });
    return AgentCatalogCapabilityPermissionModel;
  }
}
