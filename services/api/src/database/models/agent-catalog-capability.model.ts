import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AgentJsonSchema, AgentJsonValue } from '../../services/agents/agent.contract.js';
import type { AgentCatalogAdapterType, AgentCatalogVersionState } from '../../services/agents/agent-catalog.contract.js';

export class AgentCatalogCapabilityModel extends Model<
InferAttributes<AgentCatalogCapabilityModel>,
InferCreationAttributes<AgentCatalogCapabilityModel>
> {
  declare agentCapabilityId: CreationOptional<string>;
  declare agentVersionId: ForeignKey<string>;
  declare capabilityId: string;
  declare displayName: string;
  declare description: string;
  declare operation: string;
  declare inputSchemaRef: string;
  declare inputSchema: AgentJsonSchema & AgentJsonValue;
  declare outputSchemaRef: string;
  declare outputSchema: AgentJsonSchema & AgentJsonValue;
  declare capabilityVersion: string;
  declare contractVersion: string;
  declare status: AgentCatalogVersionState;
  declare adapterType: AgentCatalogAdapterType;
  declare maxInputBytes: number;
  declare maxOutputBytes: number;
  declare timeoutMs: number;
  declare createdByPrincipalId: ForeignKey<string>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AgentCatalogCapabilityModel {
    AgentCatalogCapabilityModel.init({
      agentCapabilityId: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        field: 'agent_capability_id'
      },
      agentVersionId: { type: DataTypes.UUID, allowNull: false, field: 'agent_version_id' },
      capabilityId: { type: DataTypes.STRING(64), allowNull: false, field: 'capability_id' },
      displayName: { type: DataTypes.STRING(120), allowNull: false, field: 'display_name' },
      description: { type: DataTypes.STRING(500), allowNull: false },
      operation: { type: DataTypes.STRING(32), allowNull: false },
      inputSchemaRef: { type: DataTypes.STRING(255), allowNull: false, field: 'input_schema_ref' },
      inputSchema: { type: DataTypes.JSONB, allowNull: false, field: 'input_schema' },
      outputSchemaRef: { type: DataTypes.STRING(255), allowNull: false, field: 'output_schema_ref' },
      outputSchema: { type: DataTypes.JSONB, allowNull: false, field: 'output_schema' },
      capabilityVersion: { type: DataTypes.STRING(16), allowNull: false, field: 'capability_version' },
      contractVersion: { type: DataTypes.STRING(16), allowNull: false, field: 'contract_version' },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'DRAFT' },
      adapterType: { type: DataTypes.STRING(32), allowNull: false, field: 'adapter_type' },
      maxInputBytes: { type: DataTypes.INTEGER, allowNull: false, field: 'max_input_bytes' },
      maxOutputBytes: { type: DataTypes.INTEGER, allowNull: false, field: 'max_output_bytes' },
      timeoutMs: { type: DataTypes.INTEGER, allowNull: false, field: 'timeout_ms' },
      createdByPrincipalId: { type: DataTypes.UUID, allowNull: false, field: 'created_by_principal_id' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' }
    }, {
      sequelize,
      tableName: 'agent_catalog_capabilities',
      modelName: 'AgentCatalogCapability',
      underscored: true,
      indexes: [{ unique: true, fields: ['agent_version_id', 'capability_id'] }]
    });
    return AgentCatalogCapabilityModel;
  }
}
