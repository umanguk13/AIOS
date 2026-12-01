import { col, fn, Op, Transaction, where as predicate, type WhereOptions } from 'sequelize';
import type { ModelRegistry } from '../../database/models/index.js';
import type { ConversationCursor, ConversationListOptions, MessageCursor, MessageFeedbackRating } from './conversation.types.js';
import { ConversationError } from './conversation.errors.js';
import { readPendingClarification } from '@aios/shared-types';

export function metadataWithFeedback(current: Record<string, unknown>, rating: MessageFeedbackRating) {
  const metadata = { ...current };
  if (rating === null) delete metadata.feedback;
  else metadata.feedback = rating;
  return metadata;
}

export interface ConversationRepositoryPort {
  userExists(userId: string): Promise<boolean>;
  projectOwnedBy(projectId: string, userId: string): Promise<boolean>;
  createConversation(values: { userId: string; projectId: string | null; title: string | null; metadata: Record<string, unknown> }): Promise<import('../../database/models/conversation.model.js').Conversation>;
  findOwnedConversation(userId: string, conversationId: string): Promise<import('../../database/models/conversation.model.js').Conversation | null>;
  listConversations(userId: string, options: ConversationListOptions, cursor: ConversationCursor | undefined, limit: number): Promise<import('../../database/models/conversation.model.js').Conversation[]>;
  updateConversation(userId: string, conversationId: string, values: { title?: string | null; metadata?: Record<string, unknown> }): Promise<import('../../database/models/conversation.model.js').Conversation | null>;
  archiveConversation(userId: string, conversationId: string): Promise<import('../../database/models/conversation.model.js').Conversation | null>;
  findMessageByRequestId(conversationId: string, requestId: string, role: 'user' | 'assistant'): Promise<import('../../database/models/message.model.js').Message | null>;
  listMessages(conversationId: string, cursor: MessageCursor | undefined, limit: number): Promise<import('../../database/models/message.model.js').Message[]>;
  setMessageFeedback(userId: string, conversationId: string, messageId: string, rating: MessageFeedbackRating): Promise<import('../../database/models/message.model.js').Message>;
  createMessage(values: { conversationId: string; userId: string; requestId: string; role: 'user' | 'assistant'; content: string; metadata: Record<string, unknown>; signal?: AbortSignal; expectedLatestMessageId?: string }): Promise<import('../../database/models/message.model.js').Message>;
}

export class ConversationRepository implements ConversationRepositoryPort {
  constructor(private readonly models: ModelRegistry) {}

  async userExists(userId: string): Promise<boolean> {
    return (await this.models.User.findByPk(userId, { attributes: ['id'] })) !== null;
  }

  async projectOwnedBy(projectId: string, userId: string): Promise<boolean> {
    return (await this.models.Project.findOne({ where: { id: projectId, ownerId: userId }, attributes: ['id'] })) !== null;
  }

  createConversation(values: { userId: string; projectId: string | null; title: string | null; metadata: Record<string, unknown> }) {
    return this.models.Conversation.create(values);
  }

  findOwnedConversation(userId: string, conversationId: string) {
    return this.models.Conversation.findOne({ where: { id: conversationId, userId } });
  }

  listConversations(userId: string, options: ConversationListOptions, cursor: ConversationCursor | undefined, limit: number) {
    const where: WhereOptions = {
      userId,
      ...(options.q === undefined ? {} : {
        [Op.and]: predicate(fn('strpos', fn('lower', col('title')), fn('lower', options.q)), { [Op.gt]: 0 })
      }),
      ...(options.status ? { status: options.status } : {}),
      ...(options.projectId ? { projectId: options.projectId } : {})
    };
    if (cursor) {
      Object.assign(where, {
        [Op.or]: [
          { updatedAt: { [Op.lt]: cursor.updatedAt } },
          { updatedAt: cursor.updatedAt, createdAt: { [Op.lt]: cursor.createdAt } },
          { updatedAt: cursor.updatedAt, createdAt: cursor.createdAt, id: { [Op.lt]: cursor.id } }
        ]
      });
    }
    return this.models.Conversation.findAll({
      where,
      order: [['updatedAt', 'DESC'], ['createdAt', 'DESC'], ['id', 'DESC']],
      limit
    });
  }

  async updateConversation(userId: string, conversationId: string, values: { title?: string | null; metadata?: Record<string, unknown> }) {
    const [updated] = await this.models.Conversation.update(values, { where: { id: conversationId, userId } });
    return updated ? this.findOwnedConversation(userId, conversationId) : null;
  }

