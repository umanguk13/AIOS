import { createHash } from 'node:crypto';
import { AppError } from '../../../errors/app-error.js';
import {
  KNOWLEDGE_DOCUMENT_STATUSES,
  KNOWLEDGE_SCOPES,
  KNOWLEDGE_SOURCE_STATUSES,
  type AuthenticatedKnowledgeContext,
  type KnowledgeChunk,
  type KnowledgeDocument,
  type KnowledgeMetadata,
  type KnowledgeScopeAuthorization,
  type KnowledgeSource,
  type RagLimits,
  type RetrievalMetadataFilters,
  type RetrievalQuery,
  type RetrievalResult
} from '../contracts/knowledge.contracts.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sha256Pattern = /^[a-f0-9]{64}$/;
const requestIdPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const documentContentTypePattern = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,63}$/i;
const metadataFilterKeys = new Set([
  'sourceId', 'sourceType', 'contentTypes', 'tags', 'createdAfter',
  'createdBefore', 'documentVersion', 'metadataEquals'
]);

export function validateKnowledgeSource(value: unknown): KnowledgeSource {
  const source = record(value, 'Knowledge source must be an object.');
  assertOnlyKeys(source, [
    'id', 'ownerId', 'scope', 'name', 'description', 'sourceType',
    'status', 'metadata', 'createdAt', 'updatedAt'
  ]);
  assertUuid(source.id, 'Knowledge source ID is invalid.');
  assertUuid(source.ownerId, 'Knowledge source owner is invalid.');
  assertScope(source.scope);
  assertNonEmptyString(source.name, 1, 200, 'Knowledge source name is invalid.');
  if (source.description !== null && (typeof source.description !== 'string' || source.description.length > 2000)) {
    throw invalidQuery('Knowledge source description is invalid.');
  }
  assertNonEmptyString(source.sourceType, 1, 64, 'Knowledge source type is invalid.');
  if (!(KNOWLEDGE_SOURCE_STATUSES as readonly unknown[]).includes(source.status)) {
    throw invalidQuery('Knowledge source status is invalid.');
  }
  validateMetadata(source.metadata);
  assertIsoDate(source.createdAt, 'Knowledge source creation time is invalid.');
  assertIsoDate(source.updatedAt, 'Knowledge source update time is invalid.');
  return source as unknown as KnowledgeSource;
}

export function validateKnowledgeDocument(value: unknown): KnowledgeDocument {
  const document = record(value, 'Knowledge document must be an object.');
  assertOnlyKeys(document, [
    'id', 'sourceId', 'ownerId', 'scope', 'title', 'contentType', 'status',
    'version', 'isCurrent', 'contentHash', 'metadata', 'createdAt', 'updatedAt'
  ]);
  assertUuid(document.id, 'Knowledge document ID is invalid.');
  assertUuid(document.sourceId, 'Knowledge document source ID is invalid.');
  assertUuid(document.ownerId, 'Knowledge document owner is invalid.');
  assertScope(document.scope);
  assertNonEmptyString(document.title, 1, 500, 'Knowledge document title is invalid.');
  if (typeof document.contentType !== 'string' || !documentContentTypePattern.test(document.contentType)) {
    throw invalidQuery('Knowledge document content type is invalid.');
  }
  if (!(KNOWLEDGE_DOCUMENT_STATUSES as readonly unknown[]).includes(document.status)) {
    throw invalidQuery('Knowledge document status is invalid.');
  }
  assertPositiveInteger(document.version, 'Knowledge document version is invalid.');
  if (typeof document.isCurrent !== 'boolean') throw invalidQuery('Knowledge document current-version flag is invalid.');
  assertHash(document.contentHash, 'Knowledge document content hash is invalid.');
  validateMetadata(document.metadata);
  assertIsoDate(document.createdAt, 'Knowledge document creation time is invalid.');
  assertIsoDate(document.updatedAt, 'Knowledge document update time is invalid.');
  return document as unknown as KnowledgeDocument;
}

