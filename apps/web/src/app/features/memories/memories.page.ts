import { DatePipe, JsonPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import type { MemoryDTO, MemoryOverviewDTO, MemoryScope, MemoryStatus, MemoryType } from '../../core/models/memory.models';
import type { ProjectDTO } from '../../core/models/project.models';
import { MemoryApiService } from '../../core/services/memory-api.service';
import { ProjectApiService } from '../../core/services/project-api.service';

@Component({
  selector: 'app-memories-page',
  standalone: true,
  imports: [DatePipe, FormsModule, JsonPipe],
  template: `
    <section class="page feature-page memories-page">
      <header class="page-heading">
        <div>
          <p class="eyebrow">Knowledge &amp; context</p>
          <h1>Memory</h1>
          <p class="muted">Review and manage the memory records available to your workspace.</p>
        </div>
        <button class="primary-button" type="button" (click)="showCreate.set(!showCreate())">
          {{ showCreate() ? 'Close form' : 'Add memory' }}
        </button>
      </header>

      <p class="memory-notice" role="note">
        Memory is explicit and owner-scoped. The Assistant does not automatically capture conversations.
        Search below matches an exact memory key; semantic retrieval is not available.
      </p>

      @if (error()) {
        <div class="error-banner" role="alert">
          <span>{{ error() }}</span>
          <button class="secondary-button" type="button" (click)="loadMemories()">Retry</button>
        </div>
      }
      @if (notice()) {
        <p class="success-banner" role="status">{{ notice() }}</p>
      }

      <section class="memory-overview-section" aria-labelledby="memory-overview-heading" [attr.aria-busy]="overviewLoading()">
        <div class="section-heading">
          <div>
            <h2 id="memory-overview-heading">Overview</h2>
            <p class="muted">Counts and recent records returned by the Memory API.</p>
          </div>
          <button class="secondary-button" type="button" (click)="loadOverview()" [disabled]="overviewLoading()">
            {{ overviewLoading() ? 'Refreshing…' : 'Refresh overview' }}
          </button>
        </div>
        @if (overviewError()) {
          <div class="error-banner" role="alert">
            <span>{{ overviewError() }}</span>
            <button class="secondary-button" type="button" (click)="loadOverview()">Retry</button>
          </div>
        }
        @if (overviewLoading() && !overview()) {
          <p class="loading-state" role="status">Loading memory overview…</p>
        }
        @if (overview(); as data) {
          <div class="memory-overview">
            <article class="memory-stat"><span>Total records</span><strong>{{ data.totalCount }}</strong></article>
            <article class="memory-stat"><span>Active</span><strong>{{ data.activeCount }}</strong></article>
            <article class="memory-stat"><span>Archived</span><strong>{{ data.archivedCount }}</strong></article>
            <article class="memory-stat"><span>Inactive or expired</span><strong>{{ data.inactiveOrExpiredCount }}</strong></article>
          </div>
          <div class="memory-overview-lower">
            <section class="memory-category-card" aria-labelledby="memory-category-heading">
              <h3 id="memory-category-heading">By category</h3>
              <ul class="category-list">
                @for (type of memoryTypes; track type) {
                  <li><span>{{ typeLabel(type) }}</span><strong>{{ data.byType[type] ?? 0 }}</strong></li>
                }
              </ul>
            </section>
            <section class="memory-recent-card" aria-labelledby="memory-recent-heading">
              <h3 id="memory-recent-heading">Recently updated</h3>
              @if (data.recentlyUpdated.length === 0) {
                <p class="muted">No memory records yet.</p>
              } @else {
                <ul class="recent-list">
                  @for (memory of data.recentlyUpdated; track memory.id) {
                    <li>
                      <div>
                        <strong>{{ memory.key }}</strong>
                        <span class="muted">{{ typeLabel(memory.type) }} · {{ scopeLabel(memory) }}</span>
                      </div>
                      <button class="text-button" type="button" (click)="inspect(memory)">Inspect</button>
                    </li>
                  }
                </ul>
              }
            </section>
          </div>
        }
      </section>

      @if (showCreate()) {
        <section class="memory-form-card" aria-labelledby="memory-form-heading">
          <div class="section-heading">
            <div>
              <h2 id="memory-form-heading">{{ editingId() ? 'Edit memory' : 'Add memory' }}</h2>
              <p class="muted">Only supported user and project memory types can be created here.</p>
            </div>
          </div>
          <form class="memory-form" (ngSubmit)="saveMemory()">
            @if (!editingId()) {
              <label>
                Scope
                <select name="draftScope" [(ngModel)]="draftScope" (ngModelChange)="onDraftScopeChange()">
                  <option value="USER">User</option>
                  <option value="PROJECT">Project</option>
                </select>
              </label>
            } @else {
              <p class="read-only-field"><span>Scope</span><strong>{{ scopeLabel(selectedMemory()!) }}</strong></p>
            }
            @if (!editingId() && draftScope === 'PROJECT') {
              <label>
                Project
                <select name="draftProjectId" [(ngModel)]="draftProjectId" required [disabled]="projectsLoading()">
                  <option value="">Select a project</option>
                  @for (project of activeProjects(); track project.id) {
                    <option [value]="project.id">{{ project.name }}</option>
                  }
                </select>
              </label>
              @if (projectsError()) {
                <p class="field-error" role="alert">{{ projectsError() }}</p>
              } @else if (!projectsLoading() && activeProjects().length === 0) {
                <p class="muted">No active projects are available for new project memory.</p>
              }
            }
            @if (!editingId()) {
              <label>
                Category
                <select name="draftType" [(ngModel)]="draftType">
                  @for (type of draftTypes(); track type) {
                    <option [value]="type">{{ typeLabel(type) }}</option>
                  }
                </select>
              </label>
            }
            <label>
              Title / exact key
              <input
                name="draftKey"
                [(ngModel)]="draftKey"
                maxlength="120"
                required
                [readonly]="editingId() !== null"
                placeholder="e.g. preferred_language">
            </label>
            <label>
              {{ editingId() ? 'Updated value' : 'Value' }}
              <textarea name="draftValue" [(ngModel)]="draftValue" rows="4" maxlength="4000" required></textarea>
            </label>
            @if (editingId() && draftValueIsJson) {
              <p class="muted">This record uses a structured JSON value. Keep the editor contents valid JSON.</p>
            }
            <label>
              Description <span class="muted">(optional)</span>
              <textarea name="draftDescription" [(ngModel)]="draftDescription" rows="2" maxlength="1000"></textarea>
            </label>
            @if (formError()) {
              <p class="field-error" role="alert">{{ formError() }}</p>
            }
            <div class="action-row">
              <button class="primary-button" type="submit" [disabled]="loading() || !canSave()">
                {{ loading() ? 'Saving…' : editingId() ? 'Save changes' : 'Create memory' }}
              </button>
              <button class="secondary-button" type="button" (click)="cancelForm()">Cancel</button>
            </div>
          </form>
        </section>
      }

      <section class="memory-library" aria-labelledby="memory-library-heading">
        <div class="section-heading">
          <div>
            <h2 id="memory-library-heading">Memory records</h2>
            <p class="muted">Filter by scope, category, or lifecycle status. Exact-key search is not semantic search.</p>
          </div>
          <button class="secondary-button" type="button" (click)="loadMemories()" [disabled]="loading()">
            {{ loading() ? 'Loading…' : 'Refresh list' }}
          </button>
        </div>
        <form class="memory-filters" (ngSubmit)="loadMemories()">
          <label>
            Scope
            <select name="scopeFilter" [(ngModel)]="scopeFilter" (ngModelChange)="onFilterChange()">
              <option value="ALL">All scopes</option>
              <option value="USER">User</option>
              <option value="PROJECT">Project</option>
              <option value="CONVERSATION">Conversation</option>
            </select>
          </label>
          @if (scopeFilter === 'PROJECT') {
            <label>
              Project
              <select name="projectFilter" [(ngModel)]="projectFilter" (ngModelChange)="onFilterChange()">
                <option value="ALL">All projects</option>
                @for (project of projects(); track project.id) {
                  <option [value]="project.id">{{ project.name }}</option>
                }
              </select>
            </label>
          }
          <label>
            Category
            <select name="typeFilter" [(ngModel)]="typeFilter" (ngModelChange)="onFilterChange()">
              <option value="ALL">All categories</option>
              @for (type of memoryTypes; track type) {
                <option [value]="type">{{ typeLabel(type) }}</option>
              }
            </select>
          </label>
          <label>
            Status
            <select name="statusFilter" [(ngModel)]="statusFilter" (ngModelChange)="onFilterChange()">
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </label>
          <label class="key-search">
            Exact title / key
            <input name="keyQuery" [(ngModel)]="keyQuery" maxlength="120" placeholder="Search a memory key">
          </label>
          <button class="secondary-button filter-submit" type="submit" [disabled]="loading()">Search</button>
        </form>

        @if (loading() && memories().length === 0) {
          <p class="loading-state" role="status">Loading memory records…</p>
        } @else if (memories().length === 0 && !error()) {
          <div class="empty-state">
            <h3>No matching memory records</h3>
            <p class="muted">Adjust the filters or add an explicit memory record.</p>
          </div>
        } @else {
          <div class="memory-list" [attr.aria-busy]="loading()">
            @for (memory of memories(); track memory.id) {
              <article class="memory-card">
                <div class="memory-card-main">
                  <div class="memory-card-heading">
                    <div>
                      <h3>{{ memory.key }}</h3>
                      <p class="muted">{{ typeLabel(memory.type) }} · {{ scopeLabel(memory) }}</p>
                    </div>
                    <span class="status-pill" [class.status-pill-muted]="memory.status !== 'ACTIVE'">{{ statusLabel(memory.status) }}</span>
                  </div>
                  <p class="memory-value">{{ formatValue(memory.value) }}</p>
                  @if (memory.description) {
                    <p class="muted">{{ memory.description }}</p>
                  }
                  <p class="memory-updated">Updated {{ memory.updatedAt | date:'medium' }}</p>
                </div>
                <div class="memory-card-actions">
                  <button class="text-button" type="button" (click)="inspect(memory)">Inspect</button>
                  @if (memory.status === 'ARCHIVED') {
                    <button class="text-button" type="button" (click)="restore(memory)" [disabled]="loading()">Restore</button>
                  } @else {
                    <button class="text-button danger-text" type="button" (click)="requestArchive(memory)" [disabled]="loading()">Archive</button>
                  }
                </div>
              </article>
            }
          </div>
        }

        @if (nextCursor()) {
          <div class="load-more-row">
            <button class="secondary-button" type="button" (click)="loadMemories(true)" [disabled]="loading()">
              {{ loading() ? 'Loading…' : 'Load more' }}
            </button>
          </div>
        }
      </section>

      @if (pendingArchive(); as pending) {
        <div class="confirmation-backdrop" role="presentation">
          <section class="confirmation-card" role="alertdialog" aria-modal="true" aria-labelledby="archive-heading">
            <h2 id="archive-heading">Archive this memory?</h2>
            <p>“{{ pending.key }}” will be hidden from active-only views. You can restore it later.</p>
            <div class="action-row">
              <button class="danger-button" type="button" (click)="confirmArchive()" [disabled]="loading()">
                {{ loading() ? 'Archiving…' : 'Archive memory' }}
              </button>
              <button class="secondary-button" type="button" (click)="pendingArchive.set(null)">Cancel</button>
            </div>
          </section>
        </div>
      }

      @if (detailLoading()) {
        <aside class="memory-detail-panel" aria-live="polite"><p class="loading-state">Loading memory details…</p></aside>
      }
      @if (detailError()) {
        <aside class="memory-detail-panel" role="alert">
          <p class="field-error">{{ detailError() }}</p>
          <button class="secondary-button" type="button" (click)="closeDetail()">Close</button>
        </aside>
      }
      @if (selectedMemory(); as detail) {
        <aside class="memory-detail-panel" aria-labelledby="memory-detail-heading">
          <div class="section-heading">
            <div>
              <p class="eyebrow">Record details</p>
              <h2 id="memory-detail-heading">{{ detail.key }}</h2>
            </div>
            <button class="icon-button" type="button" aria-label="Close memory details" (click)="closeDetail()">×</button>
          </div>
          @if (editingId() === detail.id) {
            <p class="muted">Edit the value and description in the form above.</p>
          } @else {
            <p class="memory-value">{{ formatValue(detail.value) }}</p>
            @if (detail.description) { <p class="muted">{{ detail.description }}</p> }
            <dl class="memory-detail-list">
              <div><dt>Category</dt><dd>{{ typeLabel(detail.type) }}</dd></div>
              <div><dt>Scope</dt><dd>{{ scopeLabel(detail) }}</dd></div>
              <div><dt>Status</dt><dd>{{ statusLabel(detail.status) }}</dd></div>
              <div><dt>Source</dt><dd>{{ detail.source }}</dd></div>
              <div><dt>Confidence</dt><dd>{{ detail.confidence }}</dd></div>
              <div><dt>Importance</dt><dd>{{ detail.importance }}</dd></div>
              <div><dt>Created</dt><dd>{{ detail.createdAt | date:'medium' }}</dd></div>
              <div><dt>Updated</dt><dd>{{ detail.updatedAt | date:'medium' }}</dd></div>
              <div><dt>Expires</dt><dd>{{ detail.expiresAt ? (detail.expiresAt | date:'medium') : 'No expiry configured' }}</dd></div>
            </dl>
            @if (hasMetadata(detail)) {
              <h3>Metadata</h3>
              <pre class="metadata-block">{{ detail.metadata | json }}</pre>
            } @else {
              <p class="muted">No metadata attached.</p>
            }
            <div class="action-row">
              <button class="secondary-button" type="button" (click)="beginEdit(detail)" [disabled]="loading()">Edit value</button>
              @if (detail.status === 'ARCHIVED') {
                <button class="text-button" type="button" (click)="restore(detail)" [disabled]="loading()">Restore</button>
              } @else {
                <button class="text-button danger-text" type="button" (click)="requestArchive(detail)" [disabled]="loading()">Archive</button>
              }
            </div>
          }
        </aside>
      }
    </section>
  `,
  styles: [`
    .memories-page { gap: 1.5rem; }
    .memory-notice { margin: 0; padding: 1rem 1.15rem; border: 1px solid var(--line); border-radius: 12px; color: var(--ink-muted); background: var(--paper-raised); }
    .memory-overview-section, .memory-library, .memory-form-card, .memory-detail-panel { display: grid; gap: 1rem; }
    .section-heading, .memory-card-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; }
    .section-heading h2, .memory-category-card h3, .memory-recent-card h3 { margin: 0; }
    .section-heading p { margin: .35rem 0 0; }
    .memory-overview { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .85rem; }
    .memory-stat, .memory-category-card, .memory-recent-card, .memory-form-card, .memory-detail-panel { padding: 1.1rem; border: 1px solid var(--line); border-radius: 14px; background: var(--paper-raised); }
    .memory-stat { display: grid; gap: .35rem; }
    .memory-stat span { color: var(--ink-muted); font-size: .9rem; }
    .memory-stat strong { font-size: 1.65rem; }
    .memory-overview-lower { display: grid; grid-template-columns: minmax(220px, .75fr) minmax(0, 1.25fr); gap: .85rem; }
    .category-list, .recent-list { list-style: none; margin: .8rem 0 0; padding: 0; }
    .category-list li, .recent-list li { display: flex; align-items: center; justify-content: space-between; gap: .75rem; padding: .65rem 0; border-top: 1px solid var(--line); }
    .recent-list li > div { display: grid; gap: .2rem; min-width: 0; }
    .recent-list .muted { font-size: .82rem; }
    .memory-form-card { background: var(--paper); }
    .memory-form, .memory-filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .9rem; }
    .memory-form label, .memory-filters label { display: grid; gap: .4rem; font-weight: 600; }
    .memory-form input, .memory-form select, .memory-form textarea, .memory-filters input, .memory-filters select {
      width: 100%; padding: .7rem .75rem; border: 1px solid var(--line); border-radius: 8px; color: var(--ink); background: var(--paper);
      font: inherit;
    }
    .memory-form textarea { resize: vertical; }
    .memory-filters { grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 1rem; border: 1px solid var(--line); border-radius: 12px; background: var(--paper-raised); }
    .memory-filters .key-search { grid-column: span 2; }
    .filter-submit { align-self: end; }
    .read-only-field { display: grid; gap: .4rem; margin: 0; padding: .7rem 0; }
    .read-only-field span { color: var(--ink-muted); font-size: .9rem; }
    .memory-list { display: grid; gap: .75rem; }
    .memory-card { display: flex; justify-content: space-between; gap: 1.25rem; padding: 1rem 1.1rem; border: 1px solid var(--line); border-radius: 12px; background: var(--paper-raised); }
    .memory-card-main { min-width: 0; }
    .memory-card h3 { margin: 0; overflow-wrap: anywhere; }
    .memory-card-heading p { margin: .25rem 0 0; }
    .memory-value { margin: .8rem 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    .memory-updated { margin: .7rem 0 0; color: var(--ink-muted); font-size: .82rem; }
    .memory-card-actions { display: flex; flex: 0 0 auto; align-items: flex-start; gap: .75rem; }
    .status-pill { padding: .25rem .55rem; border-radius: 999px; color: var(--success-ink, #176b45); background: var(--success-soft, #e5f4ec); font-size: .78rem; white-space: nowrap; }
    .status-pill-muted { color: var(--ink-muted); background: var(--paper); }
    .text-button, .icon-button { padding: .25rem; border: 0; color: var(--accent); background: transparent; font: inherit; font-weight: 600; cursor: pointer; }
    .danger-text { color: var(--danger, #a53030); }
    .icon-button { font-size: 1.6rem; line-height: 1; }
    .action-row { display: flex; flex-wrap: wrap; align-items: center; gap: .65rem; }
    .load-more-row { display: flex; justify-content: center; }
    .memory-detail-panel { position: fixed; z-index: 20; top: 5vh; right: max(1rem, calc((100vw - 1200px) / 2)); bottom: 5vh; width: min(440px, calc(100vw - 2rem)); overflow: auto; box-shadow: 0 16px 50px #0002; }
    .memory-detail-list { display: grid; gap: .6rem; margin: 1rem 0; }
    .memory-detail-list div { display: grid; grid-template-columns: 7rem 1fr; gap: .7rem; }
    .memory-detail-list dt { color: var(--ink-muted); }
    .memory-detail-list dd { margin: 0; overflow-wrap: anywhere; }
    .metadata-block { max-height: 220px; overflow: auto; padding: .8rem; border-radius: 8px; background: var(--paper); white-space: pre-wrap; overflow-wrap: anywhere; }
    .confirmation-backdrop { position: fixed; z-index: 30; inset: 0; display: grid; place-items: center; padding: 1rem; background: #1118; }
    .confirmation-card { width: min(460px, 100%); padding: 1.25rem; border-radius: 14px; background: var(--paper); box-shadow: 0 16px 50px #0003; }
    .confirmation-card h2 { margin-top: 0; }
    .error-banner, .success-banner { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .85rem 1rem; border-radius: 10px; }
    .error-banner { color: var(--danger, #a53030); background: var(--danger-soft, #fff0f0); }
    .success-banner { margin: 0; color: var(--success-ink, #176b45); background: var(--success-soft, #e5f4ec); }
    .field-error { margin: 0; color: var(--danger, #a53030); }
    .loading-state, .empty-state { padding: 1rem; color: var(--ink-muted); }
    .empty-state { text-align: center; border: 1px dashed var(--line); border-radius: 12px; }
    .empty-state h3 { margin-bottom: .35rem; color: var(--ink); }
    @media (max-width: 850px) {
      .memory-overview { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .memory-overview-lower { grid-template-columns: 1fr; }
      .memory-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 560px) {
      .memory-overview { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .memory-form, .memory-filters { grid-template-columns: 1fr; }
      .memory-filters .key-search { grid-column: auto; }
      .memory-card { display: grid; }
      .memory-card-actions { justify-content: flex-start; }
      .memory-card-heading { align-items: flex-start; }
      .page-heading { align-items: flex-start; }
    }
  `]
})
export class MemoriesPage implements OnInit, OnDestroy {
  readonly memoryTypes: MemoryType[] = [
    'USER_PREFERENCE',
    'USER_FACT',
    'PROJECT_FACT',
    'PROJECT_PREFERENCE',
    'TASK_CONTEXT',
    'SYSTEM_CONTEXT'
  ];

  readonly memories = signal<MemoryDTO[]>([]);
  readonly overview = signal<MemoryOverviewDTO | null>(null);
  readonly projects = signal<ProjectDTO[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly selectedMemory = signal<MemoryDTO | null>(null);
  readonly pendingArchive = signal<MemoryDTO | null>(null);
  readonly loading = signal(false);
  readonly overviewLoading = signal(false);
  readonly projectsLoading = signal(false);
  readonly detailLoading = signal(false);
  readonly showCreate = signal(false);
  readonly error = signal('');
  readonly overviewError = signal('');
  readonly projectsError = signal('');
  readonly detailError = signal('');
  readonly formError = signal('');
  readonly notice = signal('');
  readonly editingId = signal<string | null>(null);

  scopeFilter: MemoryScope | 'ALL' = 'ALL';
  projectFilter = 'ALL';
  typeFilter: MemoryType | 'ALL' = 'ALL';
  statusFilter: MemoryStatus | 'ALL' = 'ALL';
  keyQuery = '';
  draftScope: 'USER' | 'PROJECT' = 'USER';
  draftProjectId = '';
  draftType: MemoryType = 'USER_FACT';
  draftKey = '';
  draftValue = '';
  draftValueIsJson = false;
  draftDescription = '';

  private readonly subscriptions = new Subscription();
  private appliedKey = '';

  constructor(
    private readonly memoryApi: MemoryApiService,
    private readonly projectApi: ProjectApiService
  ) {}

  ngOnInit(): void {
    this.loadOverview();
    this.loadProjects();
    this.loadMemories();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadOverview(): void {
    this.overviewLoading.set(true);
    this.overviewError.set('');
    this.subscriptions.add(this.memoryApi.overview().subscribe({
      next: (response) => {
        this.overviewLoading.set(false);
        if (!response.success || !response.data) {
          this.overviewError.set(response.error?.message ?? 'Could not load the memory overview.');
          return;
        }
        this.overview.set(response.data);
      },
      error: (error: unknown) => {
        this.overviewLoading.set(false);
        this.overviewError.set(this.errorMessage(error, 'Could not load the memory overview.'));
      }
    }));
  }

  loadProjects(): void {
    this.projectsLoading.set(true);
    this.projectsError.set('');
    this.subscriptions.add(this.projectApi.list({ limit: 100 }).subscribe({
      next: (response) => {
        this.projectsLoading.set(false);
        if (!response.success || !response.data) {
          this.projectsError.set(response.error?.message ?? 'Could not load projects.');
          return;
        }
        this.projects.set(response.data);
        if (!this.draftProjectId) {
          this.draftProjectId = this.activeProjects()[0]?.id ?? '';
        }
      },
      error: (error: unknown) => {
        this.projectsLoading.set(false);
        this.projectsError.set(this.errorMessage(error, 'Could not load projects.'));
      }
    }));
  }

  loadMemories(more = false): void {
    if (this.loading()) return;
    this.begin();
    if (!more) {
      this.appliedKey = this.keyQuery.trim();
      this.memories.set([]);
      this.nextCursor.set(null);
    }
    const options = {
      ...(this.scopeFilter === 'ALL' ? {} : { scope: this.scopeFilter }),
      ...(this.scopeFilter === 'PROJECT' && this.projectFilter !== 'ALL' ? { projectId: this.projectFilter } : {}),
      ...(this.typeFilter === 'ALL' ? {} : { type: this.typeFilter }),
      ...(this.statusFilter === 'ALL' ? {} : { status: this.statusFilter }),
      ...(this.appliedKey ? { key: this.appliedKey } : {}),
      ...(more && this.nextCursor() ? { cursor: this.nextCursor()! } : {})
    };
    this.subscriptions.add(this.memoryApi.list(options).subscribe({
      next: (response) => {
        this.loading.set(false);
        if (!response.success || !response.data) {
          this.fail(response.error?.message ?? 'Could not load memory records.');
          return;
        }
        this.memories.set(more ? [...this.memories(), ...response.data.items] : response.data.items);
        this.nextCursor.set(response.data.nextCursor);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.fail(this.errorMessage(error, 'Could not load memory records.'));
      }
    }));
  }

  onFilterChange(): void {
    if (this.scopeFilter !== 'PROJECT') this.projectFilter = 'ALL';
    this.loadMemories();
  }

  onDraftScopeChange(): void {
    this.draftType = this.draftTypes()[0] ?? 'USER_FACT';
    if (this.draftScope === 'PROJECT' && !this.draftProjectId) {
      this.draftProjectId = this.activeProjects()[0]?.id ?? '';
    }
  }

  draftTypes(): MemoryType[] {
    return this.draftScope === 'PROJECT'
      ? ['PROJECT_FACT', 'PROJECT_PREFERENCE']
      : ['USER_FACT', 'USER_PREFERENCE'];
  }

  activeProjects(): ProjectDTO[] {
    return this.projects().filter((project) => project.status === 'active');
  }

  canSave(): boolean {
    if (!this.draftKey.trim() || !this.draftValue.trim()) return false;
    return this.editingId() !== null || this.draftScope !== 'PROJECT' || Boolean(this.draftProjectId);
  }

  saveMemory(): void {
    if (!this.canSave()) return;
    this.begin();
    this.formError.set('');
    const editingId = this.editingId();
    if (editingId) {
      let value: MemoryDTO['value'] = this.draftValue.trim();
      if (this.draftValueIsJson) {
        try {
          value = parseMemoryValue(this.draftValue);
        } catch {
          this.loading.set(false);
          this.formError.set('Enter a valid JSON value.');
          return;
        }
      }
      this.subscriptions.add(this.memoryApi.update(editingId, {
        value,
        ...(this.draftDescription.trim() ? { description: this.draftDescription.trim() } : { description: null })
      }).subscribe({
        next: (response) => {
          this.loading.set(false);
          if (!response.success || !response.data) {
            this.formError.set(response.error?.message ?? 'Could not update this memory.');
            return;
          }
          this.replaceMemory(response.data);
          this.selectedMemory.set(response.data);
          this.editingId.set(null);
          this.showCreate.set(false);
          this.succeed('Memory updated.');
          this.loadOverview();
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.formError.set(this.errorMessage(error, 'Could not update this memory.'));
        }
      }));
      return;
    }

    this.subscriptions.add(this.memoryApi.create({
      scope: this.draftScope,
      ...(this.draftScope === 'PROJECT' ? { projectId: this.draftProjectId } : {}),
      type: this.draftType,
      key: this.draftKey.trim(),
      value: this.draftValue.trim(),
      source: 'USER_EXPLICIT',
      ...(this.draftDescription.trim() ? { description: this.draftDescription.trim() } : {})
    }).subscribe({
      next: (response) => {
        this.loading.set(false);
        if (!response.success || !response.data) {
          this.formError.set(response.error?.message ?? 'Could not create this memory.');
          return;
        }
        this.addMemory(response.data);
        this.clearForm();
        this.showCreate.set(false);
        this.succeed('Memory created.');
        this.loadOverview();
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.formError.set(this.errorMessage(error, 'Could not create this memory.'));
      }
    }));
  }

  inspect(memory: MemoryDTO): void {
    this.detailLoading.set(true);
    this.detailError.set('');
    this.selectedMemory.set(null);
    this.subscriptions.add(this.memoryApi.get(memory.id).subscribe({
      next: (response) => {
        this.detailLoading.set(false);
        if (!response.success || !response.data) {
          this.detailError.set(response.error?.message ?? 'Could not load memory details.');
          return;
        }
        this.selectedMemory.set(response.data);
      },
      error: (error: unknown) => {
        this.detailLoading.set(false);
        this.detailError.set(this.errorMessage(error, 'Could not load memory details.'));
      }
    }));
  }

  beginEdit(memory: MemoryDTO): void {
    this.begin();
    this.formError.set('');
    this.subscriptions.add(this.memoryApi.get(memory.id).subscribe({
      next: (response) => {
        this.loading.set(false);
        if (!response.success || !response.data) {
          this.fail(response.error?.message ?? 'Could not load the latest memory before editing.');
          return;
        }
        const current = response.data;
        this.selectedMemory.set(current);
        this.editingId.set(current.id);
        this.draftKey = current.key;
        if (typeof current.value === 'string') {
          this.draftValueIsJson = false;
          this.draftValue = current.value;
        } else {
          this.draftValueIsJson = true;
          this.draftValue = JSON.stringify(current.value, null, 2) ?? String(current.value);
        }
        this.draftDescription = current.description ?? '';
        this.showCreate.set(true);
        this.formError.set('');
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.fail(this.errorMessage(error, 'Could not load the latest memory before editing.'));
      }
    }));
  }

  requestArchive(memory: MemoryDTO): void {
    this.pendingArchive.set(memory);
  }

  confirmArchive(): void {
    const memory = this.pendingArchive();
    if (!memory || this.loading()) return;
    this.begin();
    this.subscriptions.add(this.memoryApi.archive(memory.id).subscribe({
      next: (response) => {
        this.loading.set(false);
        if (!response.success || !response.data) {
          this.fail(response.error?.message ?? 'Could not archive this memory.');
          return;
        }
        this.pendingArchive.set(null);
        this.replaceMemory(response.data);
        this.succeed('Memory archived.');
        this.loadOverview();
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.fail(this.errorMessage(error, 'Could not archive this memory.'));
      }
    }));
  }

  restore(memory: MemoryDTO): void {
    if (this.loading()) return;
    this.begin();
    this.subscriptions.add(this.memoryApi.restore(memory.id).subscribe({
      next: (response) => {
        this.loading.set(false);
        if (!response.success || !response.data) {
          this.fail(response.error?.message ?? 'Could not restore this memory.');
          return;
        }
        this.replaceMemory(response.data);
        this.succeed('Memory restored.');
        this.loadOverview();
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.fail(this.errorMessage(error, 'Could not restore this memory.'));
      }
    }));
  }

  cancelForm(): void {
    this.clearForm();
    this.showCreate.set(false);
    this.formError.set('');
  }

  closeDetail(): void {
    this.selectedMemory.set(null);
    this.detailError.set('');
    this.detailLoading.set(false);
  }

  typeLabel(type: MemoryType): string {
    const labels: Record<MemoryType, string> = {
      USER_PREFERENCE: 'User preference',
      USER_FACT: 'User fact',
      PROJECT_FACT: 'Project fact',
      PROJECT_PREFERENCE: 'Project preference',
      TASK_CONTEXT: 'Task context',
      SYSTEM_CONTEXT: 'System context'
    };
    return labels[type];
  }

  formatValue(value: MemoryDTO['value']): string {
    return typeof value === 'string' ? value : JSON.stringify(value) ?? String(value);
  }

  statusLabel(status: MemoryStatus): string {
    return status.charAt(0) + status.slice(1).toLowerCase();
  }

  scopeLabel(memory: MemoryDTO): string {
    if (memory.scope === 'USER') return 'User';
    if (memory.scope === 'CONVERSATION') return 'Conversation';
    const project = this.projects().find((item) => item.id === memory.projectId);
    return project ? `Project · ${project.name}` : 'Project · unavailable';
  }

  hasMetadata(memory: MemoryDTO): boolean {
    return Object.keys(memory.metadata ?? {}).length > 0;
  }

  private addMemory(memory: MemoryDTO): void {
    if (!this.matchesCurrentView(memory)) return;
    this.memories.set([memory, ...this.memories().filter((item) => item.id !== memory.id)]);
  }

  private replaceMemory(memory: MemoryDTO): void {
    if (!this.matchesCurrentView(memory)) {
      this.memories.set(this.memories().filter((item) => item.id !== memory.id));
    } else {
      const exists = this.memories().some((item) => item.id === memory.id);
      this.memories.set(exists
        ? this.memories().map((item) => item.id === memory.id ? memory : item)
        : [memory, ...this.memories()]);
    }
    if (this.selectedMemory()?.id === memory.id) this.selectedMemory.set(memory);
  }

  private matchesCurrentView(memory: MemoryDTO): boolean {
    const normalizedKey = this.appliedKey
      .normalize('NFKC')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
    return (this.scopeFilter === 'ALL' || memory.scope === this.scopeFilter)
      && (this.scopeFilter !== 'PROJECT' || this.projectFilter === 'ALL' || memory.projectId === this.projectFilter)
      && (this.typeFilter === 'ALL' || memory.type === this.typeFilter)
      && (this.statusFilter === 'ALL' || memory.status === this.statusFilter)
      && (!normalizedKey || memory.key === normalizedKey);
  }

  private clearForm(): void {
    this.editingId.set(null);
    this.draftScope = 'USER';
    this.draftProjectId = this.activeProjects()[0]?.id ?? '';
    this.draftType = 'USER_FACT';
    this.draftKey = '';
    this.draftValue = '';
    this.draftValueIsJson = false;
    this.draftDescription = '';
  }

  private begin(): void {
    this.loading.set(true);
    this.error.set('');
    this.notice.set('');
  }

  private fail(message: string): void {
    this.error.set(message);
    this.notice.set('');
  }

  private succeed(message: string): void {
    this.error.set('');
    this.notice.set(message);
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      return error.error?.error?.message ?? error.error?.message ?? fallback;
    }
    return fallback;
  }
}

function parseMemoryValue(input: string): MemoryDTO['value'] {
  const parsed: unknown = JSON.parse(input);
  if (!isMemoryValue(parsed)) throw new Error('Memory value must be valid JSON.');
  return parsed;
}

function isMemoryValue(value: unknown): value is MemoryDTO['value'] {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isMemoryValue);
  if (typeof value === 'object') return Object.values(value).every(isMemoryValue);
  return false;
}
