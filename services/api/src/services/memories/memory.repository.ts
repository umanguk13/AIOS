import { Op, UniqueConstraintError, type WhereOptions } from 'sequelize';
import type { ModelRegistry } from '../../database/models/index.js';
import { MEMORY_TYPES, type Memory } from '../../database/models/memory.model.js';
import type { MemoryCursor, MemoryListOptions, MemoryRequestContext } from './memory.types.js';
import type { MemoryOverviewRecords } from './memory.types.js';

export interface CreateMemoryRecord {
  userId: string;
  projectId: string | null;
  conversationId: string | null;
  scope: Memory['scope'];
  type: Memory['type'];
  key: string;
  value: Memory['value'];
  description: string | null;
  status: Memory['status'];
  source: Memory['source'];
  confidence: number;
  importance: number;
  metadata: Memory['metadata'];
  expiresAt: Date | null;
}

export interface UpdateMemoryRecord {
  value?: Memory['value'];
  description?: Memory['description'];
  confidence?: Memory['confidence'];
  importance?: Memory['importance'];
  expiresAt?: Memory['expiresAt'];
  metadata?: Memory['metadata'];
}

export interface MemoryRepositoryPort {
  projectOwnedBy(projectId: string, userId: string, context: MemoryRequestContext): Promise<boolean>;
  conversationOwnedBy(conversationId: string, userId: string, context: MemoryRequestContext): Promise<boolean>;
  create(values: CreateMemoryRecord, context: MemoryRequestContext): Promise<Memory>;
  getOwnedById(userId: string, memoryId: string, context: MemoryRequestContext): Promise<Memory | null>;
  list(userId: string, options: Omit<MemoryListOptions, 'cursor' | 'limit'>, cursor: MemoryCursor | undefined, limit: number, now: Date, context: MemoryRequestContext): Promise<Memory[]>;
  getOverview(userId: string, now: Date, recentLimit: number, context: MemoryRequestContext): Promise<MemoryOverviewRecords>;
  updateOwned(userId: string, memoryId: string, values: UpdateMemoryRecord, context: MemoryRequestContext): Promise<Memory | null>;
  archiveOwned(userId: string, memoryId: string, context: MemoryRequestContext): Promise<Memory | null>;
  restoreOwned(userId: string, memoryId: string, context: MemoryRequestContext): Promise<Memory | null>;
}

export class MemoryRepository implements MemoryRepositoryPort {
  constructor(private readonly models: ModelRegistry) {}

  async projectOwnedBy(projectId: string, userId: string, context: MemoryRequestContext): Promise<boolean> {
    void context;
    return (await this.models.Project.findOne({
      where: { id: projectId, ownerId: userId },
      attributes: ['id']
    })) !== null;
  }

  async conversationOwnedBy(conversationId: string, userId: string, context: MemoryRequestContext): Promise<boolean> {
    void context;
    return (await this.models.Conversation.findOne({
      where: { id: conversationId, userId },
      attributes: ['id']
    })) !== null;
  }

  async create(values: CreateMemoryRecord, context: MemoryRequestContext): Promise<Memory> {
    void context;
    return this.models.Memory.create(values);
  }

  async getOwnedById(userId: string, memoryId: string, context: MemoryRequestContext): Promise<Memory | null> {
    void context;
    return this.models.Memory.findOne({ where: { id: memoryId, userId } });
  }

  async list(
    userId: string,
    options: Omit<MemoryListOptions, 'cursor' | 'limit'>,
    cursor: MemoryCursor | undefined,
    limit: number,
    now: Date,
    context: MemoryRequestContext
  ): Promise<Memory[]> {
    void context;
    const where: WhereOptions = {
      userId,
      ...(options.scope ? { scope: options.scope } : {}),
      ...(options.type ? { type: options.type } : {}),
      ...(options.status ? { status: options.status } : {}),
      ...(options.projectId ? { projectId: options.projectId } : {}),
      ...(options.conversationId ? { conversationId: options.conversationId } : {}),
      ...(options.key ? { key: options.key } : {})
    };
    const conditions: WhereOptions[] = [];
    if (options.status === 'ACTIVE') {
      conditions.push({
        [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gte]: now } }]
      });
    }
    if (cursor) {
      conditions.push({
        [Op.or]: [
          { importance: { [Op.lt]: cursor.importance } },
          { importance: cursor.importance, updatedAt: { [Op.lt]: new Date(cursor.updatedAt) } },
          { importance: cursor.importance, updatedAt: new Date(cursor.updatedAt), id: { [Op.gt]: cursor.id } }
        ]
      });
    }
    return this.models.Memory.findAll({
      where: conditions.length ? { ...where, [Op.and]: conditions } : where,
      order: [['importance', 'DESC'], ['updatedAt', 'DESC'], ['id', 'ASC']],
      limit
    });
  }

  async getOverview(
    userId: string,
    now: Date,
    recentLimit: number,
    context: MemoryRequestContext
  ): Promise<MemoryOverviewRecords> {
    void context;
    const typeCounts = await Promise.all(MEMORY_TYPES.map(async (type) => ({
      type,
      count: await this.models.Memory.count({ where: { userId, type } })
    })));
    const byType: Partial<Record<Memory['type'], number>> = {};
    for (const { type, count } of typeCounts) byType[type] = count;

    const [activeCount, archivedCount, recentlyUpdated] = await Promise.all([
      this.models.Memory.count({
        where: {
          userId,
          status: 'ACTIVE',
          [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gte]: now } }]
        }
      }),
      this.models.Memory.count({ where: { userId, status: 'ARCHIVED' } }),
      this.models.Memory.findAll({
        where: { userId },
        order: [['updatedAt', 'DESC'], ['id', 'ASC']],
        limit: recentLimit
      })
    ]);

    return {
      totalCount: typeCounts.reduce((total, item) => total + item.count, 0),
      activeCount,
      archivedCount,
      byType,
      recentlyUpdated
    };
  }

  async updateOwned(
    userId: string,
    memoryId: string,
    values: UpdateMemoryRecord,
    context: MemoryRequestContext
  ): Promise<Memory | null> {
    void context;
    const [updated] = await this.models.Memory.update(values, {
      where: { id: memoryId, userId, status: { [Op.ne]: 'ARCHIVED' } }
    });
    return updated ? this.getOwnedById(userId, memoryId, context) : null;
  }

  async archiveOwned(userId: string, memoryId: string, context: MemoryRequestContext): Promise<Memory | null> {
    void context;
    await this.models.Memory.update(
      { status: 'ARCHIVED' },
      { where: { id: memoryId, userId, status: { [Op.ne]: 'ARCHIVED' } } }
    );
    return this.getOwnedById(userId, memoryId, context);
  }

  async restoreOwned(userId: string, memoryId: string, context: MemoryRequestContext): Promise<Memory | null> {
    void context;
    await this.models.Memory.update(
      { status: 'ACTIVE' },
      { where: { id: memoryId, userId, status: 'ARCHIVED' } }
    );
    return this.getOwnedById(userId, memoryId, context);
  }
}

export { UniqueConstraintError };
