import test from 'node:test';
import assert from 'node:assert/strict';
import { QueryTypes } from 'sequelize';

import { createSequelizeInstance, getDatabaseConfig } from './database/sequelize.js';

const enabled = process.env.RUN_DB_INTEGRATION === 'true';

test('database integration runtime is reachable when explicitly enabled', { skip: !enabled }, async () => {
  const config = getDatabaseConfig('test');
  const sequelize = createSequelizeInstance('test');
  try {
    await sequelize.authenticate();
    const identity = await sequelize.query<{ database: string; role: string; server_version: string }>(
      'SELECT current_database() AS database, current_user AS role, version() AS server_version',
      { type: QueryTypes.SELECT }
    );
    assert.equal(identity[0]?.database, config.database);
    assert.equal(identity[0]?.database, 'aios_test');
    assert.equal(identity[0]?.role, config.username);
    assert.ok(identity[0]?.server_version);
  } finally {
    await sequelize.close();
  }
});
