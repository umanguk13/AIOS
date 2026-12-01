import { UniqueConstraintError } from 'sequelize';
import { AppError } from '../../errors/app-error.js';
import {
  MEMORY_SCOPES,
  MEMORY_SOURCES,
  MEMORY_STATUSES,
  MEMORY_TYPES,
  type JsonValue,
  type Memory
} from '../../database/models/memory.model.js';
import type { MemoryRepositoryPort, UpdateMemoryRecord } from './memory.repository.js';
import type {
  CreateMemoryInput,
  MemoryContext,
  MemoryContextService,
  MemoryCursor,
  MemoryListOptions,
  MemoryOverview,
  MemoryPage,
  MemoryRequestContext,
  MemoryResponse,
  UpdateMemoryInput
} from './memory.types.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const secretMetadataKey = /(password|passwd|secret|token|credential|api[_-]?key|cookie|authorization)/i;

export interface MemoryServiceLimits {
  maxItems: number;
  maxValueSize: number;
  maxDescriptionSize: number;
  maxMetadataSize: number;
}

export class MemoryService implements MemoryContextService {
  constructor(
    private readonly repository: MemoryRepositoryPort,
    private readonly limits: MemoryServiceLimits
  ) {}

  async createMemory(userId: string, request: unknown, context: MemoryRequestContext): Promise<MemoryResponse> {
    requireUuid(userId, 'Authenticated user context is invalid.');
    const input = parseCreateInput(request, this.limits);
    validateOwnershipShape(input);

    if (input.scope === 'PROJECT' && !await this.repository.projectOwnedBy(input.projectId!, userId, context)) {
      throw notFound();
    }
    if (input.scope === 'CONVERSATION' && !await this.repository.conversationOwnedBy(input.conversationId!, userId, context)) {
      throw notFound();
    }

    try {
      const memory = await this.repository.create({
        userId,
        projectId: input.projectId ?? null,
        conversationId: input.conversationId ?? null,
        scope: input.scope,
        type: input.type,
        key: normalizeMemoryKey(input.key),
        value: input.value,
        description: input.description?.trim() || null,
        status: 'ACTIVE',
        source: input.source,
        confidence: input.confidence ?? 1,
        importance: input.importance ?? 0.5,
        metadata: input.metadata ?? {},
        expiresAt: parseExpiration(input.expiresAt)
      }, context);
      return toMemoryResponse(memory);
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new AppError(409, 'MEMORY_CONFLICT', 'An active memory already exists for this scope and key.');
      }
      throw error;
    }
  }

  async getMemory(userId: string, memoryId: string, context: MemoryRequestContext): Promise<MemoryResponse> {
    requireUuid(userId, 'Authenticated user context is invalid.');
    requireUuid(memoryId, 'Memory ID is invalid.');
    const memory = await this.repository.getOwnedById(userId, memoryId, context);
    if (!memory) throw notFound();
    return toMemoryResponse(memory);
  }

  async getOverview(userId: string, context: MemoryRequestContext): Promise<MemoryOverview> {
    requireUuid(userId, 'Authenticated user context is invalid.');
    const records = await this.repository.getOverview(userId, new Date(), 5, context);
    return {
      totalCount: records.totalCount,
      activeCount: records.activeCount,
      archivedCount: records.archivedCount,
      inactiveOrExpiredCount: Math.max(0, records.totalCount - records.activeCount - records.archivedCount),
      byType: records.byType,
      recentlyUpdated: records.recentlyUpdated.map(toMemoryResponse)
    };
  }

  async listMemories(userId: string, options: unknown, context: MemoryRequestContext): Promise<MemoryPage> {
    requireUuid(userId, 'Authenticated user context is invalid.');
    const validated = validateListOptions(options, this.limits.maxItems);
    if (validated.projectId && !await this.repository.projectOwnedBy(validated.projectId, userId, context)) throw notFound();
    if (validated.conversationId && !await this.repository.conversationOwnedBy(validated.conversationId, userId, context)) throw notFound();
    const cursor = validated.cursor ? decodeCursor(validated.cursor) : undefined;
    const rows = await this.repository.list(
      userId,
      validated,
      cursor,
      validated.limit + 1,
      new Date(),
      context
    );
    const hasMore = rows.length > validated.limit;
    const items = rows.slice(0, validated.limit).map(toMemoryResponse);
    return {
      items,
      nextCursor: hasMore && items.length ? encodeCursor(items[items.length - 1]) : null
    };
  }

  async updateMemory(
    userId: string,
    memoryId: string,
    request: unknown,
    context: MemoryRequestContext
  ): Promise<MemoryResponse> {
    requireUuid(userId, 'Authenticated user context is invalid.');
    requireUuid(memoryId, 'Memory ID is invalid.');
    const memory = await this.repository.getOwnedById(userId, memoryId, context);
    if (!memory) throw notFound();
    if (memory.status === 'ARCHIVED') throw new AppError(409, 'MEMORY_ARCHIVED', 'Archived memory cannot be updated.');
    const input = parseUpdateInput(request, this.limits);
    const values: UpdateMemoryRecord = {
      ...(input.value === undefined ? {} : { value: input.value }),
      ...(input.description === undefined ? {} : { description: input.description?.trim() || null }),
      ...(input.confidence === undefined ? {} : { confidence: input.confidence }),
      ...(input.importance === undefined ? {} : { importance: input.importance }),
      ...(input.expiresAt === undefined ? {} : { expiresAt: parseExpiration(input.expiresAt) }),
      ...(input.metadata === undefined ? {} : { metadata: input.metadata })
    };
    const updated = await this.repository.updateOwned(userId, memoryId, values, context);
    if (!updated) {
      const current = await this.repository.getOwnedById(userId, memoryId, context);
      if (!current) throw notFound();
      throw new AppError(409, 'MEMORY_ARCHIVED', 'Archived memory cannot be updated.');
    }
    return toMemoryResponse(updated);
  }

  async archiveMemory(userId: string, memoryId: string, context: MemoryRequestContext): Promise<MemoryResponse> {
    requireUuid(userId, 'Authenticated user context is invalid.');
    requireUuid(memoryId, 'Memory ID is invalid.');
    const memory = await this.repository.archiveOwned(userId, memoryId, context);
    if (!memory) throw notFound();
    return toMemoryResponse(memory);
  }

  async restoreMemory(userId: string, memoryId: string, context: MemoryRequestContext): Promise<MemoryResponse> {
    requireUuid(userId, 'Authenticated user context is invalid.');
    requireUuid(memoryId, 'Memory ID is invalid.');
    const existing = await this.repository.getOwnedById(userId, memoryId, context);
    if (!existing) throw notFound();
    if (existing.status === 'ACTIVE') return toMemoryResponse(existing);
    if (existing.status !== 'ARCHIVED') {
      throw new AppError(409, 'MEMORY_NOT_ARCHIVED', 'Only archived memories can be restored.');
    }

    try {
      const restored = await this.repository.restoreOwned(userId, memoryId, context);
      if (restored) return toMemoryResponse(restored);
      const current = await this.repository.getOwnedById(userId, memoryId, context);
      if (!current) throw notFound();
      if (current.status === 'ACTIVE') return toMemoryResponse(current);
      throw new AppError(409, 'MEMORY_NOT_ARCHIVED', 'Memory could not be restored from its current status.');
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new AppError(409, 'MEMORY_CONFLICT', 'An active memory already exists for this scope and key.');
      }
      throw error;
    }
  }

  async getRelevantMemory(context: MemoryContext): Promise<MemoryResponse[]> {
    if (context.scope === 'PROJECT' && !context.projectId) {
      throw new AppError(400, 'MEMORY_SCOPE_INVALID', 'Project context requires a project ID.');
    }
    if (context.scope === 'CONVERSATION' && !context.conversationId) {
      throw new AppError(400, 'MEMORY_SCOPE_INVALID', 'Conversation context requires a conversation ID.');
    }
    const page = await this.listMemories(context.userId, {
      scope: context.scope,
      ...(context.projectId ? { projectId: context.projectId } : {}),
      ...(context.conversationId ? { conversationId: context.conversationId } : {}),
      status: 'ACTIVE',
      limit: context.limit
    }, { requestId: context.requestId });
    return page.items;
  }
}

