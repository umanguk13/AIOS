import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, OnDestroy, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, Subscription } from 'rxjs';

import { KnowledgeApiService, SourceInput, SourceScope, StudioDocument, StudioDocumentDetail, StudioSource } from '../../core/services/knowledge-api.service';

@Component({
  selector: 'aios-knowledge-page',
  standalone: true,
  imports: [DatePipe, FormsModule],
  template: `
    <section class="page feature-page">
      <header class="page-heading compact">
        <div><span class="eyebrow">Workspace / knowledge</span><h1>Knowledge Studio</h1>
        <p class="lede">Organize source documents, upload a revision, and process its text into chunks.</p></div>
        <button type="button" class="button button-outline" [disabled]="!!busy()" (click)="loadSources()">Refresh library</button>
      </header>
      @if (busy()) { <p role="status">{{ busy() }}</p> }
      @if (error()) { <p role="alert">{{ error() }}</p> }
      @if (notice()) { <p role="status">{{ notice() }}</p> }
      <div class="studio-layout">
        <section class="studio-panel" aria-labelledby="sources-heading">
          <span class="eyebrow">Library</span><h2 id="sources-heading">Sources</h2>
          <p>Choose a source to view its documents.</p>
          <div class="source-list">
            @for (source of sources(); track source.id) {
              <button class="source" type="button" [disabled]="!!busy()" [attr.aria-pressed]="selected()?.id === source.id" (click)="select(source)">
                <strong>{{ source.name }}</strong><small>{{ source.scope }} · {{ source.status }}</small>
              </button>
            } @empty {
              @if (sourcesLoaded()) { <p>No sources yet. Create one to start your library.</p> }
            }
          </div>
          @if (sourceCursor()) { <button type="button" class="button button-outline" [disabled]="!!busy()" (click)="loadSources(sourceCursor())">More sources</button> }
          <details><summary>Create a source</summary>
            <form (ngSubmit)="create()">
              <label>Source name<input name="sourceName" required maxlength="200" [(ngModel)]="sourceName"></label>
              <label>Description<input name="sourceDescription" maxlength="2000" [(ngModel)]="sourceDescription"></label>
              <label>Scope<select name="scope" [(ngModel)]="scope" (ngModelChange)="scopeId = ''">
                <option value="USER">Personal</option><option value="PROJECT">Project</option><option value="CONVERSATION">Conversation</option>
              </select></label>
              @if (scope !== 'USER') {
                <label>{{ scope === 'PROJECT' ? 'Project' : 'Conversation' }} ID<input name="scopeId" required [(ngModel)]="scopeId" placeholder="UUID"></label>
              }
              <button type="submit" class="button button-primary" [disabled]="!!busy() || !sourceName.trim() || (scope !== 'USER' && !scopeId.trim())">Create source</button>
            </form>
          </details>
        </section>
        <section class="studio-panel" aria-labelledby="documents-heading">
          <span class="eyebrow">Document workspace</span><h2 id="documents-heading">{{ selected()?.name ?? 'Documents' }}</h2>
          @if (selected()) {
            <details>
              <summary>Source settings</summary>
              <form (ngSubmit)="updateSource()">
                <label>Source name<input name="editSourceName" required maxlength="200" [(ngModel)]="editSourceName"></label>
                <label>Description<input name="editSourceDescription" maxlength="2000" [(ngModel)]="editSourceDescription"></label>
                <button class="button button-outline" type="submit" [disabled]="!!busy() || !editSourceName.trim()">Save source details</button>
                <button class="button button-outline" type="button" [disabled]="!!busy()" (click)="archiveSource()">Archive source</button>
              </form>
            </details>
            <div class="document-toolbar"><p>Current versions</p>
              <button class="button button-outline" type="button" [disabled]="!!busy()" (click)="loadDocuments()">Refresh documents</button>
            </div>
            <form (ngSubmit)="loadDocuments()">
              <label>Metadata search: title<input type="search" name="documentFilter" [(ngModel)]="documentFilter" placeholder="Search document titles"></label>
              <label>Processing status<select name="statusFilter" [(ngModel)]="statusFilter">
                <option value="">All statuses</option><option value="PENDING">Pending</option><option value="READY">Ready to process</option>
                <option value="PROCESSING">Processing</option><option value="PROCESSED">Processed</option><option value="FAILED">Failed</option>
              </select></label>
              <label>File type<select name="typeFilter" [(ngModel)]="typeFilter">
                <option value="">All supported types</option><option value="text/plain">TXT</option><option value="text/markdown">Markdown</option>
                <option value="application/json">JSON</option><option value="text/csv">CSV</option>
              </select></label>
              <div class="filter-actions"><button class="button button-outline" type="submit" [disabled]="!!busy()">Apply filters</button>
                <button class="button button-outline" type="button" [disabled]="!!busy()" (click)="clearFilters()">Clear filters</button></div>
            </form>
            @for (doc of visibleDocuments(); track doc.id) {
              <article class="document">
                <div><strong>{{ doc.title }}</strong><small>{{ doc.contentType }} · v{{ doc.currentVersion }} · {{ doc.updatedAt | date:'medium' }}</small></div>
                <span class="status-pill muted">{{ doc.status }}</span>
                <button class="button button-outline" type="button" [disabled]="!!busy()" (click)="inspect(doc)">Inspect</button>
                @if (canProcess(doc)) {
                  <button type="button" class="button button-outline" [disabled]="!!busy()" (click)="process(doc)">{{ doc.status === 'FAILED' ? 'Retry processing' : 'Process' }}</button>
                }
                @if (detail()?.id === doc.id) {
                  <section class="document-detail" aria-label="Document details">
                    <p>{{ detail()?.contentSizeBytes }} bytes · Uploaded {{ detail()?.uploadedAt | date:'medium' }}
                      @if (detail()?.processedAt) { · Processed {{ detail()?.processedAt | date:'medium' }} }
                    </p>
                    <p>{{ detail()?.chunkCount }} chunks · version {{ detail()?.currentVersion }}</p>
                    @if (detail()?.extractedPreview) {
                      <h3>Extracted text preview</h3><pre>{{ detail()?.extractedPreview }}</pre>
                      @if (detail()?.previewTruncated) { <small>Preview is limited to the first saved chunks.</small> }
                    } @else { <p>No extracted preview is available until processing succeeds.</p> }
                  </section>
                }
              </article>
            } @empty { @if (documentsLoaded()) { <p>{{ documentFilter || statusFilter || typeFilter ? 'No documents match these metadata filters.' : 'No documents in this source yet.' }}</p> } }
            @if (documentCursor()) { <button type="button" class="button button-outline" [disabled]="!!busy()" (click)="loadDocuments(documentCursor())">More documents</button> }
            <form (ngSubmit)="upload(fileInput)">
              <label>Upload to<select name="target" [(ngModel)]="target" [disabled]="!!busy()">
                <option value="">New document</option>
                @for (doc of documents(); track doc.id) { <option [value]="doc.id">New version of {{ doc.title }}</option> }
              </select></label>
              <label>Document file<input #fileInput type="file" accept=".txt,.md,.json,.csv" [disabled]="!!busy()" (change)="file = fileInput.files?.item(0) ?? null"></label>
              @if (file) { <small>{{ file.name }} · {{ file.size }} bytes</small> }
              <small>Supported formats: UTF-8 TXT, Markdown, JSON, CSV. PDF and DOCX are not supported.</small>
              <button class="button button-primary" type="submit" [disabled]="!!busy() || !file">Upload document</button>
            </form>
          } @else { <p>Select a source to inspect its current document versions.</p> }
          <p class="studio-note">Ready means the file is stored. Processed means chunks are saved. Search here filters metadata only; semantic retrieval and cited answers are unavailable.</p>
        </section>
      </div>
    </section>
  `,
  styles: [`
    .studio-layout { display:grid; grid-template-columns:minmax(14rem,1fr) minmax(0,2fr); gap:1rem; align-items:start }
    .studio-panel { background:var(--white); border:1px solid var(--line); border-radius:10px; padding:clamp(1rem,2vw,2rem); overflow-wrap:anywhere }
    .studio-panel h2 { margin-bottom:1rem } .studio-panel p, small { color:var(--ink-soft) }
    .source-list, form, label { display:grid; gap:.65rem } form, details { margin-block-start:1rem }
    .source, input, select { padding:.65rem; border:1px solid var(--line); border-radius:6px; background:var(--paper); color:var(--ink); font:inherit; min-width:0; width:100% }
    .source { text-align:start; cursor:pointer } .source[aria-pressed=true] { border-color:var(--ink) }
    strong, small { display:block } small { margin-top:.25rem } summary { cursor:pointer; font-weight:700 }
    .document, .document-toolbar { display:flex; align-items:center; gap:.65rem; flex-wrap:wrap; padding-block:.7rem }
    .document { border-block-start:1px solid var(--line) } .document div, .document-toolbar p { flex:1; margin:0 }
    .document-detail { flex-basis:100%; min-width:0 } .document-detail pre { max-height:18rem; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere; background:var(--paper); padding:.75rem; border-radius:6px }
    .filter-actions { display:flex; flex-wrap:wrap; gap:.5rem }
    .studio-note { margin:1.5rem 0 0; font-size:.85rem; line-height:1.5 } button:disabled { opacity:.65; cursor:default }
    @media(max-width:800px) { .studio-layout { grid-template-columns:minmax(0,1fr) } }
  `]
})
export class KnowledgePage implements OnInit, OnDestroy {
  documentFilter = '';
  visibleDocuments() {
    return this.documents();
  }
  private readonly api = inject(KnowledgeApiService);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private readonly requests = new Subscription();
  readonly sources = signal<StudioSource[]>([]);
  readonly documents = signal<StudioDocument[]>([]);
  readonly selected = signal<StudioSource | null>(null);
  readonly detail = signal<StudioDocumentDetail | null>(null);
  readonly sourcesLoaded = signal(false);
  readonly documentsLoaded = signal(false);
  readonly sourceCursor = signal<string | null>(null);
  readonly documentCursor = signal<string | null>(null);
  readonly busy = signal('');
  readonly notice = signal('');
  readonly error = signal('');
  scope: SourceScope = 'USER';
  sourceName = '';
  sourceDescription = '';
  editSourceName = '';
  editSourceDescription = '';
  scopeId = '';
  statusFilter = '';
  typeFilter = '';
  file: File | null = null;
  target = '';