const DOCUMENT_TRANSITIONS: Readonly<Record<KnowledgeDocument['status'], readonly KnowledgeDocument['status'][]>> = {
  PENDING: ['PROCESSING', 'FAILED', 'ARCHIVED'],
  PROCESSING: ['READY', 'FAILED', 'ARCHIVED'],
  READY: ['PROCESSING', 'ARCHIVED'],
  PROCESSED: ['PROCESSING', 'ARCHIVED'],
  FAILED: ['PROCESSING', 'ARCHIVED'],
  ARCHIVED: ['DELETED'],
  DELETED: []
};

export function canTransitionDocumentStatus(
  current: KnowledgeDocument['status'],
  next: KnowledgeDocument['status']
): boolean {
  return DOCUMENT_TRANSITIONS[current].includes(next);
}

export function validateKnowledgeChunk(value: unknown): KnowledgeChunk {
  const chunk = record(value, 'Knowledge chunk must be an object.');
  assertOnlyKeys(chunk, [
    'id', 'documentId', 'documentVersion', 'sequence', 'content',
    'contentHash', 'metadata', 'tokenEstimate', 'createdAt'
  ]);
  assertUuid(chunk.id, 'Knowledge chunk ID is invalid.');
  assertUuid(chunk.documentId, 'Knowledge chunk document ID is invalid.');
  assertPositiveInteger(chunk.documentVersion, 'Knowledge chunk document version is invalid.');
  assertPositiveInteger(chunk.sequence, 'Knowledge chunk sequence must be a positive 1-based integer.');
  assertNonEmptyString(chunk.content, 1, 1000000, 'Knowledge chunk content is empty or too large.');
  assertHash(chunk.contentHash, 'Knowledge chunk content hash is invalid.');
  if (createHash('sha256').update(chunk.content as string, 'utf8').digest('hex') !== chunk.contentHash) {
    throw invalidQuery('Knowledge chunk content hash does not match its content.');
  }
  validateMetadata(chunk.metadata);
  if (!Number.isSafeInteger(chunk.tokenEstimate) || (chunk.tokenEstimate as number) < 0) {
    throw invalidQuery('Knowledge chunk token estimate is invalid.');
  }
  assertIsoDate(chunk.createdAt, 'Knowledge chunk creation time is invalid.');
  return chunk as unknown as KnowledgeChunk;
}

export function validateRetrievalResult(value: unknown): RetrievalResult {
  const result = record(value, 'Retrieval result must be an object.');
  assertOnlyKeys(result, [
    'chunkId', 'documentId', 'documentVersion', 'sourceId', 'ownerId',
    'scope', 'projectId', 'conversationId', 'documentIsCurrent', 'content',
    'score', 'rank', 'metadata', 'provenance'
  ]);
  for (const key of ['chunkId', 'documentId', 'sourceId', 'ownerId'] as const) {
    assertUuid(result[key], `Retrieval result ${key} is invalid.`);
  }
  assertPositiveInteger(result.documentVersion, 'Retrieval result document version is invalid.');
  assertScope(result.scope);
  if (result.projectId !== undefined) assertUuid(result.projectId, 'Retrieval result project ID is invalid.');
  if (result.conversationId !== undefined) assertUuid(result.conversationId, 'Retrieval result conversation ID is invalid.');
  if (typeof result.documentIsCurrent !== 'boolean' || result.documentIsCurrent !== true) {
    throw invalidQuery('Retrieval results must refer to the current document version.');
  }
  assertNonEmptyString(result.content, 1, 1000000, 'Retrieval result content is invalid.');
  if (typeof result.score !== 'number' || !Number.isFinite(result.score) || result.score < 0 || result.score > 1) {
    throw invalidQuery('Retrieval result score must be between 0 and 1.');
  }
  assertPositiveInteger(result.rank, 'Retrieval result rank must be a positive integer.');
  validateMetadata(result.metadata);
  const provenance = record(result.provenance, 'Retrieval result provenance is invalid.');
  assertOnlyKeys(provenance, [
    'sourceId', 'documentId', 'documentVersion', 'chunkId', 'title',
    'location', 'sourceType', 'contentHash'
  ]);
  for (const key of ['sourceId', 'documentId', 'chunkId'] as const) {
    assertUuid(provenance[key], `Retrieval provenance ${key} is invalid.`);
  }
  assertPositiveInteger(provenance.documentVersion, 'Retrieval provenance version is invalid.');
  assertNonEmptyString(provenance.title, 1, 500, 'Retrieval provenance title is invalid.');
  if (provenance.location !== undefined && (typeof provenance.location !== 'string' || provenance.location.length > 500)) {
    throw invalidQuery('Retrieval provenance location is invalid.');
  }
  assertNonEmptyString(provenance.sourceType, 1, 64, 'Retrieval provenance source type is invalid.');
  assertHash(provenance.contentHash, 'Retrieval provenance content hash is invalid.');
  if (provenance.sourceId !== result.sourceId
    || provenance.documentId !== result.documentId
    || provenance.documentVersion !== result.documentVersion
    || provenance.chunkId !== result.chunkId) {
    throw invalidQuery('Retrieval provenance does not match its chunk and document.');
  }
  return result as unknown as RetrievalResult;
}

