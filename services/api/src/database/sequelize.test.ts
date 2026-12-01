import test from 'node:test';
import assert from 'node:assert/strict';

import { getDatabaseConfig, createSequelizeInstance } from './sequelize.js';

test('database config resolves the test database name', () => {
  process.env.NODE_ENV = 'test';
  process.env.DB_HOST = 'localhost';
  process.env.DB_PORT = '5432';
  process.env.DB_NAME = 'aios';
  process.env.DB_TEST_NAME = 'aios_test';
  process.env.DB_USER = 'aios';
  process.env.DB_PASSWORD = 'aios';
  process.env.DB_SSL = 'false';
  process.env.DB_POOL_MIN = '0';
  process.env.DB_POOL_MAX = '10';
  process.env.DB_POOL_ACQUIRE = '30000';
  process.env.DB_POOL_IDLE = '10000';

  const config = getDatabaseConfig();

  assert.equal(config.database, 'aios_test');
  assert.equal(config.dialect, 'postgres');
  assert.equal(config.pool?.min, 0);
  assert.equal(config.pool?.max, 10);
});

test('database config rejects using the development database as the test database', () => {
  const original = {
    NODE_ENV: process.env.NODE_ENV,
    DB_NAME: process.env.DB_NAME,
    DB_TEST_NAME: process.env.DB_TEST_NAME
  };
  try {
    process.env.NODE_ENV = 'test';
    process.env.DB_NAME = 'shared_database';
    process.env.DB_TEST_NAME = 'shared_database';
    assert.throws(() => getDatabaseConfig(), /DB_TEST_NAME must differ from DB_NAME/);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('database config requires a password and verifies PostgreSQL TLS certificates', () => {
  const original = {
    NODE_ENV: process.env.NODE_ENV,
    DB_NAME: process.env.DB_NAME,
    DB_TEST_NAME: process.env.DB_TEST_NAME,
    DB_USER: process.env.DB_USER,
    DB_PASSWORD: process.env.DB_PASSWORD,
    DB_SSL: process.env.DB_SSL
  };
  try {
    process.env.NODE_ENV = 'test';
    process.env.DB_NAME = 'aios';
    process.env.DB_TEST_NAME = 'aios_test';
    process.env.DB_USER = 'aios';
    process.env.DB_SSL = 'true';
    delete process.env.DB_PASSWORD;
    assert.throws(() => getDatabaseConfig(), /DB_PASSWORD is required for PostgreSQL/);

    process.env.DB_PASSWORD = 'test-config-placeholder';
    process.env.DB_USER = 'postgres';
    assert.throws(() => getDatabaseConfig(), /DB_USER must be aios in test mode/);

    process.env.DB_USER = 'aios';
    const config = getDatabaseConfig();
    assert.deepEqual(config.dialectOptions, {
      ssl: { require: true, rejectUnauthorized: true }
    });
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('PostgreSQL administrator override is explicit and limited to isolated integration tests', () => {
  const names = [
    'NODE_ENV',
    'RUN_DB_INTEGRATION',
    'ALLOW_TEST_POSTGRES_ADMIN',
    'DB_NAME',
    'DB_TEST_NAME',
    'DB_USER',
    'DB_PASSWORD'
  ] as const;
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    process.env.NODE_ENV = 'test';
    process.env.RUN_DB_INTEGRATION = 'true';
    process.env.DB_NAME = 'aios';
    process.env.DB_TEST_NAME = 'aios_test';
    process.env.DB_USER = 'postgres';
    process.env.DB_PASSWORD = 'test-config-placeholder';
    delete process.env.ALLOW_TEST_POSTGRES_ADMIN;
    assert.throws(() => getDatabaseConfig('test'), /DB_USER must be aios in test mode/);

    process.env.ALLOW_TEST_POSTGRES_ADMIN = 'true';
    assert.equal(getDatabaseConfig('test').username, 'postgres');

    process.env.NODE_ENV = 'production';
    assert.throws(() => getDatabaseConfig('production'), /DB_USER=postgres is not allowed in production/);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('sequelize instance can be created in test mode', async () => {
  process.env.NODE_ENV = 'test';
  process.env.DB_HOST = 'localhost';
  process.env.DB_PORT = '5432';
  process.env.DB_NAME = 'aios';
  process.env.DB_TEST_NAME = 'aios_test';
  process.env.DB_USER = 'aios';
  process.env.DB_PASSWORD = 'aios';
  process.env.DB_SSL = 'false';

  const sequelize = await createSequelizeInstance();

  assert.ok(sequelize);
  assert.equal(sequelize.getDialect(), 'postgres');

  await sequelize.close();
});