export function normalizeMemoryKey(key: string): string {
  if (typeof key !== 'string') throw validationError('Memory key must be a string.');
  const normalized = key.normalize('NFKC').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized.length > 128 || !/^[a-z0-9][a-z0-9_.-]{0,127}$/.test(normalized)) {
    throw validationError('Memory key must contain 1-128 normalized ASCII letters, numbers, dots, underscores, or hyphens.');
  }
  return normalized;
}

function parseCreateInput(request: unknown, limits: MemoryServiceLimits): CreateMemoryInput {
  const body = asRecord(request, 'Request body must be a JSON object.');
  const allowed = [
    'scope', 'type', 'key', 'value', 'source', 'projectId', 'conversationId',
    'description', 'confidence', 'importance', 'expiresAt', 'metadata'
  ];
  rejectUnknownFields(body, allowed);
  if (!isOneOf(body.scope, MEMORY_SCOPES)) throw new AppError(400, 'MEMORY_SCOPE_INVALID', 'Memory scope is invalid.');
  if (!isOneOf(body.type, MEMORY_TYPES)) throw validationError('Memory type is invalid.');
  if (!isOneOf(body.source, MEMORY_SOURCES)) throw validationError('Memory source is invalid.');
  if (typeof body.key !== 'string') throw validationError('Memory key must be a string.');
  normalizeMemoryKey(body.key);
  const value = requireJsonValue(body.value, 'Memory value is invalid.');
  if (value === null) throw validationError('Memory value cannot be null.');
  enforceJsonSize(value, limits.maxValueSize, 'Memory value exceeds the configured size limit.');
  const description = optionalDescription(body.description, limits.maxDescriptionSize);
  const confidence = optionalUnitInterval(body.confidence, 'confidence');
  const importance = optionalUnitInterval(body.importance, 'importance');
  const expiresAt = optionalExpiration(body.expiresAt);
  const metadata = optionalMetadata(body.metadata, limits.maxMetadataSize);
  const projectId = optionalUuid(body.projectId, 'Project ID is invalid.');
  const conversationId = optionalUuid(body.conversationId, 'Conversation ID is invalid.');

  return {
    scope: body.scope,
    type: body.type,
    key: body.key,
    value,
    source: body.source,
    ...(projectId === undefined ? {} : { projectId }),
    ...(conversationId === undefined ? {} : { conversationId }),
    ...(description === undefined ? {} : { description }),
    ...(confidence === undefined ? {} : { confidence }),
    ...(importance === undefined ? {} : { importance }),
    ...(expiresAt === undefined ? {} : { expiresAt }),
    ...(metadata === undefined ? {} : { metadata })
  };
}