  async archiveConversation(userId: string, conversationId: string) {
    await this.models.Conversation.update({ status: 'archived' }, { where: { id: conversationId, userId } });
    return this.findOwnedConversation(userId, conversationId);
  }

  findMessageByRequestId(conversationId: string, requestId: string, role: 'user' | 'assistant') {
    return this.models.Message.findOne({ where: { conversationId, requestId, role } });
  }

  listMessages(conversationId: string, cursor: MessageCursor | undefined, limit: number) {
    const where: WhereOptions = { conversationId };
    if (cursor) {
      Object.assign(where, {
        [Op.or]: [
          { createdAt: { [Op.lt]: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { [Op.lt]: cursor.id } }
        ]
      });
    }
    return this.models.Message.findAll({ where, order: [['createdAt', 'DESC'], ['id', 'DESC']], limit });
  }

  setMessageFeedback(userId: string, conversationId: string, messageId: string, rating: MessageFeedbackRating) {
    return this.models.sequelize.transaction(async (transaction) => {
      const conversation = await this.models.Conversation.findOne({
        where: { id: conversationId, userId }, transaction, lock: Transaction.LOCK.UPDATE
      });
      if (!conversation || (conversation.projectId && !await this.models.Project.findOne({
        where: { id: conversation.projectId, ownerId: userId }, attributes: ['id'], transaction, lock: Transaction.LOCK.SHARE
      }))) throw new ConversationError('CONVERSATION_NOT_FOUND', 'Conversation was not found.');
      if (conversation.status !== 'active') throw new ConversationError('CONVERSATION_ARCHIVED', 'Archived conversations cannot receive feedback.');
      const message = await this.models.Message.findOne({
        where: { id: messageId, conversationId, role: 'assistant' }, transaction, lock: Transaction.LOCK.UPDATE
      });
      if (!message) throw new ConversationError('CONVERSATION_NOT_FOUND', 'Assistant message was not found.');
      return message.update({ metadata: metadataWithFeedback(message.metadata, rating) }, { transaction });
    });
  }

  createMessage(values: { conversationId: string; userId: string; requestId: string; role: 'user' | 'assistant'; content: string; metadata: Record<string, unknown>; signal?: AbortSignal; expectedLatestMessageId?: string }) {
    const { signal, expectedLatestMessageId, ...messageValues } = values;
    return this.models.sequelize.transaction(async (transaction: Transaction) => {
      if (signal?.aborted) throw new Error('Message persistence was cancelled.');
      const conversation = await this.models.Conversation.findOne({
        where: { id: values.conversationId, userId: values.userId }, transaction, lock: Transaction.LOCK.UPDATE
      });
      if (!conversation) throw new ConversationError('CONVERSATION_NOT_FOUND', 'Conversation was not found.');
      if (conversation.status !== 'active') throw new ConversationError('CONVERSATION_ARCHIVED', 'Archived conversations cannot receive messages.');
      const latest = await this.models.Message.findOne({
        where: { conversationId: values.conversationId }, order: [['createdAt', 'DESC'], ['id', 'DESC']], transaction
      });
      if (values.role === 'user' && !expectedLatestMessageId
        && (latest?.metadata.clarification !== undefined || latest?.metadata.clarificationReplyTo !== undefined)) {
        throw new ConversationError('CONVERSATION_INVALID', 'A clarification reference is required. Start a new conversation to restate the request without pending context.');
      }
      if (expectedLatestMessageId) {
        const pending = readPendingClarification(latest?.metadata.clarification);
        if (latest?.id !== expectedLatestMessageId
          || (values.role === 'user' && (!pending || Date.parse(pending.expiresAt) <= Date.now()))) {
          throw new ConversationError('CONVERSATION_INVALID', 'Clarification is no longer current. Start again and restate your complete request.');
        }
      }
      // Preserve turn order even when adjacent writes share a millisecond.
      const createdAt = new Date(Math.max(Date.now(), latest ? latest.createdAt.getTime() + 1 : 0));
      const message = await this.models.Message.create({ ...messageValues, createdAt }, { transaction });
      if (signal?.aborted) throw new Error('Message persistence was cancelled.');
      await this.models.Conversation.update({ updatedAt: new Date() }, {
        where: { id: messageValues.conversationId, userId: messageValues.userId },
        transaction
      });
      if (signal?.aborted) throw new Error('Message persistence was cancelled.');
      return message;
    });
  }
}