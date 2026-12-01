import type { ModelRegistry } from '../../database/models/index.js';
import type { Memory } from '../../database/models/memory.model.js';
import type { MemoryEmbedding } from '../../database/models/memory-embedding.model.js';

export interface CreateMemoryEmbeddingRecord {
  userId: string;
  memoryId: string;
  sourceType: 'MEMORY';
  sourceId: string;
  provider: string;
  model: string;
  dimensions: number;
  vector: number[];
  contentHash: string;
  embeddingVersion: string;
  metadata: Record<string, string | number | boolean>;
}

export interface MemoryEmbeddingRepositoryPort {
  getOwnedMemory(userId: string, memoryId: string): Promise<Memory | null>;
  create(values: CreateMemoryEmbeddingRecord): Promise<MemoryEmbedding>;
  getById(userId: string, embeddingId: string): Promise<MemoryEmbedding | null>;
}

export class MemoryEmbeddingRepository implements MemoryEmbeddingRepositoryPort {
  constructor(private readonly models: ModelRegistry) {}

  getOwnedMemory(userId: string, memoryId: string): Promise<Memory | null> {
    return this.models.Memory.findOne({ where: { id: memoryId, userId } });
  }

  create(values: CreateMemoryEmbeddingRecord): Promise<MemoryEmbedding> {
    return this.models.MemoryEmbedding.create(values);
  }

  getById(userId: string, embeddingId: string): Promise<MemoryEmbedding | null> {
    return this.models.MemoryEmbedding.findOne({ where: { id: embeddingId, userId } });
  }
}
