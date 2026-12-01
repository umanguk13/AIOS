import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AgentCategory, AgentJsonValue } from '../../services/agents/agent.contract.js';
import type { AgentCatalogVersionState } from '../../services/agents/agent-catalog.contract.js';

export class AgentCatalogVersionModel extends Model<
InferAttributes<AgentCatalogVersionModel>,
InferCreationAttributes<AgentCatalogVersionModel>
> {
  declare agentVersionId: CreationOptional<string>;
  declare catalogAgentId: ForeignKey<string>;
  declare version: string;
  declare status: AgentCatalogVersionState;
  declare contractSchemaVersion: string;
  declare name: string;
  declare description: string;
  declare category: AgentCategory;
  declare metadata: AgentJsonValue;
  declare supportedTaskTypes: string[];
  declare supportedIntents: string[];
  declare requestedPermissions: string[];
  declare dependencies: string[];
  declare modelConfiguration: AgentJsonValue | null;
  declare createdByPrincipalId: ForeignKey<string>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AgentCatalogVersionModel {
    AgentCatalogVersionModel.init({
      agentVersionId: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        field: 'agent_version_id'
      },
      catalogAgentId: { type: DataTypes.UUID, allowNull: false, field: 'catalog_agent_id' },
      version: { type: DataTypes.STRING(32), allowNull: false },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'DRAFT' },
      contractSchemaVersion: { type: DataTypes.STRING(16), allowNull: false, field: 'contract_schema_version' },
      name: { type: DataTypes.STRING(120), allowNull: false },
      description: { type: DataTypes.STRING(2_000), allowNull: false },
      category: { type: DataTypes.STRING(16), allowNull: false },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      supportedTaskTypes: { type: DataTypes.ARRAY(DataTypes.STRING(32)), allowNull: false, field: 'supported_task_types' },
      supportedIntents: { type: DataTypes.ARRAY(DataTypes.STRING(64)), allowNull: false, field: 'supported_intents' },
      requestedPermissions: { type: DataTypes.ARRAY(DataTypes.STRING(128)), allowNull: false, field: 'requested_permissions' },
      dependencies: { type: DataTypes.ARRAY(DataTypes.STRING(128)), allowNull: false },
      modelConfiguration: { type: DataTypes.JSONB, allowNull: true, field: 'model_configuration' },
      createdByPrincipalId: { type: DataTypes.UUID, allowNull: false, field: 'created_by_principal_id' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' }
    }, {
      sequelize,
      tableName: 'agent_catalog_versions',
      modelName: 'AgentCatalogVersion',
      underscored: true,
      indexes: [{ unique: true, fields: ['catalog_agent_id', 'version'] }]
    });
    return AgentCatalogVersionModel;
  }
}