  ngOnInit() { this.loadSources(); }
  ngOnDestroy() { this.requests.unsubscribe(); }

  loadSources(cursor: string | null = null) {
    if (this.busy()) return;
    const previous = this.selected()?.id;
    if (!cursor) this.clearSources();
    this.notice.set('');
    this.run('Loading sources…', this.api.listSources(cursor), (page) => {
      this.sources.update(items => [...new Map([...items, ...page.items].map(item => [item.id, item])).values()]);
      this.sourceCursor.set(page.nextCursor);
      this.sourcesLoaded.set(true);
      if (!cursor && page.items.length) this.select(page.items.find(item => item.id === previous) ?? page.items[0]);
    });
  }

  select(source: StudioSource) {
    if (this.busy()) return;
    this.selected.set(source);
    this.editSourceName = source.name;
    this.editSourceDescription = source.description ?? '';
    this.detail.set(null);
    this.file = null;
    const input = this.fileInput()?.nativeElement;
    if (input) input.value = '';
    this.notice.set('');
    this.loadDocuments();
  }

  loadDocuments(cursor: string | null = null) {
    const source = this.selected();
    if (!source || this.busy()) return;
    if (!cursor) this.clearDocuments();
    this.run('Loading documents…', this.api.listDocuments(source.id, cursor, {
      title: this.documentFilter,
      status: this.statusFilter,
      contentType: this.typeFilter
    }), (page) => {
      this.documents.update(items => [...items, ...page.items]);
      this.documentCursor.set(page.nextCursor);
      this.documentsLoaded.set(true);
    });
  }

