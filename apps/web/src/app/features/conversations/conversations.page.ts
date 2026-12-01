import { AfterViewChecked, Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { Observable, Subscription, concatMap, map, of } from 'rxjs';
import { readPendingClarification } from '@aios/shared-types';
import { ConversationApiService } from '../../core/services/conversation-api.service';
import { OrchestratorApiService } from '../../core/services/orchestrator-api.service';
import { ConversationDTO, ConversationMessageDTO } from '../../core/models/conversation.models';
import { AssistantChoice, OrchestrationExecutionResponse, OrchestrationRequest } from '../../core/models/orchestrator.models';
import { ApiResponse } from '../../core/models/api.models';
import { MessageMarkdown } from './message-markdown';
import { ReplyDetails } from './reply-details';
import { DevelopmentIdentityService } from '../../core/services/development-identity.service';
import { ProjectApiService } from '../../core/services/project-api.service';
import { ProjectDTO } from '../../core/models/project.models';

@Component({
  selector: 'aios-conversations-page',
  standalone: true,
  imports: [RouterLink, FormsModule, DatePipe, MessageMarkdown, ReplyDetails],
  template: `
    <section class="page feature-page">
      <div class="page-heading compact"><div><span class="eyebrow">Workspace / {{ assistant ? 'Assistant' : 'History' }}</span>
        <h1>{{ assistant ? 'Assistant' : 'Conversations' }}</h1><p class="lede">{{ assistant ? 'Write a request and review the reply in context.' : 'Open a saved thread, continue a discussion, or archive it.' }}</p></div>
        <button class="button button-outline" type="button" [disabled]="loading()" (click)="newConversation()">New conversation</button>
      </div>
      @if (error()) { <p role="alert">{{ error() }}</p> }
      @if (notice()) { <p role="status">{{ notice() }}</p> }
      <div class="workspace-placeholder" [class.assistant-layout]="assistant">
        <aside class="workspace-list">
          <span class="eyebrow">Library</span><div class="list-toolbar"><strong>Conversation history</strong></div>
          <form class="thread-search" (ngSubmit)="loadConversations()">
            <label for="thread-query">Search by title</label><input id="thread-query" name="query" type="search" maxlength="100" [(ngModel)]="query">
            <button [disabled]="loading()">Search threads</button>
          </form>
          @for (thread of conversations(); track thread.id) {
            <button class="thread-button" type="button" [disabled]="loading()" [attr.aria-current]="selected()?.id === thread.id ? 'true' : null" (click)="selectConversation(thread)">
              <strong>{{ thread.title || 'Untitled conversation' }}</strong><small>{{ thread.status }} · {{ thread.updatedAt | date:'mediumDate' }}</small></button>
          } @empty { @if (!loading() && !error()) { <p>{{ searched() ? 'No matching conversations.' : 'Search saved conversations with an authorized account.' }}</p> } }
          @if (threadsCursor()) { <button type="button" [disabled]="loading()" (click)="loadConversations(true)">More conversations</button> }
        </aside>
        <div class="conversation-canvas">
          <div class="canvas-top"><strong>{{ selected()?.title || (selected() ? 'Untitled conversation' : 'New discussion') }}</strong>
            @if (assistant) { <a routerLink="/conversations">View history →</a> }
            @if (selected(); as thread) {
              <span class="status-pill muted">{{ thread.status }}</span>
              @if (thread.status === 'active') {
                <button type="button" [disabled]="loading()" (click)="beginRename(thread)">Rename</button>
                <button type="button" [disabled]="loading()" (click)="action.set('archive')">Archive</button>
              }
            }
          </div>
          @if (action() === 'rename') {
            <form class="thread-action" (ngSubmit)="rename()"><label>Conversation title <input name="title" maxlength="300" [(ngModel)]="titleDraft" [disabled]="loading()"></label>
              <button [disabled]="loading() || !titleDraft.trim()">Save title</button><button type="button" [disabled]="loading()" (click)="action.set(null)">Cancel</button></form>
          } @else if (action() === 'archive') {
            <div class="thread-action"><p>Archive this thread? Its messages will remain available to read.</p>
              <button type="button" [disabled]="loading()" (click)="archive()">Confirm archive</button><button type="button" [disabled]="loading()" (click)="action.set(null)">Keep active</button></div>
          }
          @if (messagesCursor()) { <button class="older" type="button" [disabled]="loading()" (click)="loadOlder()">Load older messages</button> }
          <div #transcript class="message-list" aria-live="polite" [attr.aria-busy]="loading()">
            @for (message of messages(); track message.id) {
              <article [class.clarification-message]="clarification(message)" [class.from-user]="message.role === 'user'" class="chat-message">
                <div class="byline"><strong>{{ message.role === 'user' ? 'You' : message.role === 'system' ? 'System' : clarification(message) ? 'Clarification needed' : 'Assistant' }}</strong>
                  <time [attr.datetime]="message.createdAt">{{ message.createdAt | date:'short' }}</time></div>
                @if (clarification(message); as state) {
                  <ol>@for (question of state.questions; track $index) { <li>{{ question }}</li> }</ol>
                  <p>Answer all questions with a complete revised request. Do not include passwords, API keys, tokens, or other secrets.</p>
                  <p>No action has been performed. An answer is not authorization.</p>
                } @else if (message.role === 'assistant') { <aios-message-markdown [content]="message.content"/> }
                @else { <p class="message-content">{{ message.content }}</p> }
                @if (message.role === 'assistant') {
                  @if ((executions()[message.id]?.provider ?? message.metadata['provider']) === 'test') { <p class="status-pill warning">Deterministic test output · not a live LLM</p> }
                  <div class="reply-actions">
                    <button type="button" (click)="copyReply(message)">Copy reply</button>
                    @if (selected()?.status === 'active') {
                      @for (vote of votes; track vote) { <button [attr.aria-pressed]="message.metadata['feedback'] === vote" [disabled]="loading()" (click)="rate(message,vote)">{{ vote === 'helpful' ? 'Helpful' : 'Not helpful' }}</button> }
                      @if (regenerable() === message.id) {
                        <button [disabled]="loading() || !!draft.trim()" (click)="action.set('regenerate')">Regenerate</button>
                      }
                    }
                  </div>
                  @let rows = message.metadata | replyDetails:executions()[message.id];
                  @if (rows.length) {
                    <details><summary>Reply details</summary><dl>@for (row of rows; track row.label) { <div><dt>{{ row.label }}</dt><dd>{{ row.value }}</dd></div> }</dl></details>
                  }
                }
              </article>
            } @empty { <div class="empty-chat"><span class="assistant-emblem" aria-hidden="true">✦</span><span class="eyebrow">Personal AIOS / Discussion</span>
                <h2>{{ !assistant && !selected() ? 'Select a conversation' : 'What would you like to explore?' }}</h2>
                <p>{{ !assistant && !selected() ? 'Choose a thread from the list, or start a new one.' : 'Choose a starting point or write a request of your own.' }}</p>
                @if (assistant && !draft && !loading()) { <div class="starter-list">@for (starter of starters; track starter) { <button (click)="draft = starter">{{ starter }}</button> }</div> }</div> }
          </div>
          @if (selected()?.status === 'archived') { <p role="status">Archived conversation · read only</p> }
          @else if (assistant || selected()) {
          @if (action() === 'regenerate') { <div class="thread-action"><p>Send the previous request again with current conversation context? This appends a new turn and keeps the original reply.</p>
            <button [disabled]="loading()" (click)="regenerate()">Generate another reply</button><button (click)="action.set(null)">Keep original</button></div> }
          @if (pending(); as state) {
            <p class="clarification-hint" role="status">Replying to {{ state.questions.length }} clarification question(s). If context has expired, start fresh and restate your request.</p>
          }
          <form class="chat-composer" (ngSubmit)="send()">
            <label for="conversation-answer">{{ pending() ? 'Your revised request / clarification answer' : 'Message' }}</label>
            <textarea id="conversation-answer" name="content" [(ngModel)]="draft" rows="4" maxlength="10000" [disabled]="loading()" placeholder="Write your request without secrets"></textarea>
            <details><summary>Add text from a file</summary><p>Choose a UTF-8 TXT or Markdown file to include its text in the draft. Review it before sending. Nothing is uploaded separately.</p>
              <input #attachment type="file" aria-label="Include text file" accept=".txt,.md" [disabled]="loading() || readingFile()" (change)="includeFile(attachment.files?.item(0)); attachment.value = ''">
            </details>
            <details><summary>Model: {{ choice ? choice.provider + ' / ' + choice.model : 'Server routing' }}</summary>
              <p>Automatic routing follows server policy. Only server-authorized overrides appear below. Test output is deterministic, not a live LLM response.</p>
              <label for="assistant-model">Provider and model</label>
              <select id="assistant-model" name="model" [(ngModel)]="choice" [disabled]="loading()"><option [ngValue]="null">Automatic · server routing</option>
                @for (item of choices(); track item.provider + '/' + item.model) { <option [ngValue]="item">{{ item.provider }} / {{ item.model }}</option> }</select>
              <button type="button" [disabled]="loading()" (click)="loadChoices()">Check available models</button>
            </details>
            <details><summary>Conversation context</summary>
              <p>Current scope: {{ selected()?.projectId || 'Personal' }}. The server controls history and memory limits. Inspect reply details for reported usage.</p>
              <label for="project-context">Scope for new conversations</label>
              <select id="project-context" name="project-context" [(ngModel)]="projectId" [disabled]="loading()"><option value="">Personal</option>
                @for (project of projects(); track project.id) { <option [value]="project.id">{{ project.name }}</option> }</select>
              <button type="button" [disabled]="loading()" (click)="loadProjects()">Load my projects</button>
              <p>Knowledge retrieval, agents, tools, tasks and workflows are not invoked from this composer.</p>
            </details>
            <div class="composer-actions">
              <button class="button button-primary" type="submit" [disabled]="loading() || readingFile() || !draft.trim() || draft.length > 10000">Send</button>
              @if (retry()?.request?.content === draft) { <button class="button button-outline" type="button" [disabled]="loading()" (click)="retrySend()">Retry last submission</button> }
              @if (generating()) { <button type="button" (click)="cancel()">Stop generation</button> }
            </div>
          </form>
          }
          @if (loading()) { <span role="status">{{ generating() ? stage() || 'Waiting for response…' : 'Loading…' }}</span> }
        </div>
      </div>
      <a class="back-link" routerLink="/dashboard">Back to overview</a>
    </section>
  `,
  styles: [`
    .workspace-placeholder { display:grid; grid-template-columns: minmax(170px, 220px) minmax(0, 1fr); min-height: 420px; border: 1px solid var(--line); border-radius: 1rem; overflow:hidden; background:var(--white); }
    .thread-search { display:grid; gap:.55rem; margin:1rem 0; }
    .thread-search input { min-width:0; width:100%; }
    .reply-actions,.starter-list { display:flex; gap:.5rem; flex-wrap:wrap; margin-top:.8rem; }
    .reply-actions button {font-size:.8rem} button[aria-pressed=true] {border-color:var(--accent);font-weight:700}
    .starter-list {justify-content:center} .chat-composer details p {color:var(--ink-soft)}
    .workspace-list { padding:1rem; background:var(--paper-deep); }
    .list-toolbar,.canvas-top,.byline,.thread-action { display:flex; flex-wrap:wrap; gap:.6rem; align-items:center; justify-content:space-between; }
    .canvas-top { padding-bottom:1rem; border-bottom:1px solid var(--line); overflow-wrap:anywhere; }
    .canvas-top strong { margin-right:auto; }
    .canvas-top a, summary { text-decoration:underline; cursor:pointer; }
    button:not(.button),input,textarea { color:var(--ink); background:var(--paper); border:1px solid var(--line); border-radius:.5rem; padding:.5rem .75rem; font:inherit; }
    button { cursor:pointer; } button:disabled { cursor:default; opacity:.6; }
    .thread-button { display:grid; gap:.25rem; width:100%; text-align:left; margin-top:.5rem; overflow-wrap:anywhere; }
    .thread-button[aria-current=true] { border-color:var(--accent); }
    small,time,dt,summary,.empty-chat p { color:var(--ink-soft); }
    .conversation-canvas { display:flex; flex-direction:column; min-width:0; padding:clamp(.8rem,2vw,1.5rem); }
    .message-list { flex:1; padding:1rem 0; max-height:55vh; overflow-y:auto; overflow-anchor:none; }
    .chat-message { max-width:90%; width:fit-content; padding:.8rem 1rem; margin-bottom:1rem; border:1px solid var(--line); border-radius:.8rem; overflow-wrap:anywhere; }
    .from-user { margin-left:auto; background:var(--paper-deep); }
    .byline,time,summary,dt,.thread-button small { font-size:.8rem; }
    .empty-chat { padding:clamp(1rem,3vw,3rem) 1rem; text-align:center; }
    .assistant-emblem {display:grid;place-items:center;margin:0 auto 1rem;width:3rem;height:3rem;border-radius:1rem;background:#16443d;color:var(--cream);font-size:1.55rem}
    .thread-search label,.chat-composer label {font-weight:650}
    .chat-composer textarea {background:var(--white);padding:.85rem;line-height:1.5}
    .empty-chat p { margin:.65rem 0; }
    details,.thread-action,.older { margin-top:.75rem; } dl div { display:flex; flex-wrap:wrap; gap:.5rem; } dd { margin:0; }
    .clarification-message { border: 1px solid currentColor; border-radius: .75rem; }
    .message-content { white-space:pre-wrap; margin:.5rem 0 0; }
    .chat-composer { display:grid; gap:.65rem; padding-top:1rem; border-top:1px solid var(--line); }
    textarea { width: 100%; box-sizing: border-box; resize: vertical; font: inherit; }
    .composer-actions { display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; }
    .clarification-hint { padding: 0 1rem; }
    @media (max-width: 760px) { .workspace-placeholder { display: flex; flex-direction: column; } .workspace-list { width: 100%; max-height: 12rem; overflow-y: auto; } }
  `]
})
export class ConversationsPage implements OnInit, OnDestroy, AfterViewChecked {
  private readonly api = inject(ConversationApiService);
  private readonly orchestrator = inject(OrchestratorApiService);
  private readonly projectApi = inject(ProjectApiService);
  private readonly identity = inject(DevelopmentIdentityService);
  readonly projects = signal<ProjectDTO[]>([]);
  projectId = '';
  query = '';
  private appliedQuery = '';
  readonly searched = signal(false);
  readonly votes = ['helpful','unhelpful'] as const;
  readonly starters = ['Help me plan my day.', 'Explain a concept step by step.', 'Help me outline a document.'];
  readonly assistant = inject(ActivatedRoute).snapshot.routeConfig?.path === 'assistant';
  private readonly transcript = viewChild<ElementRef<HTMLElement>>('transcript');
  private scrollIntent: 'end' | number | null = null;
  readonly action = signal<'rename' | 'archive' | 'regenerate' | null>(null);
  readonly executions = signal<Partial<Record<string, OrchestrationExecutionResponse>>>({});
  readonly generating = signal(false);
  readonly stage = signal('');
  readonly choices = signal<AssistantChoice[]>([]);
  choice: AssistantChoice|null = null;
  private readonly onStage = (value:string) => this.stage.set(value.replace(/_/g,' ').toLowerCase());
  titleDraft = '';
  private subscription?: Subscription;
  readonly conversations = signal<ConversationDTO[]>([]);
  readonly selected = signal<ConversationDTO | null>(null);
  readonly messages = signal<ConversationMessageDTO[]>([]);
  readonly messagesCursor = signal<string | null>(null);
  readonly threadsCursor = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly retry = signal<{ request: OrchestrationRequest; key: string } | null>(null);
  readonly pending = computed(() => {
    const latest = this.messages().at(-1);
    return latest?.role === 'assistant' ? this.clarification(latest) : null;
  });
  readonly regenerable = computed(() => {
    const last = this.messages().at(-1), prior = this.messages().at(-2);
    if (this.selected()?.status !== 'active' || last?.role !== 'assistant' || prior?.role !== 'user'
      || this.pending() || prior.metadata['clarificationReplyTo']) return null;
    return last.id;
  });
  draft = '';
  readonly readingFile = signal(false);

  async includeFile(file: File | null | undefined) {
    if (!file || this.loading() || this.readingFile()) return;
    this.error.set(''); this.notice.set('');
    if (!/\.(txt|md)$/i.test(file.name) || file.size > 40000 || !file.size) {
      this.error.set('Choose a nonempty TXT or Markdown file of at most 40,000 bytes.'); return;
    }
    this.readingFile.set(true);
    const threadId = this.selected()?.id;
    try {
      const text = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer());
      if (!text.trim() || text.includes('\0')) throw new Error('Choose a plain text file.');
      if (threadId !== this.selected()?.id || this.loading()) throw new Error('Conversation changed. Select the file again.');
      const draft = `${this.draft}${this.draft ? '\n\n' : ''}${file.name}:\n${text}`;
      if (draft.length > 10000) throw new Error('The file and draft exceed the 10,000-character message limit.');
      this.draft = draft;
      this.notice.set('File text added. Review the draft before sending.');
    } catch (e) {
      this.error.set(e instanceof TypeError ? 'The file could not be read as UTF-8 text.' : e instanceof Error ? e.message : 'Could not read the file.');
    } finally { this.readingFile.set(false); }
  }

  ngOnInit(): void {
    if (!this.assistant) { this.loadConversations(); return; }
    const state = globalThis.history?.state;
    if (typeof state?.draft === 'string') {
      const { draft, ...rest } = state;
      this.draft = draft;
      history.replaceState(rest, '');
    }
    if (this.identity.getHeaderUserId()) this.loadConversations();
  }
  ngAfterViewChecked(): void {
    const el = this.transcript()?.nativeElement;
    if (el && this.scrollIntent !== null) {
      el.scrollTop = this.scrollIntent === 'end' ? el.scrollHeight : el.scrollHeight - this.scrollIntent;
      this.scrollIntent = null;
    }
  }
  ngOnDestroy(): void { this.subscription?.unsubscribe(); }
  clarification(message: ConversationMessageDTO) { return readPendingClarification(message.metadata['clarification']); }

  loadConversations(more = false): void {
    if (this.loading()) return;
    this.begin();
    const q = more ? this.appliedQuery : this.query.trim();
    this.subscription = this.api.listConversations({ limit: 20, ...(q ? {q} : {}), ...(more && this.threadsCursor() ? { cursor: this.threadsCursor()! } : {}) }).subscribe({
      next: (response) => {
        if (!response.success || !response.data) { this.fail(response.error?.message); return; }
        const page = response.data;
        this.conversations.update((items) => more ? [...items, ...page.items] : page.items);
        this.threadsCursor.set(page.nextCursor);
        this.appliedQuery = q; this.searched.set(true);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  newConversation(): void {
    if (this.loading()) return;
    this.begin();
    this.subscription = this.createThread().subscribe({
      next: () => this.loading.set(false),
      error: (error: unknown) => this.fail(error)
    });
  }

  private createThread(): Observable<ConversationDTO> {
    return this.api.createConversation(this.projectId ? {projectId:this.projectId} : {}).pipe(map(response => {
      if (!response.success || !response.data) throw response.error?.message || 'Could not create the conversation.';
      this.recordThread(response.data);
      this.action.set(null);
      this.executions.set({});
      this.messages.set([]);
      this.messagesCursor.set(null);
      this.retry.set(null);
      if (!this.assistant) this.draft = '';
      return response.data;
    }));
  }

  beginRename(thread: ConversationDTO): void { this.titleDraft = thread.title ?? ''; this.action.set('rename'); }
  rename(): void {
    const thread = this.selected(), title = this.titleDraft.trim();
    if (this.loading() || !thread || thread.status !== 'active' || !title || title.length > 300) return;
    this.updateThread(this.api.updateConversation(thread.id, { title }), 'Title updated.');
  }
  archive(): void {
    const thread = this.selected();
    if (this.loading() || !thread || thread.status !== 'active' || this.action() !== 'archive') return;
    this.updateThread(this.api.archiveConversation(thread.id), 'Conversation archived.');
  }
  private updateThread(operation: Observable<ApiResponse<ConversationDTO>>, notice: string): void {
    this.begin();
    this.subscription = operation.subscribe({
      next: response => {
        if (!response.success || !response.data) { this.fail(response.error?.message); return; }
        this.recordThread(response.data);
        this.action.set(null);
        if (response.data.status === 'archived') this.retry.set(null);
        this.notice.set(notice);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }
  private recordThread(thread: ConversationDTO): void {
    this.selected.set(thread);
    this.conversations.update(items => [
      ...(!this.appliedQuery || thread.title?.toLowerCase().includes(this.appliedQuery.toLowerCase()) ? [thread] : []),
      ...items.filter(item => item.id !== thread.id)]);
  }

  loadProjects(): void {
    if (this.loading()) return;
    this.begin();
    this.subscription = this.projectApi.list({status:'active'}).subscribe({
      next:r => {
        if (!r.success || !r.data) { this.fail(r.error?.message); return; }
        this.projects.set(r.data); this.loading.set(false);
        if (!r.data.some(p => p.id === this.projectId)) this.projectId = '';
        if (!r.data.length) this.notice.set('No active projects available.');
      },error:(e:unknown) => this.fail(e)
    });
  }

  async copyReply(message: ConversationMessageDTO) {
    try {
      await navigator.clipboard.writeText(message.content);
      this.notice.set('Reply copied.');
    } catch { this.error.set('Clipboard access was unavailable. Select the reply text to copy it manually.'); }
  }

  loadChoices() {
    if (this.loading()) return;
    this.begin();
    this.subscription = this.orchestrator.options().subscribe({
      next:r => {
        if (!r.success || !r.data) { this.fail(r.error?.message ?? 'Model options are unavailable.'); return; }
        this.choices.set(r.data.choices);
        this.choice = r.data.choices.find(c => c.provider === this.choice?.provider && c.model === this.choice?.model) ?? null;
        this.loading.set(false); this.notice.set(r.data.choices.length ? 'Authorized model choices loaded.' : 'Only server routing is available.');
      },error:(e:unknown) => this.fail(e)
    });
  }

  rate(message: ConversationMessageDTO, vote:'helpful'|'unhelpful') {
    const thread = this.selected();
    if (this.loading() || thread?.status !== 'active' || thread.id !== message.conversationId || message.role !== 'assistant') return;
    this.begin();
    this.subscription = this.api.rateReply(thread.id,message.id,message.metadata['feedback'] === vote ? null : vote).subscribe({
      next:r => {
        if (!r.success || !r.data || r.data.id !== message.id) { this.fail(r.error?.message ?? 'Invalid feedback response.'); return; }
        const updated = r.data;
        this.messages.update(items => items.map(m => m.id === updated.id ? updated : m));
        this.loading.set(false); this.notice.set('Feedback updated.');
      },error:(e:unknown) => this.fail(e)
    });
  }

  regenerate() {
    if (this.loading() || this.action() !== 'regenerate' || !this.regenerable() || this.draft.trim()) return;
    this.draft = this.messages().at(-2)!.content;
    this.retry.set(null); this.action.set(null); this.send();
  }

  selectConversation(thread: ConversationDTO): void {
    if (this.loading()) return;
    this.begin();
    this.subscription = this.api.getMessages(thread.id, { limit: 100 }).subscribe({
      next: (response) => {
        if (!response.success || !response.data) { this.fail(response.error?.message); return; }
        this.selected.set(thread);
        this.action.set(null);
        this.executions.set({});
        this.scrollIntent = 'end';
        this.messages.set(response.data.items);
        this.messagesCursor.set(response.data.nextCursor);
        this.retry.set(null);
        this.draft = '';
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  loadOlder(): void {
    const thread = this.selected();
    const cursor = this.messagesCursor();
    if (this.loading() || !thread || !cursor) return;
    this.begin();
    this.subscription = this.api.getMessages(thread.id, { limit: 100, cursor }).subscribe({
      next: (response) => {
        if (!response.success || !response.data) { this.fail(response.error?.message); return; }
        const el = this.transcript()?.nativeElement;
        if (el) this.scrollIntent = el.scrollHeight - el.scrollTop;
        this.messages.update((items) => [...response.data!.items, ...items]);
        this.messagesCursor.set(response.data.nextCursor);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  send(): void {
    const thread = this.selected();
    if (this.loading() || this.readingFile() || (!thread && !this.assistant) || thread?.status === 'archived' || !this.draft.trim() || this.draft.length > 10000) return;
    const pending = this.pending();
    if (pending && Date.parse(pending.expiresAt) <= Date.now()) {
      this.error.set('Clarification expired. Start a new conversation and restate your complete request.');
      return;
    }
    const content = this.draft;
    this.begin();
    this.subscription = (thread ? of(thread) : this.createThread()).pipe(concatMap(current => {
      const request: OrchestrationRequest = { conversationId: current.id, content, ...(pending ? { clarificationId: pending.id } : {}), ...(this.choice ? {choice:this.choice} : {}) };
      const previous = this.retry();
      const submission = previous && JSON.stringify(previous.request) === JSON.stringify(request)
        ? previous : { request, key: crypto.randomUUID() };
      this.retry.set(submission);
      this.generating.set(true); this.stage.set('');
      return this.orchestrator.orchestrate(submission.request, submission.key,this.onStage);
    })).subscribe({
      next: response => {
        if (!response.success || !response.data) { this.fail(response.error?.message); return; }
        const result = response.data;
        this.messages.update(items => [...items.filter(item => item.id !== result.userMessage.id && item.id !== result.assistantMessage.id), result.userMessage, result.assistantMessage]);
        this.executions.update(items => ({ ...items, [result.assistantMessage.id]: result.execution }));
        this.scrollIntent = 'end';
        this.recordThread(result.conversation);
        this.retry.set(null);
        this.generating.set(false);
        this.draft = '';
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  retrySend(): void {
    const previous = this.retry();
    if (previous && previous.request.content === this.draft && previous.request.conversationId === this.selected()?.id) {
      this.choice=previous.request.choice ?? null;
      this.send();
    }
  }

  cancel(): void {
    this.subscription?.unsubscribe();
    this.loading.set(false);
    this.generating.set(false);
    this.notice.set('Disconnected and requested cancellation. The turn may already have been saved; retry the same submission to recover it safely.');
  }

  private begin(): void { this.loading.set(true); this.error.set(''); this.notice.set(''); }
  private fail(error: unknown): void {
    const apiError = error && typeof error === 'object' && 'error' in error ? error.error : null;
    let payload:unknown = apiError;
    if (typeof apiError === 'string') {
      try { payload=JSON.parse(apiError); } catch { payload=null; }
    }
    const detail = payload && typeof payload === 'object' && 'error' in payload ? payload.error : null;
    this.error.set(typeof error === 'string' ? error
      : detail && typeof detail === 'object' && 'message' in detail && typeof detail.message === 'string'
        ? detail.message : error instanceof Error && !('status' in error) && !(error instanceof SyntaxError)
          ? error.message : 'The request failed. Retry the last submission, or start fresh and restate your request.');
    this.generating.set(false);
    this.loading.set(false);
  }
}