function parseUpdateInput(request: unknown, limits: MemoryServiceLimits): UpdateMemoryInput {
  const body = asRecord(request, 'Request body must be a JSON object.');
  rejectUnknownFields(body, ['value', 'description', 'confidence', 'importance', 'expiresAt', 'metadata']);
  if (Object.keys(body).length === 0) throw validationError('At least one mutable memory field is required.');
  let value: JsonValue | undefined;
  if ('value' in body) {
    value = requireJsonValue(body.value, 'Memory value is invalid.');
    if (value === null) throw validationError('Memory value cannot be null.');
    enforceJsonSize(value, limits.maxValueSize, 'Memory value exceeds the configured size limit.');
  }
  const description = optionalDescription(body.description, limits.maxDescriptionSize);
  const confidence = optionalUnitInterval(body.confidence, 'confidence');
  const importance = optionalUnitInterval(body.importance, 'importance');
  const expiresAt = optionalExpiration(body.expiresAt);
  const metadata = optionalMetadata(body.metadata, limits.maxMetadataSize);
  return {
    ...(value === undefined ? {} : { value }),
    ...(!('description' in body) ? {} : { description: description ?? null }),
    ...(confidence === undefined ? {} : { confidence }),
    ...(importance === undefined ? {} : { importance }),
    ...(!('expiresAt' in body) ? {} : { expiresAt: expiresAt ?? null }),
    ...(metadata === undefined ? {} : { metadata })
  };
}

