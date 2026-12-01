export type MemoryScope = 'USER' | 'PROJECT' | 'CONVERSATION';
export type MemoryType =
  | 'USER_PREFERENCE'
  | 'USER_FACT'
  | 'PROJECT_FACT'
  | 'PROJECT_PREFERENCE'
  | 'TASK_CONTEXT'
  | 'SYSTEM_CONTEXT';
export type MemoryStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type MemorySource = 'USER_EXPLICIT' | 'SYSTEM_CREATED' | 'ASSISTANT_SUGGESTED' | 'IMPORTED';
export type MemoryValue = string | number | boolean | null | MemoryValue[] | { [key: string]: MemoryValue };

export interface MemoryDTO {
  id: string;
  userId: string;
  projectId: string | null;
  conversationId: string | null;
  scope: MemoryScope;
  type: MemoryType;
  key: string;
  value: MemoryValue;
  description: string | null;
  status: MemoryStatus;
  source: MemorySource;
  confidence: number;
  importance: number;
  metadata: Record<string, MemoryValue>;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryPageDTO {
  items: MemoryDTO[];
  nextCursor: string | null;
}

export interface MemoryOverviewDTO {
  totalCount: number;
  activeCount: number;
  archivedCount: number;
  inactiveOrExpiredCount: number;
  byType: Partial<Record<MemoryType, number>>;
  recentlyUpdated: MemoryDTO[];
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

export interface CreateMemoryRequest {
  scope: MemoryScope;
  type: MemoryType;
  key: string;
  value: MemoryValue;
  source: MemorySource;
  projectId?: string;
  conversationId?: string;
  description?: string | null;
  confidence?: number;
  importance?: number;
  expiresAt?: string | null;
  metadata?: Record<string, MemoryValue>;
}

export interface UpdateMemoryRequest {
  value?: MemoryValue;
  description?: string | null;
  confidence?: number;
  importance?: number;
  expiresAt?: string | null;
  metadata?: Record<string, MemoryValue>;
}
