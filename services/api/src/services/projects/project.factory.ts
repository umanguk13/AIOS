import { getDatabaseModels } from '../../database/sequelize.js';
import { ProjectRepository } from './project.repository.js';
import { ProjectService } from './project.service.js';

export function createConfiguredProjectService(): ProjectService {
  return new ProjectService(new ProjectRepository(getDatabaseModels()));
}
