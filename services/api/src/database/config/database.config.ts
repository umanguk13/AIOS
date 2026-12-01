import 'dotenv/config';
import type { Options } from 'sequelize';

export type DatabaseEnvironment = 'development' | 'test' | 'production';

export type DatabaseConfigEntry = Options & {
  dialect: 'postgres';
};

function getEnvBoolean(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') {
    return fallback;
  }

  if (['true', '1', 'yes', 'on'].includes(value.toLowerCase())) return true;
  if (['false', '0', 'no', 'off'].includes(value.toLowerCase())) return false;
  throw new Error(`Environment variable ${name} must be a boolean.`);
}

function getEnvNumber(name: string, fallback: number): number {
  const rawValue = process.env[name];
  if (rawValue === undefined || rawValue === '') {
    return fallback;
  }

  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Environment variable ${name} must be a valid number.`);
  }

  return parsed;
}

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') {
    throw new Error(`Environment variable ${name} is required for PostgreSQL.`);
  }
  return value.trim();
}

export function getEnvironmentName(): DatabaseEnvironment {
  const value = process.env.NODE_ENV ?? 'development';
  if (value === 'development' || value === 'test' || value === 'production') {
    return value;
  }

  throw new Error('NODE_ENV must be development, test, or production.');
}

export function getDatabaseConfigForEnv(
  environment: DatabaseEnvironment = getEnvironmentName()
): DatabaseConfigEntry {
  if (!['development', 'test', 'production'].includes(environment)) {
    throw new Error('Database environment must be development, test, or production.');
  }

  const host = process.env.DB_HOST ?? 'localhost';
  const port = getEnvNumber('DB_PORT', 5432);
  const databaseName = environment === 'test' ? 'DB_TEST_NAME' : 'DB_NAME';
  const database = getRequiredEnv(databaseName);
  const username = getRequiredEnv('DB_USER');
  const password = process.env.DB_PASSWORD;
  if (password === undefined || password.trim() === '') {
    throw new Error('Environment variable DB_PASSWORD is required for PostgreSQL.');
  }

  if (environment === 'test' && database.toLowerCase() === getRequiredEnv('DB_NAME').toLowerCase()) {
    throw new Error('DB_TEST_NAME must differ from DB_NAME in test mode.');
  }

  const adminOverride = process.env.ALLOW_TEST_POSTGRES_ADMIN;
  if (adminOverride !== undefined && adminOverride !== '' && adminOverride !== 'true' && adminOverride !== 'false') {
    throw new Error('ALLOW_TEST_POSTGRES_ADMIN must be true or false.');
  }
  if (environment === 'production' && username === 'postgres') {
    throw new Error('DB_USER=postgres is not allowed in production.');
  }
  if (adminOverride === 'true' && (
    environment !== 'test'
    || process.env.NODE_ENV !== 'test'
    || process.env.RUN_DB_INTEGRATION !== 'true'
    || database !== 'aios_test'
    || username !== 'postgres'
  )) {
    throw new Error('ALLOW_TEST_POSTGRES_ADMIN is limited to integration tests on aios_test.');
  }
  if (environment === 'test' && username !== 'aios' && adminOverride !== 'true') {
    throw new Error('DB_USER must be aios in test mode.');
  }
  const sslEnabled = getEnvBoolean('DB_SSL', false);
  const poolMin = getEnvNumber('DB_POOL_MIN', 0);
  const poolMax = getEnvNumber('DB_POOL_MAX', 10);
  const poolAcquire = getEnvNumber('DB_POOL_ACQUIRE', 30000);
  const poolIdle = getEnvNumber('DB_POOL_IDLE', 10000);
  const logSql = getEnvBoolean('DB_LOGGING', environment === 'development');

  return {
    dialect: 'postgres',
    host,
    port,
    database,
    username,
    password,
    logging: logSql
      ? (sql: string): void => {
          if (/password|secret|token|api[_-]?key/i.test(sql)) {
            return;
          }
          console.info(`[sequelize:${environment}] ${sql}`);
        }
      : false,
    pool: {
      min: poolMin,
      max: poolMax,
      acquire: poolAcquire,
      idle: poolIdle
    },
    dialectOptions: sslEnabled
      ? {
          ssl: {
            require: true,
            rejectUnauthorized: true
          }
        }
      : undefined,
    define: {
      timestamps: true,
      underscored: true,
      freezeTableName: false
    },
    quoteIdentifiers: true,
    benchmark: false,
    retry: {
      max: 3,
      backoffBase: 300,
      backoffExponent: 1.5
    }
  };
}

const databaseConfig: Record<DatabaseEnvironment, DatabaseConfigEntry> = {
  get development() {
    return getDatabaseConfigForEnv('development');
  },
  get test() {
    return getDatabaseConfigForEnv('test');
  },
  get production() {
    return getDatabaseConfigForEnv('production');
  }
};

export default databaseConfig;
export { databaseConfig };
