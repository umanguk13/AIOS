import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export const MEMORY_SCOPES = ['USER', 'PROJECT', 'CONVERSATION'] as const;
export type MemoryScope = typeof MEMORY_SCOPES[number];

export const MEMORY_TYPES = [
  'USER_PREFERENCE',
  'USER_FACT',
  'PROJECT_FACT',
  'PROJECT_PREFERENCE',
  'TASK_CONTEXT',
  'SYSTEM_CONTEXT'
] as const;
export type MemoryType = typeof MEMORY_TYPES[number];

export const MEMORY_STATUSES = ['ACTIVE', 'INACTIVE', 'ARCHIVED'] as const;
export type MemoryStatus = typeof MEMORY_STATUSES[number];

export const MEMORY_SOURCES = ['USER_EXPLICIT', 'SYSTEM_CREATED', 'ASSISTANT_SUGGESTED', 'IMPORTED'] as const;
export type MemorySource = typeof MEMORY_SOURCES[number];

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export class Memory extends Model<InferAttributes<Memory>, InferCreationAttributes<Memory>> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<string>;
  declare projectId: ForeignKey<string> | null;
  declare conversationId: ForeignKey<string> | null;
  declare scope: MemoryScope;
  declare type: MemoryType;
  declare key: string;
  declare value: JsonValue;
  declare description: string | null;
  declare status: CreationOptional<MemoryStatus>;
  declare source: MemorySource;
  declare confidence: CreationOptional<number>;
  declare importance: CreationOptional<number>;
  declare metadata: CreationOptional<Record<string, JsonValue>>;
  declare expiresAt: Date | null;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof Memory {
    Memory.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true
        },
        userId: {
          type: DataTypes.UUID,
          allowNull: false,
          field: 'user_id'
        },
        projectId: {
          type: DataTypes.UUID,
          allowNull: true,
          field: 'project_id'
        },
        conversationId: {
          type: DataTypes.UUID,
          allowNull: true,
          field: 'conversation_id'
        },
        scope: {
          type: DataTypes.STRING(32),
          allowNull: false,
          validate: { isIn: [MEMORY_SCOPES] }
        },
        type: {
          type: DataTypes.STRING(40),
          allowNull: false,
          validate: { isIn: [MEMORY_TYPES] }
        },
        key: {
          type: DataTypes.STRING(128),
          allowNull: false,
          validate: { is: /^[a-z0-9][a-z0-9_.-]{0,127}$/ }
        },
        value: {
          type: DataTypes.JSONB,
          allowNull: false
        },
        description: {
          type: DataTypes.STRING(2000),
          allowNull: true
        },
        status: {
          type: DataTypes.STRING(16),
          allowNull: false,
          defaultValue: 'ACTIVE',
          validate: { isIn: [MEMORY_STATUSES] }
        },
        source: {
          type: DataTypes.STRING(32),
          allowNull: false,
          validate: { isIn: [MEMORY_SOURCES] }
        },
        confidence: {
          type: DataTypes.DOUBLE,
          allowNull: false,
          defaultValue: 1,
          validate: { min: 0, max: 1, isFiniteNumber(value: number) { if (!Number.isFinite(value)) throw new Error('confidence must be finite.'); } }
        },
        importance: {
          type: DataTypes.DOUBLE,
          allowNull: false,
          defaultValue: 0.5,
          validate: { min: 0, max: 1, isFiniteNumber(value: number) { if (!Number.isFinite(value)) throw new Error('importance must be finite.'); } }
        },
        metadata: {
          type: DataTypes.JSONB,
          allowNull: false,
          defaultValue: {}
        },
        expiresAt: {
          type: DataTypes.DATE,
          allowNull: true,
          field: 'expires_at'
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE
      },
      {
        sequelize,
        tableName: 'memories',
        modelName: 'Memory',
        underscored: true,
        validate: {
          validScopeOwnership() {
            if (this.scope === undefined && this.projectId === undefined && this.conversationId === undefined) return;
            const valid = this.scope === 'USER'
              ? this.projectId === null && this.conversationId === null
              : this.scope === 'PROJECT'
                ? this.projectId !== null && this.conversationId === null
                : this.scope === 'CONVERSATION' && this.projectId === null && this.conversationId !== null;
            if (!valid) throw new Error('Memory scope and ownership fields are inconsistent.');
          }
        },
        indexes: [
          { name: 'memories_user_status_importance_updated_idx', fields: ['user_id', 'status', 'importance', 'updated_at', 'id'] },
          { name: 'memories_project_status_idx', fields: ['user_id', 'project_id', 'status'] },
          { name: 'memories_conversation_status_idx', fields: ['user_id', 'conversation_id', 'status'] },
          { name: 'memories_expires_at_idx', fields: ['expires_at'] }
        ]
      }
    );

    return Memory;
  }
}
