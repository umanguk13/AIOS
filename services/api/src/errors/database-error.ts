import {
  ForeignKeyConstraintError,
  UniqueConstraintError,
  ValidationError
} from 'sequelize';

import { AppError } from './app-error.js';

export function translateDatabaseError(error: unknown): AppError | null {
  if (error instanceof UniqueConstraintError) {
    return new AppError(409, 'CONFLICT', 'The requested resource conflicts with existing data.');
  }

  if (error instanceof ForeignKeyConstraintError || error instanceof ValidationError) {
    return AppError.validation('The request violates a database constraint.');
  }

  return null;
}
