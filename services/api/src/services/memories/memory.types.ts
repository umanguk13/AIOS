import type {
  JsonValue,
  MemoryScope,
  MemorySource,
  MemoryStatus,
  MemoryType
} from '../../database/models/memory.model.js';
import type { Memory } from '../../database/models/memory.model.js';

export interface MemoryRequestContext {
  requestId: string;
}

export interface CreateMemoryInput {
  scope: MemoryScope;
  type: MemoryType;
  key: string;
  value: JsonValue;
  source: MemorySource;
  projectId?: string;
  conversationId?: string;
  description?: string | null;
  confidence?: number;
  importance?: number;
  expiresAt?: string | Date | null;
  metadata?: Record<string, JsonValue>;
}

export interface UpdateMemoryInput {
  value?: JsonValue;
  description?: string | null;
  confidence?: number;
  importance?: number;
  expiresAt?: string | Date | null;
  metadata?: Record<string, JsonValue>;
}

export interface MemoryListOptions {
  scope?: MemoryScope;
  type?: MemoryType;
  status?: MemoryStatus;
  projectId?: string;
  conversationId?: string;
  key?: string;
  limit?: number;
  cursor?: string;
}

export interface MemoryCursor {
  importance: number;
  updatedAt: string;
  id: string;
}

export interface MemoryResponse {
  id: string;
  userId: string;
  projectId: string | null;
  conversationId: string | null;
  scope: MemoryScope;
  type: MemoryType;
  key: string;
  value: JsonValue;
  description: string | null;
  status: MemoryStatus;
  source: MemorySource;
  confidence: number;
  importance: number;
  metadata: Record<string, JsonValue>;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryPage {
  items: MemoryResponse[];
  nextCursor: string | null;
}

export interface MemoryOverview {
  totalCount: number;
  activeCount: number;
  archivedCount: number;
  inactiveOrExpiredCount: number;
  byType: Partial<Record<MemoryType, number>>;
  recentlyUpdated: MemoryResponse[];
}

export interface MemoryOverviewRecords {
  totalCount: number;
  activeCount: number;
  archivedCount: number;
  byType: Partial<Record<MemoryType, number>>;
  recentlyUpdated: Memory[];
}

export interface MemoryContext {
  userId: string;
  scope: MemoryScope;
  projectId?: string;
  conversationId?: string;
  limit?: number;
  requestId: string;
  executionId?: string;
}

export interface MemoryContextService {
  getRelevantMemory(context: MemoryContext): Promise<MemoryResponse[]>;
}
