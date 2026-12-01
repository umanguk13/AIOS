import type { SendConversationMessageInput, SendConversationMessageResult } from '../conversations/conversation.types.js';
import type { ConversationService } from '../conversations/conversation.service.js';
import type { OrchestrationExecutionStrategy } from './orchestration.contract.js';

export class DirectLLMExecutionStrategy implements OrchestrationExecutionStrategy {
  readonly mode = 'NON_STREAMING' as const;

  constructor(private readonly conversations: Pick<ConversationService, 'sendMessage'>) {}

  execute(input: SendConversationMessageInput): Promise<SendConversationMessageResult> {
    return this.conversations.sendMessage(input);
  }
}
