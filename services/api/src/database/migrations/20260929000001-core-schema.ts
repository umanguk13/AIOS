import { DataTypes, type QueryInterface } from 'sequelize';

const tableNames = {
  users: 'users',
  projects: 'projects',
  conversations: 'conversations',
  messages: 'messages',
  tasks: 'tasks'
} as const;

const constraintNames = [
  'users_status_check',
  'projects_status_check',
  'conversations_status_check',
  'messages_role_check',
  'tasks_status_check'
] as const;

async function addCheckConstraints(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(
    `ALTER TABLE users ADD CONSTRAINT users_status_check CHECK (status IN ('active', 'inactive', 'suspended'))`
  );
  await queryInterface.sequelize.query(
    `ALTER TABLE projects ADD CONSTRAINT projects_status_check CHECK (status IN ('active', 'archived'))`
  );
  await queryInterface.sequelize.query(
    `ALTER TABLE conversations ADD CONSTRAINT conversations_status_check CHECK (status IN ('active', 'archived'))`
  );
  await queryInterface.sequelize.query(
    `ALTER TABLE messages ADD CONSTRAINT messages_role_check CHECK (role IN ('system', 'user', 'assistant', 'tool'))`
  );
  await queryInterface.sequelize.query(
    `ALTER TABLE tasks ADD CONSTRAINT tasks_status_check CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled'))`
  );
}

async function removeCheckConstraints(queryInterface: QueryInterface): Promise<void> {
  const constraintsByTable: ReadonlyArray<readonly [string, string]> = [
    [tableNames.users, constraintNames[0]],
    [tableNames.projects, constraintNames[1]],
    [tableNames.conversations, constraintNames[2]],
    [tableNames.messages, constraintNames[3]],
    [tableNames.tasks, constraintNames[4]]
  ];

  for (const [tableName, constraintName] of constraintsByTable) {
    await queryInterface.sequelize.query(
      `ALTER TABLE ${tableName} DROP CONSTRAINT IF EXISTS ${constraintName}`
    );
  }
}

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.createTable(tableNames.users, {
      id: {
        type: DataTypes.UUID,
        allowNull: false,
        primaryKey: true
      },
      email: {
        type: DataTypes.STRING(320),
        allowNull: false
      },
      display_name: {
        type: DataTypes.STRING(200),
        allowNull: false
      },
      status: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: 'active'
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      }
    });

    await queryInterface.createTable(tableNames.projects, {
      id: {
        type: DataTypes.UUID,
        allowNull: false,
        primaryKey: true
      },
      owner_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: tableNames.users, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      name: {
        type: DataTypes.STRING(200),
        allowNull: false
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true
      },
      status: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: 'active'
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      }
    });

    await queryInterface.createTable(tableNames.conversations, {
      id: {
        type: DataTypes.UUID,
        allowNull: false,
        primaryKey: true
      },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: tableNames.users, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      project_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: tableNames.projects, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      title: {
        type: DataTypes.STRING(300),
        allowNull: true
      },
      status: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: 'active'
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      }
    });

    await queryInterface.createTable(tableNames.messages, {
      id: {
        type: DataTypes.UUID,
        allowNull: false,
        primaryKey: true
      },
      conversation_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: tableNames.conversations, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      user_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: tableNames.users, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      role: {
        type: DataTypes.STRING(32),
        allowNull: false
      },
      content: {
        type: DataTypes.TEXT,
        allowNull: false
      },
      metadata: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: {}
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      }
    });

    await queryInterface.createTable(tableNames.tasks, {
      id: {
        type: DataTypes.UUID,
        allowNull: false,
        primaryKey: true
      },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: tableNames.users, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      project_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: tableNames.projects, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      conversation_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: tableNames.conversations, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      type: {
        type: DataTypes.STRING(64),
        allowNull: false
      },
      status: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: 'pending'
      },
      title: {
        type: DataTypes.STRING(300),
        allowNull: false
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true
      },
      input: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: {}
      },
      output: {
        type: DataTypes.JSONB,
        allowNull: true
      },
      error: {
        type: DataTypes.TEXT,
        allowNull: true
      },
      started_at: {
        type: DataTypes.DATE,
        allowNull: true
      },
      completed_at: {
        type: DataTypes.DATE,
        allowNull: true
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      }
    });

    await addCheckConstraints(queryInterface);

    await queryInterface.sequelize.query(
      'CREATE UNIQUE INDEX users_email_lower_unique ON users (LOWER(email))'
    );
    await queryInterface.addIndex(tableNames.projects, ['owner_id'], { name: 'projects_owner_id_idx' });
    await queryInterface.addIndex(tableNames.projects, ['status'], { name: 'projects_status_idx' });
    await queryInterface.addIndex(tableNames.conversations, ['user_id'], { name: 'conversations_user_id_idx' });
    await queryInterface.addIndex(tableNames.conversations, ['project_id'], { name: 'conversations_project_id_idx' });
    await queryInterface.addIndex(tableNames.conversations, ['created_at'], { name: 'conversations_created_at_idx' });
    await queryInterface.addIndex(tableNames.messages, ['conversation_id', 'created_at', 'id'], {
      name: 'messages_conversation_created_id_idx'
    });
    await queryInterface.addIndex(tableNames.messages, ['user_id'], { name: 'messages_user_id_idx' });
    await queryInterface.addIndex(tableNames.tasks, ['user_id'], { name: 'tasks_user_id_idx' });
    await queryInterface.addIndex(tableNames.tasks, ['project_id'], { name: 'tasks_project_id_idx' });
    await queryInterface.addIndex(tableNames.tasks, ['conversation_id'], { name: 'tasks_conversation_id_idx' });
    await queryInterface.addIndex(tableNames.tasks, ['status'], { name: 'tasks_status_idx' });
    await queryInterface.addIndex(tableNames.tasks, ['created_at'], { name: 'tasks_created_at_idx' });
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.removeIndex(tableNames.tasks, 'tasks_created_at_idx');
    await queryInterface.removeIndex(tableNames.tasks, 'tasks_status_idx');
    await queryInterface.removeIndex(tableNames.tasks, 'tasks_conversation_id_idx');
    await queryInterface.removeIndex(tableNames.tasks, 'tasks_project_id_idx');
    await queryInterface.removeIndex(tableNames.tasks, 'tasks_user_id_idx');
    await queryInterface.removeIndex(tableNames.messages, 'messages_user_id_idx');
    await queryInterface.removeIndex(tableNames.messages, 'messages_conversation_created_id_idx');
    await queryInterface.removeIndex(tableNames.conversations, 'conversations_created_at_idx');
    await queryInterface.removeIndex(tableNames.conversations, 'conversations_project_id_idx');
    await queryInterface.removeIndex(tableNames.conversations, 'conversations_user_id_idx');
    await queryInterface.removeIndex(tableNames.projects, 'projects_status_idx');
    await queryInterface.removeIndex(tableNames.projects, 'projects_owner_id_idx');
    await queryInterface.sequelize.query('DROP INDEX IF EXISTS users_email_lower_unique');

    await removeCheckConstraints(queryInterface);
    await queryInterface.dropTable(tableNames.tasks);
    await queryInterface.dropTable(tableNames.messages);
    await queryInterface.dropTable(tableNames.conversations);
    await queryInterface.dropTable(tableNames.projects);
    await queryInterface.dropTable(tableNames.users);
  }
};
