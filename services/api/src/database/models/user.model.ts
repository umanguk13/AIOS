import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize
} from 'sequelize';

export type UserStatus = 'active' | 'inactive' | 'suspended';

export class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  declare id: CreationOptional<string>;
  declare email: string;
  declare displayName: string;
  declare status: CreationOptional<UserStatus>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): typeof User {
    User.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true
        },
        email: {
          type: DataTypes.STRING(320),
          allowNull: false,
          validate: { notEmpty: true, isEmail: true }
        },
        displayName: {
          type: DataTypes.STRING(200),
          allowNull: false,
          validate: { notEmpty: true }
        },
        status: {
          type: DataTypes.STRING(32),
          allowNull: false,
          defaultValue: 'active',
          validate: {
            isIn: [['active', 'inactive', 'suspended']]
          }
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE
      },
      {
        sequelize,
        tableName: 'users',
        modelName: 'User',
        underscored: true,
        hooks: {
          beforeValidate: (user) => {
            user.email = user.email.trim().toLowerCase();
          }
        }
      }
    );

    return User;
  }
}
