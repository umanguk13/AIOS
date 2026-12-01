import { Op } from 'sequelize';
import type { ModelRegistry } from '../../database/models/index.js';
import type { Task } from '../../database/models/task.model.js';
import { AppError } from '../../errors/app-error.js';
import { allowOnlyFields, idPage, isUuid, parseIdPage, requireObject } from '../../validation/basic.validation.js';

// Never expose or mutate task records belonging to executable subsystems.
const type = 'workspace_manual';
const attributes = ['id', 'title', 'description', 'status', 'createdAt', 'updatedAt'];

export class ManualTaskService {
  constructor(private readonly models: Pick<ModelRegistry, 'Task' | 'User'>) {}

  async list(userId: string, query: Record<string, unknown>) {
    allowOnlyFields(query, ['limit', 'cursor']);
    const { cursor, limit } = parseIdPage(query);
    const tasks = await this.models.Task.findAll({
      where: { userId, type, ...(cursor ? { id: { [Op.gt]: cursor } } : {}) },
      attributes, limit: limit + 1, order: [['id', 'ASC']]
    });
    return idPage(tasks.map(toDTO), limit);
  }

  async create(userId: string, body: unknown) {
    const input = requireObject(body);
    allowOnlyFields(input, ['title', 'description']);
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    if (!title || title.length > 300) throw AppError.validation('Task title must contain 1-300 characters.');
    const description = input.description ?? null;
    if (description !== null && (typeof description !== 'string' || description.length > 4000)) {
      throw AppError.validation('Task description must contain at most 4000 characters.');
    }
    if (!await this.models.User.findByPk(userId, { attributes: ['id'] })) throw AppError.notFound('Task owner not found.');
    return toDTO(await this.models.Task.create({ userId, type, title, description, status: 'pending' }));
  }

  async finish(userId: string, id: string, body: unknown) {
    if (!isUuid(id)) throw AppError.validation('Invalid task ID.');
    const input = requireObject(body);
    allowOnlyFields(input, ['status']);
    const status = input.status;
    if (status !== 'completed' && status !== 'cancelled') throw AppError.validation('Tasks can only be completed or cancelled.');
    const where = { userId, type, id };
    const [count, rows] = await this.models.Task.update({ status, completedAt: new Date() }, {
      where: { ...where, status: 'pending' }, returning: true
    });
    if (count) return toDTO(rows[0]);
    const current = await this.models.Task.findOne({ where, attributes });
    if (!current) throw AppError.notFound('Task not found.');
    if (current.status === status) return toDTO(current);
    throw new AppError(409, 'CONFLICT', 'The task is no longer pending.');
  }
}

function toDTO({ id, title, description, status, createdAt, updatedAt }: Task) {
  return { id, title, description, status, createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString() };
}
