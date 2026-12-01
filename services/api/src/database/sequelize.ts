import { Sequelize } from 'sequelize';

import { getDatabaseConfigForEnv, type DatabaseEnvironment } from './config/database.config.js';
import { registerModels, type ModelRegistry } from './models/index.js';

export type { DatabaseEnvironment } from './config/database.config.js';

export function getDatabaseConfig(environment: string = process.env.NODE_ENV ?? 'development') {
  return getDatabaseConfigForEnv((environment as DatabaseEnvironment) ?? 'development');
}

export function createSequelizeInstance(environment: string = process.env.NODE_ENV ?? 'development') {
  const config = getDatabaseConfig(environment);
  return new Sequelize(config);
}

let sequelizeInstance: Sequelize | null = null;
let modelRegistry: ModelRegistry | null = null;
let shutdownHandlersRegistered = false;

export function getSequelizeInstance(): Sequelize {
  if (!sequelizeInstance) {
    sequelizeInstance = createSequelizeInstance();
  }

  return sequelizeInstance;
}

export const sequelize = getSequelizeInstance();

export async function initializeDatabase(environment: string = process.env.NODE_ENV ?? 'development'): Promise<Sequelize> {
  const instance = sequelizeInstance ?? createSequelizeInstance(environment);
  if (!sequelizeInstance) {
    sequelizeInstance = instance;
  }

  await instance.authenticate();
  getDatabaseModels();

  return instance;
}

export function getDatabaseModels(): ModelRegistry {
  const instance = getSequelizeInstance();
  if (!modelRegistry) modelRegistry = registerModels(instance);
  return modelRegistry;
}

export async function closeDatabase(): Promise<void> {
  if (sequelizeInstance) {
    await sequelizeInstance.close();
    sequelizeInstance = null;
    modelRegistry = null;
  }
}

export function registerGracefulShutdown(): void {
  if (shutdownHandlersRegistered) {
    return;
  }

  const shutdown = async (): Promise<void> => {
    await closeDatabase();
    process.exit(0);
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  shutdownHandlersRegistered = true;
}
