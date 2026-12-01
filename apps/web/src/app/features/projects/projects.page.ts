import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { ProjectDTO, ProjectStatus } from '../../core/models/project.models';
import { ProjectApiService } from '../../core/services/project-api.service';

@Component({
  selector: 'aios-projects-page',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <section class="page feature-page">
      <div class="page-heading compact">
        <div><span class="eyebrow">Workspace / projects</span><h1>Projects</h1><p class="lede">A little structure for the ideas that grow legs.</p></div>
        <button class="button button-primary" type="button" [disabled]="loading()" (click)="showCreate.set(!showCreate())">New project</button>
      </div>
      @if (error()) { <p role="alert">{{ error() }}</p> }
      @if (notice()) { <p role="status">{{ notice() }}</p> }
      @if (showCreate()) {
        <form class="project-form" (ngSubmit)="createProject()">
          <label for="project-name">Name</label><input id="project-name" name="name" [(ngModel)]="draftName" maxlength="200" required>
          <label for="project-description">Description (optional)</label><textarea id="project-description" name="description" [(ngModel)]="draftDescription" maxlength="4000" rows="3"></textarea>
          <div class="project-actions"><button class="button button-primary" type="submit" [disabled]="loading() || !draftName.trim()">Create project</button><button type="button" [disabled]="loading()" (click)="cancelCreate()">Cancel</button></div>
        </form>
      }
      <div class="project-toolbar">
        <label for="project-status">Show</label>
        <select id="project-status" name="status" [disabled]="loading()" [(ngModel)]="statusFilter" (ngModelChange)="loadProjects()">
          <option value="all">All projects</option><option value="active">Active</option><option value="archived">Archived</option>
        </select>
        <button type="button" [disabled]="loading()" (click)="loadProjects()">Refresh</button>
        @if (loaded()) { <span class="mono-label">{{ projects().length }} PROJECTS</span> }
        @else if (loading()) { <span class="mono-label">LOADING PROJECTS</span> }
        @else { <span class="mono-label">PROJECTS --</span> }
      </div>
      <div class="project-list" [attr.aria-busy]="loading()">
        @for (project of projects(); track project.id) {
          <article class="project-card">
            @if (editingId() === project.id) {
              <form class="project-form" (ngSubmit)="updateProject(project)">
                <label [for]="'project-edit-name-' + project.id">Name</label><input [id]="'project-edit-name-' + project.id" name="editName" [(ngModel)]="editName" maxlength="200" required>
                <label [for]="'project-edit-description-' + project.id">Description</label><textarea [id]="'project-edit-description-' + project.id" name="editDescription" [(ngModel)]="editDescription" maxlength="4000" rows="3"></textarea>
                <div class="project-actions"><button class="button button-primary" type="submit" [disabled]="loading() || !editName.trim()">Save changes</button><button type="button" [disabled]="loading()" (click)="editingId.set(null)">Cancel</button></div>
              </form>
            } @else {
              <div class="project-card-heading"><div><span class="eyebrow">{{ project.status }}</span><h2>{{ project.name }}</h2></div>
                @if (project.status === 'active') { <button type="button" [disabled]="loading()" (click)="beginEdit(project)">Edit</button> }
                @if (project.status === 'active') { <button type="button" [disabled]="loading()" (click)="setStatus(project, 'archived')">Archive</button> }
                @if (project.status === 'archived') { <button type="button" [disabled]="loading()" (click)="setStatus(project, 'active')">Restore</button> }
              </div>
              @if (project.description) { <p>{{ project.description }}</p> }
              <small>Updated {{ project.updatedAt | date:'medium' }}</small>
            }
          </article>
        } @empty {
          @if (loaded() && !loading() && !error()) { <p class="project-empty">No projects in this view yet. Create a project to organize related work.</p> }
        }
      </div>
      @if (loading()) { <p role="status">Loading projects...</p> }
      <a class="back-link" routerLink="/dashboard">Back to overview</a>
    </section>
  `,
  styles: [`
    .project-form, .project-list { display: grid; gap: .75rem; }
    .project-form { padding: 1rem; border: 1px solid currentColor; border-radius: .75rem; }
    .project-form input, .project-form textarea { width: 100%; box-sizing: border-box; font: inherit; }
    .project-form textarea { resize: vertical; }
    .project-actions, .project-toolbar, .project-card-heading { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; }
    .project-toolbar { margin-block: 1.25rem; }
    .project-toolbar .mono-label { margin-inline-start: auto; }
    .project-card { padding: 1rem; border: 1px solid currentColor; border-radius: .75rem; overflow-wrap: anywhere; }
    .project-card-heading div { flex: 1; }
    .project-card h2 { margin-block: .35rem; }
  `]
})
export class ProjectsPage implements OnInit, OnDestroy {
  private readonly api = inject(ProjectApiService);
  private subscription?: Subscription;
  readonly projects = signal<ProjectDTO[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly showCreate = signal(false);
  readonly editingId = signal<string | null>(null);
  statusFilter: ProjectStatus | 'all' = 'all';
  draftName = '';
  draftDescription = '';
  editName = '';
  editDescription = '';

  ngOnInit(): void { this.loadProjects(); }
  ngOnDestroy(): void { this.subscription?.unsubscribe(); }

  loadProjects(): void {
    if (this.loading()) return;
    this.begin();
    const status = this.statusFilter === 'all' ? undefined : this.statusFilter;
    this.subscription = this.api.list({ limit: 100, ...(status ? { status } : {}) }).subscribe({
      next: (response) => {
        if (!response.success || !response.data) { this.fail(response.error?.message ?? 'The project response was incomplete.'); return; }
        this.projects.set(response.data);
        this.loaded.set(true);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  createProject(): void {
    if (this.loading() || !this.draftName.trim()) return;
    this.begin();
    this.subscription = this.api.create({
      name: this.draftName,
      ...(this.draftDescription.trim() ? { description: this.draftDescription.trim() } : {})
    }).subscribe({
      next: (response) => {
        if (!response.success || !response.data) { this.fail(response.error?.message ?? 'The project response was incomplete.'); return; }
        if (this.statusFilter !== 'archived') this.projects.update((items) => [response.data!, ...items]);
        this.cancelCreate();
        this.succeed('Project created.');
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  beginEdit(project: ProjectDTO): void {
    this.editingId.set(project.id);
    this.editName = project.name;
    this.editDescription = project.description ?? '';
  }

  updateProject(project: ProjectDTO): void {
    if (this.loading() || !this.editName.trim()) return;
    this.begin();
    this.subscription = this.api.update(project.id, {
      name: this.editName,
      description: this.editDescription.trim() || null
    }).subscribe({
      next: (response) => {
        if (!response.success || !response.data) { this.fail(response.error?.message ?? 'The project response was incomplete.'); return; }
        this.projects.update((items) => items.map((item) => item.id === project.id ? response.data! : item));
        this.editingId.set(null);
        this.succeed('Project updated.');
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  setStatus(project: ProjectDTO, status: ProjectStatus): void {
    if (this.loading()) return;
    this.begin();
    const request = status === 'archived' ? this.api.archive(project.id) : this.api.restore(project.id);
    this.subscription = request.subscribe({
      next: (response) => {
        if (!response.success || !response.data) { this.fail(response.error?.message ?? 'The project response was incomplete.'); return; }
        this.replaceProject(response.data);
        this.succeed(status === 'archived' ? 'Project archived.' : 'Project restored.');
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  cancelCreate(): void {
    this.showCreate.set(false);
    this.draftName = '';
    this.draftDescription = '';
  }

  private replaceProject(updated: ProjectDTO): void {
    if (this.statusFilter !== 'all' && this.statusFilter !== updated.status) {
      this.projects.update((items) => items.filter((item) => item.id !== updated.id));
      return;
    }
    this.projects.update((items) => items.map((item) => item.id === updated.id ? updated : item));
  }

  private begin(): void { this.loading.set(true); this.error.set(''); this.notice.set(''); }
  private succeed(message: string): void { this.loading.set(false); this.error.set(''); this.notice.set(message); }
  private fail(error: unknown): void {
    const detail = error && typeof error === 'object' && 'error' in error ? error.error : null;
    const apiError = detail && typeof detail === 'object' && 'error' in detail ? detail.error : null;
    const message = apiError && typeof apiError === 'object' && 'message' in apiError
      ? apiError.message : null;
    const httpMessage = error instanceof HttpErrorResponse
      ? error.status === 401 ? 'Sign-in or an explicitly enabled development identity is required.'
        : error.status === 403 ? 'You do not have access to this project.'
          : error.status === 0 || error.status >= 500 ? 'The project API is unavailable. Check system status and retry.'
            : null
      : null;
    this.error.set(typeof error === 'string' ? error
      : httpMessage ?? (typeof message === 'string' ? message : 'The project request failed. Check API status and retry.'));
    this.loading.set(false);
  }
}
