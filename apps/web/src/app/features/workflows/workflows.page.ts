import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LocalWorkflow, Operation, WorkflowStudio, operations } from './workflow-studio';

@Component({standalone:true,imports:[FormsModule,DatePipe],template:`
  <section class="page"><div class="page-heading compact"><div><span class="eyebrow">Operations / local studio</span>
    <h1>Workflows</h1><p class="lede">Chain text transformations in this tab. No agent, files, network or background worker is involved.</p></div></div>
    <div class="module-grid"><form class="studio-card stack" (ngSubmit)="save()"><span class="eyebrow">01 / Compose</span><h2>New workflow</h2>
      <label>Name<input name="name" maxlength="100" required [(ngModel)]="name"></label>
      <label for="workflow-operation">Next step</label><select id="workflow-operation" name="operation" [(ngModel)]="next">@for (op of ops; track op) { <option [value]="op">{{ op }}</option> }</select>
      <button type="button" (click)="steps.push(next)" [disabled]="steps.length >= 12">Add step</button>
      <ol>@for (op of steps; track $index) { <li>{{ op }} <button type="button" (click)="steps.splice($index,1)" [attr.aria-label]="'Remove step '+($index+1)">Remove</button></li> }</ol>
      <p>Trigger: manual. Definitions and history clear on reload.</p><button class="button button-primary" [disabled]="!name.trim() || !steps.length">Create workflow</button>
    </form><div class="studio-card stack"><span class="eyebrow">02 / Run</span><h2>Session workflows</h2>
      @for (w of studio.workflows(); track w.id) { <button (click)="choose(w)" [attr.aria-pressed]="current()?.id === w.id">{{ w.name }}</button> }
      @if (current(); as w) { <h3>{{ w.name }}</h3><p>{{ w.steps.join(' → ') }}</p><label>Input text<textarea maxlength="20000" rows="4" [(ngModel)]="input"></textarea></label>
        <button class="button button-primary" (click)="run(w)">Run workflow</button>
        @if (output() !== null) { <strong>Output</strong><pre>{{ output() || '(empty text)' }}</pre> }
      } @else { <p>Create a workflow to run it against your own text.</p> }
    </div></div>@if (error()) { <p role="alert">{{ error() }}</p> }
    <section class="studio-card"><h2>Execution history</h2>
    @for (run of studio.history(); track run.id) { <div class="status-row"><strong>{{ run.workflow }}</strong><span>{{ run.error ?? 'Completed' }} · {{ run.finished }} steps · {{ run.time | date:'mediumTime' }}</span></div> }
    @empty { <p>No local runs this session. No input or output text is recorded in history.</p> }</section></section>`})
export class WorkflowsPage {
  readonly studio = inject(WorkflowStudio);
  readonly ops = operations; steps:Operation[] = []; next:Operation = operations[0]; name=''; input='';
  readonly error = signal(''); readonly current = signal<LocalWorkflow | null>(this.studio.workflows()[0] ?? null); readonly output = signal<string|null>(null);
  choose(w:LocalWorkflow) { this.current.set(w); this.input=''; this.output.set(null); this.error.set(''); }
  save() {
    try { this.choose(this.studio.create(this.name,this.steps)); this.name=''; this.steps=[]; }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'Creation failed.'); }
  }
  run(w:LocalWorkflow) {
    this.output.set(null); this.error.set('');
    try { this.output.set(this.studio.run(w,this.input)); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'Run failed.'); }
  }
}
