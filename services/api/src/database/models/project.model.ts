import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export type ProjectStatus = 'active' | 'archived';

export class Project extends Model<InferAttributes<Project>, InferCreationAttributes<Project>> {
  declare id: CreationOptional<string>;
  declare ownerId: ForeignKey<string>;
  declare name: string;
  declare description: string | null;
  declare status: CreationOptional<ProjectStatus>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof Project {
    Project.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true
        },
        ownerId: {
          type: DataTypes.UUID,
          allowNull: false,
          field: 'owner_id'
        },
        name: {
          type: DataTypes.STRING(200),
          allowNull: false,
          validate: { notEmpty: true }
        },
        description: {
          type: DataTypes.TEXT,
          allowNull: true
        },
        status: {
          type: DataTypes.STRING(32),
          allowNull: false,
          defaultValue: 'active',
          validate: { isIn: [['active', 'archived']] }
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE
      },
      {
        sequelize,
        tableName: 'projects',
        modelName: 'Project',
        underscored: true
      }
    );

    return Project;
  }
}
