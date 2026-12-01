export type ConversationStatus = 'active' | 'archived';
export type ConversationMessageRole = 'user' | 'assistant' | 'system';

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

export interface ConversationMessageDTO {
  id: string;
  conversationId: string;
  role: ConversationMessageRole;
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

export interface CreateConversationRequest {
  projectId?: string | null;
  title?: string | null;
  metadata?: Record<string, unknown>;
}

export interface UpdateConversationRequest {
  title?: string | null;
  metadata?: Record<string, unknown>;
}

export interface SendConversationMessageRequest {
  content: string;
}

export interface ConversationMessageResult {
  conversation: ConversationDTO;
  userMessage: ConversationMessageDTO;
  assistantMessage: ConversationMessageDTO;
}