function validateOwnershipShape(input: CreateMemoryInput): void {
  const valid = input.scope === 'USER'
    ? input.projectId === undefined && input.conversationId === undefined
    : input.scope === 'PROJECT'
      ? input.projectId !== undefined && input.conversationId === undefined
      : input.scope === 'CONVERSATION' && input.conversationId !== undefined && input.projectId === undefined;
  if (!valid) throw new AppError(400, 'MEMORY_SCOPE_INVALID', 'Memory scope and ownership fields are inconsistent.');
}

function validateListOptions(options: unknown, maxItems: number): MemoryListOptions & { limit: number } {
  const raw = asRecord(options, 'Query options are invalid.');
  const allowed = ['scope', 'type', 'status', 'projectId', 'conversationId', 'key', 'limit', 'cursor'];
  rejectUnknownFields(raw, allowed);
  if (raw.scope !== undefined && !isOneOf(raw.scope, MEMORY_SCOPES)) throw new AppError(400, 'MEMORY_SCOPE_INVALID', 'Memory scope is invalid.');
  if (raw.type !== undefined && !isOneOf(raw.type, MEMORY_TYPES)) throw validationError('Memory type is invalid.');
  if (raw.status !== undefined && !isOneOf(raw.status, MEMORY_STATUSES)) throw validationError('Memory status is invalid.');
  if (raw.projectId !== undefined) requireUuid(raw.projectId, 'Project ID is invalid.');
  if (raw.conversationId !== undefined) requireUuid(raw.conversationId, 'Conversation ID is invalid.');
  if (raw.projectId && (raw.scope && raw.scope !== 'PROJECT' || raw.conversationId)) throw new AppError(400, 'MEMORY_SCOPE_INVALID', 'Project filters require project scope only.');
  if (raw.conversationId && raw.scope && raw.scope !== 'CONVERSATION') throw new AppError(400, 'MEMORY_SCOPE_INVALID', 'Conversation filters require conversation scope only.');
  let key: string | undefined;
  if (raw.key !== undefined) {
    if (typeof raw.key !== 'string') throw validationError('Memory key filter is invalid.');
    key = normalizeMemoryKey(raw.key);
  }
  let limit: number;
  if (raw.limit === undefined) {
    limit = Math.min(20, maxItems);
  } else if (typeof raw.limit === 'string' && /^\d+$/.test(raw.limit)) {
    limit = Number(raw.limit);
  } else if (typeof raw.limit === 'number') {
    limit = raw.limit;
  } else {
    throw validationError('limit must be a positive integer.');
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > maxItems) throw validationError(`limit must be between 1 and ${maxItems}.`);
  if (raw.cursor !== undefined && (typeof raw.cursor !== 'string' || raw.cursor.length > 512)) throw validationError('Memory cursor is invalid.');
  return {
    ...(raw.scope === undefined ? {} : { scope: raw.scope }),
    ...(raw.type === undefined ? {} : { type: raw.type }),
    ...(raw.status === undefined ? {} : { status: raw.status }),
    ...(raw.projectId === undefined ? {} : { projectId: raw.projectId }),
    ...(raw.conversationId === undefined ? {} : { conversationId: raw.conversationId }),
    ...(key === undefined ? {} : { key }),
    ...(raw.cursor === undefined ? {} : { cursor: raw.cursor }),
    limit
  };
}

function decodeCursor(encoded: string): MemoryCursor {
  try {
    const decoded: unknown = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    const cursor = asRecord(decoded, 'Memory cursor is invalid.');
    if (Object.keys(cursor).length !== 3 || typeof cursor.importance !== 'number' || !Number.isFinite(cursor.importance)
      || cursor.importance < 0 || cursor.importance > 1 || typeof cursor.updatedAt !== 'string'
      || !Number.isFinite(Date.parse(cursor.updatedAt)) || typeof cursor.id !== 'string' || !uuidPattern.test(cursor.id)) {
      throw validationError('Memory cursor is invalid.');
    }
    return { importance: cursor.importance, updatedAt: cursor.updatedAt, id: cursor.id };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw validationError('Memory cursor is invalid.');
  }
}

function encodeCursor(memory: MemoryResponse): string {
  return Buffer.from(JSON.stringify({
    importance: memory.importance,
    updatedAt: memory.updatedAt,
    id: memory.id
  })).toString('base64url');
}

