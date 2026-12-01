import '@angular/compiler';
import { parseTemplate } from '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { readFileSync } from 'node:fs';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConversationsPage } from './conversations.page';
import { ConversationApiService } from '../../core/services/conversation-api.service';
import { AssistantStream, OrchestratorApiService } from '../../core/services/orchestrator-api.service';
import { ConversationDTO, ConversationMessageDTO } from '../../core/models/conversation.models';
import { ApiResponse } from '../../core/models/api.models';
import { OrchestrationRequest, OrchestrationResponse } from '../../core/models/orchestrator.models';
import { MessageBlocks } from './message-markdown';
import { ReplyDetails } from './reply-details';
import { DevelopmentIdentityService } from '../../core/services/development-identity.service';
import { ProjectApiService } from '../../core/services/project-api.service';

const thread: ConversationDTO = {
  id: 'thread-1', userId: 'owner-1', projectId: null, title: 'Test', status: 'active', metadata: {},
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z'
};
function question(questions = ['Which language?', 'Which output format?']): ConversationMessageDTO {
  return { id: 'question', conversationId: thread.id, role: 'assistant', content: 'Clarify',
    metadata: { clarification: { schemaVersion: '1.0', id: 'pending-1', questions, expiresAt: '2099-01-01T00:00:00Z' } },
    createdAt: thread.createdAt };
}
function fixture(path = 'conversations') {
  const response = new Subject<ApiResponse<OrchestrationResponse>>();
  const api = {
    listConversations: vi.fn(() => of({ success: true, data: { items: [thread], nextCursor: null } })),
    createConversation: vi.fn(() => of({ success: true, data: thread })),
    updateConversation: vi.fn((_id: string, changes: { title: string }) => of({ success: true, data: { ...thread, ...changes } })),
    archiveConversation: vi.fn(() => of({ success: true, data: { ...thread, status: 'archived' } })),
    rateReply: vi.fn((_thread:string,_msg:string,rating:string|null) => of({success:true,data:{
      ...completedResponse().assistantMessage,metadata:rating ? {feedback:rating} : {}
    }})),
    getMessages: vi.fn(() => of({ success: true, data: { items: [question()], nextCursor: null } }))
  };
  const orchestrator = { orchestrate: vi.fn((_request: OrchestrationRequest, _key?: string) => response) };
  const injector = Injector.create({ providers: [
    {provide:DevelopmentIdentityService,useValue:{getHeaderUserId:()=>null}},
    {provide:ProjectApiService,useValue:{list:()=>of({success:true,data:[]})}},
    { provide: ConversationApiService, useValue: api }, { provide: OrchestratorApiService, useValue: orchestrator },
    { provide: ActivatedRoute, useValue: { snapshot: { routeConfig: { path } } } }
  ] });
  const page = runInInjectionContext(injector, () => new ConversationsPage());
  page.selected.set(thread);
  return { page, api, orchestrator, response };
}

function completedResponse(): OrchestrationResponse {
  return {
    conversation: thread,
    userMessage: { id: 'answer', conversationId: thread.id, role: 'user', content: 'Explain Python', metadata: { clarificationReplyTo: 'pending-1' }, createdAt: thread.createdAt },
    assistantMessage: { id: 'completed', conversationId: thread.id, role: 'assistant', content: 'Python explanation', metadata: {}, createdAt: thread.createdAt },
    execution: { executionId: 'execution', requestId: 'request', conversationId: thread.id, capability: 'LLM',
      state: 'COMPLETED', startedAt: thread.createdAt, completedAt: thread.createdAt, fallbackUsed: false,
      cost: { value: null, currency: null, type: 'unavailable' } },
    taskUnderstanding: { schemaVersion: '1.0', requestId: 'request', intent: 'CODING', entities: [], constraints: [],
      contextReferences: [], requestedOutcome: { value: null, provenance: 'UNKNOWN', evidence: null },
      suggestedCapability: 'LLM', clarificationRequired: false, clarificationQuestions: [], riskClassification: 'LOW',
      confidence: null, understandingMethod: 'DETERMINISTIC', warnings: ['CONFIDENCE_UNAVAILABLE'] }
  };
}

