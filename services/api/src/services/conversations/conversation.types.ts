import type { ConversationStatus } from '../../database/models/conversation.model.js';
import type { MessageRole } from '../../database/models/message.model.js';
import type { TaskUnderstandingResult } from '@aios/shared-types';
import type { AssistantChoice } from '../llm/llm.service.js';

export interface ConversationDTO {
  id: string;
  userId: string;
  projectId: string | null;
  title: string | null;
  status: ConversationStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  role: Extract<MessageRole, 'user' | 'assistant' | 'system'>;
  content: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface PageDTO<T> {
  items: T[];
  nextCursor: string | null;
}

export interface ConversationListOptions {
  q?: string;
  status?: ConversationStatus;
  projectId?: string;
  limit?: number;
  cursor?: string;
}

export type MessageFeedbackRating = 'helpful' | 'unhelpful' | null;

export interface MessageListOptions {
  limit?: number;
  cursor?: string;
}

export interface CreateConversationInput {
  userId: string;
  projectId?: string | null;
  title?: string | null;
  metadata?: Record<string, unknown>;
}

export interface SendConversationMessageInput {
  userId: string;
  conversationId: string;
  requestId: string;
  idempotencyKey?: string;
  executionId?: string;
  content: string;
  additionalSystemContext?: string;
  clarificationId?: string;
  choice?: AssistantChoice;
  taskUnderstanding?: TaskUnderstandingResult;
  memoryCount?: number;
  memoryReduced?: boolean;
  maxContextTokens?: number;
  maxOutputTokens?: number;
  maxHistoryTokens?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
  onStage?: (stage: 'AWAITING_CLARIFICATION' | 'RESOLVING_PROMPT' | 'RESOLVING_MODEL' | 'EXECUTING_LLM' | 'FALLBACK_EXECUTION' | 'VALIDATING_RESPONSE' | 'PERSISTING') => void;
}

export interface SendConversationMessageResult {
  conversation: ConversationDTO;
  userMessage: MessageDTO;
  assistantMessage: MessageDTO;
}

export interface ConversationServiceConfig {
  defaultPageSize: number;
  maxPageSize: number;
  maxMessageCharacters: number;
  maxAssistantCharacters: number;
  maxHistoryMessages: number;
  maxContextCharacters: number;
  maxMetadataBytes: number;
}

export interface MessageCursor {
  createdAt: Date;
  id: string;
}

export interface ConversationCursor {
  updatedAt: Date;
  createdAt: Date;
  id: string;
}