export async function normalizeRetrievalQuery(
  input: unknown,
  identity: AuthenticatedKnowledgeContext,
  authorizer: KnowledgeScopeAuthorization,
  limits: Pick<RagLimits, 'enabled' | 'maxTopK' | 'defaultTopK' | 'scoreThreshold'>
): Promise<RetrievalQuery> {
  if (!limits.enabled) throw new AppError(503, 'RAG_DISABLED', 'Knowledge retrieval is disabled.');
  assertUuid(identity.userId, 'Authenticated knowledge owner is invalid.', 'RAG_UNAUTHORIZED');
  if (!requestIdPattern.test(identity.requestId) || !requestIdPattern.test(identity.executionId)) {
    throw invalidQuery('Knowledge request correlation IDs are invalid.');
  }
  const query = record(input, 'Retrieval query must be an object.');
  if ('userId' in query || 'ownerId' in query || 'role' in query) {
    throw new AppError(403, 'RAG_UNAUTHORIZED', 'Identity and role must come from authenticated request context.');
  }
  assertOnlyKeys(query, ['query', 'scope', 'projectId', 'conversationId', 'topK', 'filters', 'scoreThreshold']);
  assertNonEmptyString(query.query, 1, 8000, 'Retrieval query must contain bounded non-empty text.');
  assertScope(query.scope);

  const ids: { projectId?: string; conversationId?: string } = {};
  if (query.scope === 'PROJECT') {
    assertUuid(query.projectId, 'A valid project ID is required for project knowledge.', 'RAG_SCOPE_FORBIDDEN');
    if (query.conversationId !== undefined) throw invalidQuery('Project queries cannot include a conversation ID.');
    ids.projectId = query.projectId as string;
  } else if (query.scope === 'CONVERSATION') {
    assertUuid(query.conversationId, 'A valid conversation ID is required for conversation knowledge.', 'RAG_SCOPE_FORBIDDEN');
    if (query.projectId !== undefined) throw invalidQuery('Conversation queries cannot include a project ID.');
    ids.conversationId = query.conversationId as string;
  } else if (query.projectId !== undefined || query.conversationId !== undefined) {
    throw invalidQuery('Project and conversation IDs are not valid for this knowledge scope.');
  }

  const topK = query.topK ?? limits.defaultTopK;
  if (!Number.isSafeInteger(topK) || (topK as number) < 1 || (topK as number) > limits.maxTopK) {
    throw invalidQuery('Retrieval topK is outside configured limits.');
  }
  const scoreThreshold = query.scoreThreshold ?? limits.scoreThreshold;
  if (typeof scoreThreshold !== 'number' || !Number.isFinite(scoreThreshold) || scoreThreshold < 0 || scoreThreshold > 1) {
    throw invalidQuery('Retrieval score threshold must be between 0 and 1.');
  }
  const filters = validateFilters(query.filters);

  await authorizer.assertCanAccess(identity, query.scope, ids);

  return {
    ...identity,
    query: (query.query as string).trim(),
    scope: query.scope,
    ...ids,
    topK: topK as number,
    filters,
    scoreThreshold,
    currentVersionOnly: true
  };
}

export function validateMetadata(value: unknown): KnowledgeMetadata {
  if (!isRecord(value)) throw invalidQuery('Knowledge metadata must be a JSON object.');
  validateJson(value, 0);
  return value as KnowledgeMetadata;
}

