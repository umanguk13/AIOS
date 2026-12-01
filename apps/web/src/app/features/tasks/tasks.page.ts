import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import { TaskApiService, ManualTask, TerminalStatus } from '../../core/services/task-api.service';

@Component({
  standalone:true, imports:[FormsModule,DatePipe],
  template:`<section class="page"><div class="page-heading compact"><div><span class="eyebrow">Operations / task board</span>
    <h1>Tasks</h1><p class="lede">Track work explicitly. Manual tasks never dispatch a tool or agent.</p></div>
    <button class="button button-primary" (click)="creating.set(!creating())">{{ creating() ? 'Close form' : 'New task' }}</button></div>
    @if (creating()) { <form class="studio-card stack" (ngSubmit)="create()">
      <label>Task title<input required maxlength="300" name="title" [(ngModel)]="title"></label>
      <label>Description<textarea maxlength="4000" name="description" [(ngModel)]="description"></textarea></label>
      <button class="button button-primary" [disabled]="busy() || !title.trim()">Create task</button></form> }
    <div class="section-heading"><h2>Your task board</h2><button (click)="load()" [disabled]="busy()">Refresh</button></div>
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (busy()) { <p role="status">Updating task board...</p> }
    @if (notice()) { <p role="status">{{ notice() }}</p> }
    <div class="module-grid">@for (task of tasks(); track task.id) {
      <article class="studio-card"><span class="eyebrow">{{ task.status }}</span><h3>{{ task.title }}</h3><p>{{ task.description }}</p>
      <p>Created {{ task.createdAt | date:'medium' }}<br>Last change {{ task.updatedAt | date:'medium' }}</p>
      @if (task.status === 'pending') { <div class="action-row"><button (click)="finish(task,'completed')" [disabled]="busy()">Complete</button><button (click)="finish(task,'cancelled')" [disabled]="busy()">Cancel task</button></div> }</article>
    } @empty { @if (!busy() && !error()) { <p>No manual tasks yet. Create one to start your board.</p> } }</div>
    @if (cursor()) { <button [disabled]="busy()" (click)="load(true)">More tasks</button> }</section>`
})
export class TasksPage implements OnInit {
  private readonly api = inject(TaskApiService);
  private readonly destroy = inject(DestroyRef);
  readonly tasks = signal<ManualTask[]>([]); readonly cursor = signal<string|null>(null);
  readonly busy = signal(false); readonly creating = signal(false); readonly error = signal(''); readonly notice = signal('');
  title = ''; description = '';
  ngOnInit() { this.load(); }
  load(more = false) {
    this.run(this.api.list(more ? this.cursor() ?? undefined : undefined), page => {
      this.tasks.update(rows => more ? [...rows,...page.items] : page.items); this.cursor.set(page.nextCursor);
    });
  }
  create() {
    if (!this.title.trim()) return;
    this.run(this.api.create(this.title.trim(),this.description.trim()), row => {
      this.tasks.update(rows => [row,...rows]); this.title = ''; this.description = ''; this.creating.set(false); this.notice.set('Task created.');
    });
  }
  finish(task: ManualTask, status: TerminalStatus) {
    this.run(this.api.finish(task.id,status), row => {
      this.tasks.update(rows => rows.map(t => t.id === row.id ? row : t)); this.notice.set(`Task ${row.status}.`);
    });
  }
  private run<T>(request: Observable<T>, success: (value:T) => void) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.notice.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next:success, error:(err:unknown) => this.error.set(err instanceof HttpErrorResponse
        ? err.error?.error?.message ?? 'Task API unavailable.' : err instanceof Error ? err.message : 'Task request failed.')
    });
  }
}
