import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse } from '../models/api.models';
import {
  ConversationDTO,
  ConversationListOptions,
  ConversationMessageDTO,
  ConversationMessageResult,
  CreateConversationRequest,
  PageDTO,
  SendConversationMessageRequest,
  UpdateConversationRequest
} from '../models/conversation.models';
import { AppConfigService } from '../config/app-config.service';

@Injectable({ providedIn: 'root' })
export class ConversationApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly baseUrl = `${this.config.apiBaseUrl}/v1/conversations`;

  createConversation(request: CreateConversationRequest = {}): Observable<ApiResponse<ConversationDTO>> {
    return this.http.post<ApiResponse<ConversationDTO>>(this.baseUrl, request);
  }

  listConversations(options: ConversationListOptions = {}): Observable<ApiResponse<PageDTO<ConversationDTO>>> {
    return this.http.get<ApiResponse<PageDTO<ConversationDTO>>>(this.baseUrl, { params: toParams(options) });
  }

  getConversation(conversationId: string): Observable<ApiResponse<ConversationDTO>> {
    return this.http.get<ApiResponse<ConversationDTO>>(this.conversationUrl(conversationId));
  }

  updateConversation(conversationId: string, request: UpdateConversationRequest): Observable<ApiResponse<ConversationDTO>> {
    return this.http.patch<ApiResponse<ConversationDTO>>(this.conversationUrl(conversationId), request);
  }

  archiveConversation(conversationId: string): Observable<ApiResponse<ConversationDTO>> {
    return this.http.post<ApiResponse<ConversationDTO>>(`${this.conversationUrl(conversationId)}/archive`, {});
  }

  getMessages(conversationId: string, options: Pick<ConversationListOptions, 'limit' | 'cursor'> = {}): Observable<ApiResponse<PageDTO<ConversationMessageDTO>>> {
    return this.http.get<ApiResponse<PageDTO<ConversationMessageDTO>>>(`${this.conversationUrl(conversationId)}/messages`, { params: toParams(options) });
  }

  sendMessage(conversationId: string, request: SendConversationMessageRequest): Observable<ApiResponse<ConversationMessageResult>> {
    return this.http.post<ApiResponse<ConversationMessageResult>>(`${this.conversationUrl(conversationId)}/messages`, request);
  }

  rateReply(conversationId: string, messageId: string, rating: 'helpful'|'unhelpful'|null) {
    return this.http.put<ApiResponse<ConversationMessageDTO>>(
      `${this.conversationUrl(conversationId)}/messages/${encodeURIComponent(messageId)}/feedback`, {rating});
  }

  private conversationUrl(conversationId: string): string {
    return `${this.baseUrl}/${encodeURIComponent(conversationId)}`;
  }
}

function toParams(options: ConversationListOptions | Pick<ConversationListOptions, 'limit' | 'cursor'>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined) params = params.set(key, String(value));
  }
  return params;
}
