import { AppError } from '../errors/app-error.js';

export function requireObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw AppError.validation('Request body must be an object.');
  }

  return value as Record<string, unknown>;
}

export function allowOnlyFields(value: Record<string, unknown>, allowed: readonly string[]): void {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw AppError.validation('Request contains unsupported fields.');
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function parseIdPage(query: Record<string, unknown>) {
  const { limit = '25', cursor } = query;
  if (typeof limit !== 'string' || !/^(?:[1-9]\d?|100)$/.test(limit)) throw AppError.validation('limit must be 1-100.');
  if (cursor !== undefined && !isUuid(cursor)) throw AppError.validation('Invalid cursor.');
  return { limit: Number(limit), cursor };
}

export function idPage<T extends { id: string }>(rows: T[], limit: number) {
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? items[limit - 1].id : null };
}
