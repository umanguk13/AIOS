import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AgentCatalogDefinitionState, AgentCatalogProvisioningSource } from '../../services/agents/agent-catalog.contract.js';

export class AgentCatalogDefinitionModel extends Model<
InferAttributes<AgentCatalogDefinitionModel>,
InferCreationAttributes<AgentCatalogDefinitionModel>
> {
  declare catalogAgentId: CreationOptional<string>;
  declare agentId: string;
  declare stableKey: string;
  declare ownerScope: 'USER';
  declare ownerId: ForeignKey<string>;
  declare status: AgentCatalogDefinitionState;
  declare provisioningSource: AgentCatalogProvisioningSource;
  declare createdByPrincipalId: ForeignKey<string>;
  declare metadataVersion: string;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AgentCatalogDefinitionModel {
    AgentCatalogDefinitionModel.init({
      catalogAgentId: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        field: 'catalog_agent_id'
      },
      agentId: { type: DataTypes.STRING(128), allowNull: false, unique: true, field: 'agent_id' },
      stableKey: { type: DataTypes.STRING(128), allowNull: false, unique: true, field: 'stable_key' },
      ownerScope: { type: DataTypes.STRING(16), allowNull: false, field: 'owner_scope' },
      ownerId: { type: DataTypes.UUID, allowNull: false, field: 'owner_id' },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'DRAFT' },
      provisioningSource: { type: DataTypes.STRING(32), allowNull: false, field: 'provisioning_source' },
      createdByPrincipalId: { type: DataTypes.UUID, allowNull: false, field: 'created_by_principal_id' },
      metadataVersion: { type: DataTypes.STRING(16), allowNull: false, field: 'metadata_version' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' }
    }, {
      sequelize,
      tableName: 'agent_catalog_definitions',
      modelName: 'AgentCatalogDefinition',
      underscored: true
    });
    return AgentCatalogDefinitionModel;
  }
}
