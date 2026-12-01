import { getDatabaseModels } from '../../database/sequelize.js';
import type { ApiConfig } from '../../config/env.js';
import { MemoryRepository } from './memory.repository.js';
import { MemoryService } from './memory.service.js';

export function createConfiguredMemoryService(config: ApiConfig): MemoryService {
  return new MemoryService(new MemoryRepository(getDatabaseModels()), {
    maxItems: config.backend.memoryMaxItems,
    maxValueSize: config.backend.memoryMaxValueSize,
    maxDescriptionSize: config.backend.memoryMaxDescriptionSize,
    maxMetadataSize: config.backend.memoryMaxMetadataSize
  });
}
