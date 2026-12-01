import { AppError } from '../../errors/app-error.js';
import type { ProjectStatus } from '../../database/models/project.model.js';
import type { ProjectRecord, ProjectRepositoryPort } from './project.repository.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pageSize = 100;

export interface ProjectDTO {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
}

export class ProjectService {
  constructor(private readonly repository: ProjectRepositoryPort) {}

  async listProjects(userId: string, options: unknown): Promise<ProjectDTO[]> {
    requireUuid(userId, 'Authenticated user context is invalid.');
    const parsed = parseListOptions(options);
    if (!await this.repository.userExists(userId)) throw ownerNotFound();
    const projects = await this.repository.listOwned(userId, parsed.status, parsed.limit);
    return projects.map(toDTO);
  }

  async createProject(userId: string, request: unknown): Promise<ProjectDTO> {
    requireUuid(userId, 'Authenticated user context is invalid.');
    const input = parseCreateInput(request);
    if (!await this.repository.userExists(userId)) throw ownerNotFound();
    return toDTO(await this.repository.create({
      ownerId: userId,
      name: input.name,
      description: input.description
    }));
  }

  async getProject(userId: string, projectId: string): Promise<ProjectDTO> {
    requireIdentifiers(userId, projectId);
    const project = await this.repository.getOwned(userId, projectId);
    if (!project) throw projectNotFound();
    return toDTO(project);
  }

  async updateProject(userId: string, projectId: string, request: unknown): Promise<ProjectDTO> {
    requireIdentifiers(userId, projectId);
    const input = parseUpdateInput(request);
    const project = await this.repository.updateOwned(userId, projectId, input);
    if (project) return toDTO(project);
    const current = await this.repository.getOwned(userId, projectId);
    if (!current) throw projectNotFound();
    throw new AppError(409, 'PROJECT_ARCHIVED', 'Archived projects cannot be updated.');
  }

  async setProjectStatus(userId: string, projectId: string, status: ProjectStatus): Promise<ProjectDTO> {
    requireIdentifiers(userId, projectId);
    const project = await this.repository.setOwnedStatus(userId, projectId, status);
    if (!project) throw projectNotFound();
    return toDTO(project);
  }
}

function parseListOptions(value: unknown): { status?: ProjectStatus; limit: number } {
  const options = asRecord(value, 'Project list options must be an object.');
  rejectUnknownFields(options, ['status', 'limit']);
  let status: ProjectStatus | undefined;
  if (options.status !== undefined) {
    if (options.status !== 'active' && options.status !== 'archived') {
      throw validationError('Project status filter is invalid.');
    }
    status = options.status;
  }
  let limit = 100;
  if (options.limit !== undefined) {
    const parsedLimit = typeof options.limit === 'string' && /^\d{1,3}$/.test(options.limit)
      ? Number(options.limit)
      : options.limit;
    if (typeof parsedLimit !== 'number' || !Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > pageSize) {
      throw validationError(`Project limit must be an integer from 1 to ${pageSize}.`);
    }
    limit = parsedLimit;
  }
  return { ...(status ? { status } : {}), limit };
}

function parseCreateInput(value: unknown): { name: string; description: string | null } {
  const input = asRecord(value, 'Request body must be an object.');
  rejectUnknownFields(input, ['name', 'description']);
  const name = parseName(input.name);
  const description = parseDescription(input.description);
  return { name, description };
}

function parseUpdateInput(value: unknown): { name?: string; description?: string | null } {
  const input = asRecord(value, 'Request body must be an object.');
  rejectUnknownFields(input, ['name', 'description']);
  if (Object.keys(input).length === 0) throw validationError('At least one project field is required.');
  return {
    ...('name' in input ? { name: parseName(input.name) } : {}),
    ...('description' in input ? { description: parseDescription(input.description) } : {})
  };
}

function parseName(value: unknown): string {
  if (typeof value !== 'string') throw validationError('Project name must be a string.');
  const name = value.trim();
  if (!name || name.length > 200) throw validationError('Project name must contain 1-200 characters.');
  return name;
}

function parseDescription(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > 4000) {
    throw validationError('Project description must contain at most 4000 characters.');
  }
  return value.trim() || null;
}

function asRecord(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw validationError(message);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw validationError(message);
  return value as Record<string, unknown>;
}

function rejectUnknownFields(value: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    throw validationError('Request contains unsupported fields.');
  }
}

function requireIdentifiers(userId: string, projectId: string): void {
  requireUuid(userId, 'Authenticated user context is invalid.');
  requireUuid(projectId, 'Project ID is invalid.');
}

function requireUuid(value: string, message: string): void {
  if (!uuidPattern.test(value)) throw new AppError(401, 'UNAUTHORIZED', message);
}

function toDTO(project: ProjectRecord): ProjectDTO {
  return {
    id: project.id,
    ownerId: project.ownerId,
    name: project.name,
    description: project.description,
    status: project.status,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString()
  };
}

function validationError(message: string): AppError {
  return new AppError(400, 'PROJECT_VALIDATION_ERROR', message);
}

function ownerNotFound(): AppError {
  return new AppError(404, 'PROJECT_OWNER_NOT_FOUND', 'Project owner was not found.');
}

function projectNotFound(): AppError {
  return new AppError(404, 'PROJECT_NOT_FOUND', 'Project was not found.');
}