  create() {
    const name = this.sourceName.trim(), id = this.scopeId.trim();
    if (this.busy() || !name || (this.scope !== 'USER' && !id)) return;
    const description = this.sourceDescription.trim();
    const input: SourceInput & { description?: string } = this.scope === 'PROJECT' ? { name, scope: this.scope, projectId: id }
      : this.scope === 'CONVERSATION' ? { name, scope: this.scope, conversationId: id } : { name, scope: this.scope };
    if (description) input.description = description;
    this.notice.set('');
    this.run('Creating source…', this.api.createSource(input), source => {
      this.sources.update(items => [source, ...items]);
      this.sourceName = ''; this.sourceDescription = ''; this.scopeId = '';
      this.select(source);
      this.notice.set('Source created.');
    });
  }

  updateSource() {
    const source = this.selected();
    const name = this.editSourceName.trim();
    if (!source || this.busy() || !name) return;
    this.run('Saving source…', this.api.updateSource(source.id, {
      name,
      description: this.editSourceDescription.trim() || null
    }), updated => {
      this.selected.set(updated);
      this.sources.update(items => items.map(item => item.id === updated.id ? updated : item));
      this.notice.set('Source details updated.');
    });
  }

  archiveSource() {
    const source = this.selected();
    if (!source || this.busy() || !globalThis.confirm(`Archive "${source.name}"? Its documents will no longer appear in this library.`)) return;
    this.run('Archiving source…', this.api.archiveSource(source.id), () => {
      this.sources.update(items => items.filter(item => item.id !== source.id));
      this.clearSources();
      this.sourcesLoaded.set(true);
      this.notice.set('Source archived.');
    });
  }