describe('existing conversation clarification UX', () => {
  it('compiles the template with distinct questions, composer, error, retry and mobile layout', () => {
    const source = readFileSync(new URL('./conversations.page.ts', import.meta.url), 'utf8');
    const template = source.match(/template: `([\s\S]*?)`,/)![1];
    expect(parseTemplate(template, 'conversations.page.ts').errors).toBeNull();
    expect(template).toContain('Clarification needed');
    expect(template).toContain('@for (question of state.questions');
    expect(template).toContain('{{ question }}');
    expect(template).not.toContain('[innerHTML]');
    expect(template).toContain('role="alert"');
    expect(template).toContain('[(ngModel)]="draft"');
    expect(template).toContain('Retry last submission');
    expect(template).toContain('Deterministic test output · not a live LLM');
    expect(source).toContain('@media (max-width: 760px)');
  });

  describe('assistant and thread history', () => {
    it('streams only complete stage frames and accepts only a complete persisted reply', () => {
      const stage=vi.fn(), stream=new AssistantStream(stage);
      const first='{"type":"stage","stage":"EXECUTING_LLM"}\n';
      stream.read(first.slice(0,12)); expect(stage).not.toHaveBeenCalled();
      stream.read(first); stream.read(first);
      expect(stage.mock.calls).toEqual([['EXECUTING_LLM']]);
      const data=completedResponse();
      expect(stream.finish(first+JSON.stringify({type:'result',data})+'\n').data).toEqual(data);
      expect(()=>new AssistantStream(stage).finish(first)).toThrow('complete reply');
      expect(()=>new AssistantStream(stage).finish('{"type":"error","error":{"message":"Provider unavailable"}}\n')).toThrow('Provider unavailable');
    });
    it('submits a trimmed title search and keeps selected thread context separate', () => {
      const {page,api} = fixture('assistant');
      page.query='   notes   '; page.loadConversations();
      expect(api.listConversations).toHaveBeenCalledWith({q:'notes',limit:20});
      page.projectId='chosen-project'; page.newConversation();
      expect(api.createConversation).toHaveBeenCalledWith({projectId:'chosen-project'});
    });
    it('applies confirmed feedback, toggles it off, and refuses feedback on another thread', () => {
      const {page,api} = fixture();
      const reply = completedResponse().assistantMessage;
      page.messages.set([reply]); page.rate(reply,'helpful');
      expect(page.messages()[0].metadata.feedback).toBe('helpful');
      page.rate(page.messages()[0],'helpful');
      expect(api.rateReply).toHaveBeenLastCalledWith(thread.id,reply.id,null);
      page.rate({...reply,conversationId:'another'},'unhelpful');
      expect(api.rateReply).toHaveBeenCalledTimes(2);
    });
    it('regenerates only on confirmation and leaves the original pair intact', () => {
      const {page,orchestrator} = fixture('assistant');
      const {assistantMessage,userMessage}=completedResponse();
      page.messages.set([{...userMessage, metadata:{}},assistantMessage]);
      page.regenerate(); expect(orchestrator.orchestrate).not.toHaveBeenCalled();
      page.action.set('regenerate'); page.regenerate();
      expect(orchestrator.orchestrate.mock.calls[0][0].content).toBe(userMessage.content);
      expect(page.messages()).toHaveLength(2);
      page.ngOnDestroy();
    });
    it('includes file text only in the editable draft and rejects oversized combined messages', async () => {
      const {page, orchestrator} = fixture('assistant');
      page.draft = 'Review';
      await page.includeFile(new File(['Notes'], 'plan.md'));
      expect(page.draft).toBe('Review\n\nplan.md:\nNotes');
      expect(orchestrator.orchestrate).not.toHaveBeenCalled();
      const previous = page.draft;
      await page.includeFile(new File(['x'.repeat(10000)], 'more.txt'));
      expect(page.draft).toBe(previous);
      expect(page.error()).toContain('limit');
    });
    afterEach(() => vi.unstubAllGlobals());

    it('consumes the dashboard handoff only on the assistant route, without writing a thread or sending', () => {
      const history = { state: { draft: 'Review this plan', navigationId: 42 }, replaceState: vi.fn() };
      vi.stubGlobal('history', history);
      const library = fixture();
      library.page.ngOnInit();
      expect(library.api.listConversations).toHaveBeenCalledOnce();
      expect(library.page.draft).toBe('');
      expect(history.replaceState).not.toHaveBeenCalled();
      const { page, orchestrator, api } = fixture('assistant');
      page.selected.set(null);
      page.ngOnInit();
      expect(api.createConversation).not.toHaveBeenCalled();
      expect(api.listConversations).not.toHaveBeenCalled();
      expect(page.draft).toBe('Review this plan');
      expect(history.replaceState).toHaveBeenCalledWith({ navigationId: 42 }, '');
      page.draft += ' tomorrow';
      page.newConversation();
      expect(page.draft).toBe('Review this plan tomorrow');
      expect(orchestrator.orchestrate).not.toHaveBeenCalled();
    });

    it('creates a thread on explicit first send and retries within that same persisted thread', () => {
      const { page, api, orchestrator, response } = fixture('assistant');
      page.selected.set(null);
      page.draft = 'Summarize the brief';
      page.send();
      expect(api.createConversation).toHaveBeenCalledOnce();
      expect(orchestrator.orchestrate.mock.calls[0][0]).toEqual({ conversationId: thread.id, content: page.draft });
      response.error({});
      orchestrator.orchestrate.mockReturnValue(new Subject());
      page.retrySend();
      expect(api.createConversation).toHaveBeenCalledOnce();
      expect(orchestrator.orchestrate.mock.calls[1]).toEqual(orchestrator.orchestrate.mock.calls[0]);
      page.ngOnDestroy();
    });

    it('uses persisted rename/archive results, keeps archived history readable and blocks sends', () => {
      const { page, api, orchestrator } = fixture();
      page.selectConversation(thread);
      page.beginRename(thread);
      page.titleDraft = '  New title ';
      page.rename();
      expect(api.updateConversation).toHaveBeenCalledWith(thread.id, { title: 'New title' });
      expect(page.conversations()[0].title).toBe('New title');
      page.archive();
      expect(api.archiveConversation).not.toHaveBeenCalled();
      page.action.set('archive');
      page.archive();
      expect(page.selected()?.status).toBe('archived');
      expect(page.messages()).toHaveLength(1);
      page.draft = 'Reply';
      page.send();
      expect(orchestrator.orchestrate).not.toHaveBeenCalled();
    });

    it('renders supported markdown as text tokens, never treating markup or code as elements', () => {
      const blocks = new MessageBlocks().transform('# **Summary**\n- use `alpha`\n\n```html\n<img src=x>\n```\n<script>test</script>');
      expect(blocks).toEqual([
        { kind: 'heading', spans: [{ kind: 'strong', text: 'Summary' }] },
        { kind: 'list', items: [[{ kind: 'text', text: 'use ' }, { kind: 'code', text: 'alpha' }]] },
        { kind: 'code', language: 'html', text: '<img src=x>' },
        { kind: 'paragraph', spans: [{ kind: 'text', text: '<script>test</script>' }] }
      ]);
      expect(new MessageBlocks().transform('```\n**unfinished')).toEqual([{ kind: 'code', language: '', text: '**unfinished' }]);
    });

    it('shows only reported reply details, including zero counts and live execution context', () => {
      const pipe = new ReplyDetails();
      expect(pipe.transform({ unrelated: 'private', model: {} })).toEqual([]);
      const rows = pipe.transform({ provider: 'from-history', model: 'history model', contextBudget: { memoryCount: 0 }, unrelated: 'private' },
        { ...completedResponse().execution, model: 'actual model', fallbackUsed: true });
      expect(Object.fromEntries(rows.map(r => [r.label, r.value]))).toEqual({
        Provider: 'from-history', Model: 'actual model', 'Memories in context': '0', Capability: 'LLM', Execution: 'execution', Routing: 'Fallback used'
      });
    });
  });

  it('restores one or multiple questions from existing message persistence', () => {
    const { page } = fixture();
    page.selectConversation(thread);
    expect(page.pending()?.questions).toHaveLength(2);
    page.messages.set([question(['Which language?'])]);
    expect(page.pending()?.questions).toHaveLength(1);
    page.messages.set([]);
    expect(page.pending()).toBeNull();
  });

  it('allows revision before sending and submits all answers with the correct association once', () => {
    const { page, orchestrator } = fixture();
    page.messages.set([question()]);
    page.draft = 'Python';
    page.draft = 'Explain Python functions in Markdown.';
    page.send();
    page.send();
    expect(orchestrator.orchestrate).toHaveBeenCalledTimes(1);
    expect(orchestrator.orchestrate.mock.calls[0][0]).toEqual({
      conversationId: thread.id, content: page.draft, clarificationId: 'pending-1'
    });
    expect(page.loading()).toBe(true);
    page.cancel();
  });

  it('keeps errors, draft, conversation and retry key; cancellation is explicit', () => {
    const { page, orchestrator, response } = fixture();
    page.messages.set([question()]);
    page.draft = 'Explain Python functions';
    page.send();
    const key = orchestrator.orchestrate.mock.calls[0][1];
    response.error({ error: { error: { message: 'Provider temporarily unavailable' } } });
    expect(page.error()).toBe('Provider temporarily unavailable');
    expect(page.loading()).toBe(false);
    expect(page.draft).toBe('Explain Python functions');
    expect(page.pending()?.id).toBe('pending-1');
    orchestrator.orchestrate.mockReturnValue(new Subject());
    page.retrySend();
    expect(orchestrator.orchestrate.mock.calls[1][1]).toBe(key);
    page.cancel();
    expect(page.loading()).toBe(false);
    expect(page.notice()).toContain('may already have been saved');
    page.ngOnDestroy();
  });

  it('rejects empty and expired answers and can abandon by starting a new conversation', () => {
    const { page, orchestrator } = fixture();
    page.draft = '   ';
    page.send();
    expect(orchestrator.orchestrate).not.toHaveBeenCalled();
    const expired = question();
    expired.metadata['clarification'] = { schemaVersion: '1.0', id: 'expired', questions: ['Which language?'], expiresAt: '2000-01-01T00:00:00Z' };
    page.messages.set([expired]);
    page.draft = 'Python';
    page.send();
    expect(page.error()).toContain('expired');
    expect(orchestrator.orchestrate).not.toHaveBeenCalled();
    page.newConversation();
    expect(page.pending()).toBeNull();
    expect(page.draft).toBe('');
  });

  it('sends clear requests without a clarification reference', () => {
    const { page, orchestrator } = fixture();
    page.draft = 'Explain Python functions';
    page.send();
    expect(orchestrator.orchestrate.mock.calls[0][0]).toEqual({ conversationId: thread.id, content: page.draft });
    page.ngOnDestroy();
  });

  it('appends the persisted answer pair, clears pending state and draft after success', () => {
    const { page, response } = fixture();
    page.messages.set([question()]);
    page.draft = 'Explain Python';
    page.send();
    response.next({ success: true, data: completedResponse() });
    expect(page.messages().map((message) => message.id)).toEqual(['question', 'answer', 'completed']);
    expect(page.pending()).toBeNull();
    expect(page.retry()).toBeNull();
    expect(page.draft).toBe('');
    expect(page.loading()).toBe(false);
    page.ngOnDestroy();
  });
});