function validateFilters(value: unknown): RetrievalMetadataFilters {
  if (value === undefined) return {};
  const filters = record(value, 'Retrieval filters must be a typed object.');
  assertOnlyKeys(filters, [...metadataFilterKeys]);
  if (filters.sourceId !== undefined) assertUuid(filters.sourceId, 'Retrieval source filter is invalid.');
  if (filters.sourceType !== undefined) assertNonEmptyString(filters.sourceType, 1, 64, 'Retrieval source-type filter is invalid.');
  for (const field of ['contentTypes', 'tags'] as const) {
    if (filters[field] !== undefined && (!Array.isArray(filters[field])
      || filters[field].length > 50
      || !filters[field].every((item) => typeof item === 'string' && item.length > 0 && item.length <= 200))) {
      throw invalidQuery(`Retrieval ${field} filter is invalid.`);
    }
  }
  for (const field of ['createdAfter', 'createdBefore'] as const) {
    if (filters[field] !== undefined) assertIsoDate(filters[field], `Retrieval ${field} filter is invalid.`);
  }
  if (filters.createdAfter && filters.createdBefore
    && Date.parse(filters.createdAfter as string) > Date.parse(filters.createdBefore as string)) {
    throw invalidQuery('Retrieval date range is invalid.');
  }
  if (filters.documentVersion !== undefined) assertPositiveInteger(filters.documentVersion, 'Retrieval document version filter is invalid.');
  if (filters.metadataEquals !== undefined) {
    const equals = record(filters.metadataEquals, 'Metadata equality filters must be a typed key/value object.');
    if (Object.keys(equals).length > 20 || Object.entries(equals).some(([key, item]) =>
      !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key)
      || !(typeof item === 'string' && item.length <= 256 || typeof item === 'boolean' || typeof item === 'number' && Number.isFinite(item))
    )) {
      throw invalidQuery('Metadata equality filters contain an unsupported key or value.');
    }
  }
  return filters as RetrievalMetadataFilters;
}

function validateJson(value: unknown, depth: number): void {
  if (depth > 8) throw invalidQuery('Knowledge metadata nesting is too deep.');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw invalidQuery('Knowledge metadata contains a non-finite number.');
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > 1000) throw invalidQuery('Knowledge metadata collection is too large.');
    value.forEach((item) => validateJson(item, depth + 1));
    return;
  }
  if (!isRecord(value) || Object.keys(value).length > 1000) {
    throw invalidQuery('Knowledge metadata contains an invalid value.');
  }
  for (const [key, item] of Object.entries(value)) {
    if (!key || key.length > 128 || ['__proto__', 'constructor', 'prototype'].includes(key)) {
      throw invalidQuery('Knowledge metadata contains an invalid key.');
    }
    validateJson(item, depth + 1);
  }
}

function assertScope(value: unknown): asserts value is KnowledgeSource['scope'] {
  if (!(KNOWLEDGE_SCOPES as readonly unknown[]).includes(value)) throw invalidQuery('Knowledge scope is invalid.');
}

function assertUuid(value: unknown, message: string, code: 'RAG_INVALID_QUERY' | 'RAG_UNAUTHORIZED' | 'RAG_SCOPE_FORBIDDEN' = 'RAG_INVALID_QUERY'): asserts value is string {
  if (typeof value !== 'string' || !uuidPattern.test(value)) throw new AppError(400, code, message);
}

function assertHash(value: unknown, message: string): asserts value is string {
  if (typeof value !== 'string' || !sha256Pattern.test(value)) throw invalidQuery(message);
}

function assertPositiveInteger(value: unknown, message: string): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) throw invalidQuery(message);
}

function assertNonEmptyString(value: unknown, minimum: number, maximum: number, message: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length < minimum || value.length > maximum) throw invalidQuery(message);
}

function assertIsoDate(value: unknown, message: string): asserts value is string {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) {
    throw invalidQuery(message);
  }
}

function record(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) throw invalidQuery(message);
  return value;
}

function assertOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    throw invalidQuery('Request contains unsupported fields or filters.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidQuery(message: string): AppError {
  return new AppError(400, 'RAG_INVALID_QUERY', message);
}
