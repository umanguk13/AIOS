import { getSequelizeInstance } from './sequelize.js';

export type DatabaseHealthStatus =
  | 'healthy'
  | 'unavailable'
  | 'authentication_error'
  | 'configuration_error';

export interface DatabaseHealthResult {
  status: DatabaseHealthStatus;
  environment: string;
  database: string;
  host: string;
  message: string;
}

export async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  const instance = getSequelizeInstance();

  try {
    await instance.authenticate();

    return {
      status: 'healthy',
      environment: process.env.NODE_ENV ?? 'development',
      database: instance.getDatabaseName() ?? 'unknown',
      host: instance.config.host ?? 'unknown',
      message: 'Database connection is healthy.'
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected database error.';
    const normalized = message.toLowerCase();

    let status: DatabaseHealthStatus = 'unavailable';
    if (/password|authentication|login|access denied|permission|invalid password|role/i.test(normalized)) {
      status = 'authentication_error';
    } else if (/missing|required|invalid|configuration|host|port|database/i.test(normalized)) {
      status = 'configuration_error';
    }

    return {
      status,
      environment: process.env.NODE_ENV ?? 'development',
      database: instance.getDatabaseName() ?? 'unknown',
      host: instance.config.host ?? 'unknown',
      message: 'Database connection is unavailable.'
    };
  }
}
