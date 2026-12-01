import type { EmbeddingService } from '../../embeddings/embedding.service.js';

export const KNOWLEDGE_SCOPES = ['USER', 'PROJECT', 'CONVERSATION', 'SYSTEM'] as const;
export type KnowledgeScope = typeof KNOWLEDGE_SCOPES[number];

export const KNOWLEDGE_SOURCE_TYPES = ['UPLOAD', 'DOCUMENT', 'URL', 'DATABASE', 'API', 'SYSTEM', 'IMPORTED'] as const;
export type KnowledgeSourceType = typeof KNOWLEDGE_SOURCE_TYPES[number] | (string & {});

export const KNOWLEDGE_SOURCE_STATUSES = ['ACTIVE', 'DISABLED', 'ARCHIVED'] as const;
export type KnowledgeSourceStatus = typeof KNOWLEDGE_SOURCE_STATUSES[number];

export const KNOWLEDGE_DOCUMENT_STATUSES = ['PENDING', 'PROCESSING', 'READY', 'PROCESSED', 'FAILED', 'ARCHIVED', 'DELETED'] as const;
export type KnowledgeDocumentStatus = typeof KNOWLEDGE_DOCUMENT_STATUSES[number];
export const KNOWLEDGE_DOCUMENT_VERSION_STATUSES = ['PENDING', 'PROCESSING', 'READY', 'FAILED', 'ARCHIVED', 'DELETED'] as const;
export type KnowledgeDocumentVersionStatus = typeof KNOWLEDGE_DOCUMENT_VERSION_STATUSES[number];

export type KnowledgeJsonValue =
  | null
  | boolean
  | number
  | string
  | KnowledgeJsonValue[]
  | { [key: string]: KnowledgeJsonValue };

export type KnowledgeMetadata = Record<string, KnowledgeJsonValue>;

export interface KnowledgeSource {
  id: string;
  ownerId: string;
  scope: KnowledgeScope;
  name: string;
  description: string | null;
  sourceType: KnowledgeSourceType;
  status: KnowledgeSourceStatus;
  metadata: KnowledgeMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeDocument {
  id: string;
  sourceId: string;
  ownerId: string;
  scope: KnowledgeScope;
  title: string;
  contentType: string;
  status: KnowledgeDocumentStatus;
  version: number;
  isCurrent: boolean;
  contentHash: string;
  metadata: KnowledgeMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  documentVersion: number;
  sequence: number;
  content: string;
  contentHash: string;
  metadata: KnowledgeMetadata;
  tokenEstimate: number;
  createdAt: string;
}

export interface KnowledgeCitation {
  sourceId: string;
  documentId: string;
  documentVersion: number;
  chunkId: string;
  title: string;
  location?: string;
}

export interface KnowledgeProvenance extends KnowledgeCitation {
  sourceType: KnowledgeSourceType;
  contentHash: string;
}

export interface RetrievalResult {
  chunkId: string;
  documentId: string;
  documentVersion: number;
  sourceId: string;
  ownerId: string;
  scope: KnowledgeScope;
  projectId?: string;
  conversationId?: string;
  documentIsCurrent: boolean;
  content: string;
  score: number;
  rank: number;
  metadata: KnowledgeMetadata;
  provenance: KnowledgeProvenance;
}

export interface RetrievalMetadataFilters {
  sourceId?: string;
  sourceType?: KnowledgeSourceType;
  contentTypes?: string[];
  tags?: string[];
  createdAfter?: string;
  createdBefore?: string;
  documentVersion?: number;
  metadataEquals?: Record<string, string | number | boolean>;
}

export interface RetrievalQueryInput {
  query: string;
  scope: KnowledgeScope;
  projectId?: string;
  conversationId?: string;
  topK?: number;
  filters?: RetrievalMetadataFilters;
  scoreThreshold?: number;
}

export interface AuthenticatedKnowledgeContext {
  userId: string;
  requestId: string;
  executionId: string;
}

export interface RetrievalQuery extends AuthenticatedKnowledgeContext {
  query: string;
  scope: KnowledgeScope;
  projectId?: string;
  conversationId?: string;
  topK: number;
  filters: RetrievalMetadataFilters;
  scoreThreshold: number;
  currentVersionOnly: true;
}

export interface KnowledgeScopeAuthorization {
  assertCanAccess(context: AuthenticatedKnowledgeContext, scope: KnowledgeScope, ids: {
    projectId?: string;
    conversationId?: string;
  }): Promise<void>;
}

export interface RetrievalStrategy {
  retrieve(query: RetrievalQuery): Promise<RetrievalResult[]>;
}

export interface VectorSearchRequest {
  embedding: number[];
  topK: number;
  scoreThreshold: number;
  scope: KnowledgeScope;
  userId: string;
  projectId?: string;
  conversationId?: string;
  filters: RetrievalMetadataFilters;
  currentVersionOnly: true;
}

export interface VectorStore {
  upsert(chunks: readonly { chunk: KnowledgeChunk; embedding: number[] }[]): Promise<void>;
  delete(chunkIds: readonly string[]): Promise<void>;
  get(chunkId: string): Promise<KnowledgeChunk | null>;
  search(request: VectorSearchRequest): Promise<RetrievalResult[]>;
}

export interface KnowledgeContextItem {
  content: string;
  trust: 'UNTRUSTED_REFERENCE';
  citation: KnowledgeCitation;
  score: number;
  rank: number;
}

export interface KnowledgeContext {
  items: KnowledgeContextItem[];
  characterCount: number;
  truncated: boolean;
}

export interface RagLimits {
  enabled: boolean;
  maxTopK: number;
  defaultTopK: number;
  scoreThreshold: number;
  maxContextChars: number;
  maxResults: number;
  maxDocumentSize: number;
  retrievalTimeoutMs: number;
}

export type RagEmbeddingService = Pick<EmbeddingService, 'embed'>;
