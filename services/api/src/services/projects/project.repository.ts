import type { ModelRegistry } from '../../database/models/index.js';
import type { ProjectStatus } from '../../database/models/project.model.js';

export interface ProjectRecord {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectRepositoryPort {
  userExists(userId: string): Promise<boolean>;
  listOwned(userId: string, status: ProjectStatus | undefined, limit: number): Promise<ProjectRecord[]>;
  create(values: { ownerId: string; name: string; description: string | null }): Promise<ProjectRecord>;
  getOwned(userId: string, projectId: string): Promise<ProjectRecord | null>;
  updateOwned(
    userId: string,
    projectId: string,
    values: { name?: string; description?: string | null }
  ): Promise<ProjectRecord | null>;
  setOwnedStatus(userId: string, projectId: string, status: ProjectStatus): Promise<ProjectRecord | null>;
}

export class ProjectRepository implements ProjectRepositoryPort {
  constructor(private readonly models: ModelRegistry) {}

  async userExists(userId: string): Promise<boolean> {
    return (await this.models.User.findByPk(userId, { attributes: ['id'] })) !== null;
  }

  listOwned(userId: string, status: ProjectStatus | undefined, limit: number): Promise<ProjectRecord[]> {
    return this.models.Project.findAll({
      where: { ownerId: userId, ...(status ? { status } : {}) },
      order: [['updatedAt', 'DESC'], ['createdAt', 'DESC'], ['id', 'DESC']],
      limit
    });
  }

  create(values: { ownerId: string; name: string; description: string | null }): Promise<ProjectRecord> {
    return this.models.Project.create(values);
  }

  getOwned(userId: string, projectId: string): Promise<ProjectRecord | null> {
    return this.models.Project.findOne({ where: { ownerId: userId, id: projectId } });
  }

  async updateOwned(
    userId: string,
    projectId: string,
    values: { name?: string; description?: string | null }
  ): Promise<ProjectRecord | null> {
    const [updated] = await this.models.Project.update(values, {
      where: { ownerId: userId, id: projectId, status: 'active' }
    });
    return updated ? this.getOwned(userId, projectId) : null;
  }

  async setOwnedStatus(userId: string, projectId: string, status: ProjectStatus): Promise<ProjectRecord | null> {
    await this.models.Project.update({ status }, { where: { ownerId: userId, id: projectId } });
    return this.getOwned(userId, projectId);
  }
}