function toMemoryResponse(memory: Memory): MemoryResponse {
  return {
    id: memory.id,
    userId: memory.userId,
    projectId: memory.projectId,
    conversationId: memory.conversationId,
    scope: memory.scope,
    type: memory.type,
    key: memory.key,
    value: memory.value,
    description: memory.description,
    status: memory.status,
    source: memory.source,
    confidence: memory.confidence,
    importance: memory.importance,
    metadata: memory.metadata,
    expiresAt: memory.expiresAt?.toISOString() ?? null,
    createdAt: memory.createdAt.toISOString(),
    updatedAt: memory.updatedAt.toISOString()
  };
}

function parseExpiration(value: string | Date | null | undefined): Date | null {
  if (value === undefined || value === null) return null;
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (!Number.isFinite(date.getTime())) throw validationError('expiresAt must be a valid timestamp.');
  return date;
}

function optionalExpiration(value: unknown): string | Date | null | undefined {
  if (value === undefined || value === null) return value;
  if (typeof value !== 'string' || value.length > 64 || !Number.isFinite(Date.parse(value))) {
    throw validationError('expiresAt must be a valid timestamp or null.');
  }
  return value;
}

function optionalDescription(value: unknown, maxSize: number): string | null | undefined {
  if (value === undefined || value === null) return value;
  if (typeof value !== 'string' || value.length > maxSize || value.includes('\0')) {
    throw validationError(`description must be a string of at most ${maxSize} characters.`);
  }
  return value;
}

function optionalUnitInterval(value: unknown, name: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw validationError(`${name} must be a finite number between 0 and 1.`);
  }
  return value;
}

function optionalUuid(value: unknown, message: string): string | undefined {
  if (value === undefined) return undefined;
  requireUuid(value, message);
  return value;
}

function requireUuid(value: unknown, message: string): asserts value is string {
  if (typeof value !== 'string' || !uuidPattern.test(value)) throw validationError(message);
}

function optionalMetadata(value: unknown, maxSize: number): Record<string, JsonValue> | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) throw validationError('metadata must be a JSON object.');
  const safe = requireJsonValue(value, 'metadata must contain only safe JSON values.');
  if (safe === null || Array.isArray(safe) || typeof safe !== 'object') throw validationError('metadata must be a JSON object.');
  validateMetadataKeys(safe);
  enforceJsonSize(safe, maxSize, 'metadata exceeds the configured size limit.');
  return safe as Record<string, JsonValue>;
}

function validateMetadataKeys(value: JsonValue): void {
  if (Array.isArray(value)) {
    for (const child of value) validateMetadataKeys(child);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (secretMetadataKey.test(key) || ['__proto__', 'prototype', 'constructor'].includes(key.toLowerCase())) {
      throw validationError('metadata cannot contain credential or prototype-related fields.');
    }
    validateMetadataKeys(child);
  }
}

function requireJsonValue(value: unknown, message: string, depth = 0): JsonValue {
  if (depth > 20) throw validationError('JSON value nesting exceeds the allowed depth.');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map((entry) => requireJsonValue(entry, message, depth + 1));
  if (isRecord(value)) {
    const result: Record<string, JsonValue> = {};
    for (const [key, child] of Object.entries(value)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key.toLowerCase())) throw validationError('JSON object contains an unsafe key.');
      result[key] = requireJsonValue(child, message, depth + 1);
    }
    return result;
  }
  throw validationError(message);
}

function enforceJsonSize(value: JsonValue, maxSize: number, message: string): void {
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > maxSize) throw validationError(message);
}

function isOneOf<T extends readonly string[]>(value: unknown, values: T): value is T[number] {
  return typeof value === 'string' && values.includes(value);
}

function asRecord(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) throw validationError(message);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function rejectUnknownFields(value: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) throw validationError('Request contains unsupported fields.');
}

function validationError(message: string): AppError {
  return new AppError(400, 'MEMORY_VALIDATION_ERROR', message);
}

function notFound(): AppError {
  return new AppError(404, 'MEMORY_NOT_FOUND', 'Memory was not found.');
}