  clearFilters() {
    this.documentFilter = '';
    this.statusFilter = '';
    this.typeFilter = '';
    this.loadDocuments();
  }

  inspect(doc: StudioDocument) {
    if (this.busy() || doc.sourceId !== this.selected()?.id) return;
    this.detail.set(null);
    this.run('Loading document details…', this.api.getDocument(doc.id), value => this.detail.set(value));
  }

  upload(input: HTMLInputElement) {
    const source = this.selected();
    if (!source || !this.file || this.busy()) return;
    this.notice.set('');
    this.run('Uploading document…', this.api.upload(source.id, this.file, this.target || undefined), receipt => {
      this.file = null; input.value = '';
      this.notice.set(`${receipt.idempotent ? 'Already stored' : 'Upload accepted'} · v${receipt.version} · ${receipt.status}`);
      this.loadDocuments();
    });
  }

  canProcess(doc: StudioDocument) {
    return doc.sourceId === this.selected()?.id && !!doc.documentVersionId && (doc.status === 'READY' || doc.status === 'FAILED');
  }

  process(doc: StudioDocument) {
    if (this.busy() || !this.canProcess(doc) || !doc.documentVersionId) return;
    this.notice.set('');
    this.run('Processing document…', this.api.process(doc.id, doc.documentVersionId), result => {
      this.notice.set(`Processed ${doc.title}: ${result.chunkCount} chunks.`);
      this.loadDocuments();
    });
  }

  private clearDocuments() {
    this.documents.set([]); this.documentsLoaded.set(false); this.documentCursor.set(null); this.target = ''; this.detail.set(null);
  }

  private clearSources() {
    this.clearDocuments(); this.sources.set([]); this.sourcesLoaded.set(false);
    this.sourceCursor.set(null); this.selected.set(null); this.file = null;
  }

  private run<T>(label: string, request: Observable<T>, done: (result: T) => void) {
    this.busy.set(label); this.error.set('');
    this.requests.add(request.subscribe({
      next: result => { this.busy.set(''); done(result); },
      error: (err: unknown) => {
        this.busy.set('');
        if (err instanceof HttpErrorResponse && (err.status === 401 || err.status === 403)) this.clearSources();
        this.error.set(err instanceof HttpErrorResponse ? (
          err.status === 401 ? 'Sign in or configure an explicitly enabled development identity to access your library.'
            : err.status === 403 ? 'You do not have access to this resource.'
            : err.status === 0 || err.status >= 500 ? 'The knowledge API is unavailable. Check system status and retry.'
            : err.error?.error?.message ?? 'The knowledge request failed. Refresh and retry.'
        ) : err instanceof Error ? err.message : 'The knowledge request failed.');
      }
    }));
  }
}
