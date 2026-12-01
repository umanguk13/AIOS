import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';
import type { AgentCatalogEventType } from '../../services/agents/agent-catalog.contract.js';

export class AgentCatalogEventModel extends Model<
InferAttributes<AgentCatalogEventModel>,
InferCreationAttributes<AgentCatalogEventModel>
> {
  declare catalogEventId: CreationOptional<string>;
  declare catalogAgentId: ForeignKey<string> | null;
  declare agentVersionId: ForeignKey<string> | null;
  declare agentId: string;
  declare version: string | null;
  declare actorPrincipalId: ForeignKey<string> | null;
  declare eventType: AgentCatalogEventType;
  declare previousState: string | null;
  declare nextState: string | null;
  declare reasonCode: string;
  declare correlationRef: string;
  declare readonly occurredAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof AgentCatalogEventModel {
    AgentCatalogEventModel.init({
      catalogEventId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, field: 'catalog_event_id' },
      catalogAgentId: { type: DataTypes.UUID, allowNull: true, field: 'catalog_agent_id' },
      agentVersionId: { type: DataTypes.UUID, allowNull: true, field: 'agent_version_id' },
      agentId: { type: DataTypes.STRING(128), allowNull: false, field: 'agent_id' },
      version: { type: DataTypes.STRING(32), allowNull: true },
      actorPrincipalId: { type: DataTypes.UUID, allowNull: true, field: 'actor_principal_id' },
      eventType: { type: DataTypes.STRING(32), allowNull: false, field: 'event_type' },
      previousState: { type: DataTypes.STRING(24), allowNull: true, field: 'previous_state' },
      nextState: { type: DataTypes.STRING(24), allowNull: true, field: 'next_state' },
      reasonCode: { type: DataTypes.STRING(64), allowNull: false, field: 'reason_code' },
      correlationRef: { type: DataTypes.STRING(128), allowNull: false, field: 'correlation_ref' },
      occurredAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'occurred_at' }
    }, {
      sequelize,
      tableName: 'agent_catalog_events',
      modelName: 'AgentCatalogEvent',
      timestamps: false,
      underscored: true
    });
    return AgentCatalogEventModel;
  }
}
