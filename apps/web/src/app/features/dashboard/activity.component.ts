import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable, map, switchMap, of } from 'rxjs';
import { DevelopmentIdentityService } from '../../core/services/development-identity.service';
import { ConversationApiService } from '../../core/services/conversation-api.service';
import { TaskApiService } from '../../core/services/task-api.service';
import { KnowledgeApiService } from '../../core/services/knowledge-api.service';
import { WorkflowStudio } from '../workflows/workflow-studio';

@Component({selector:'aios-workspace-activity',standalone:true,imports:[RouterLink],template:`
  <div class="section-heading"><h2>Workspace activity</h2></div><div class="module-grid">
    @for (card of cards; track card.title) { <article class="studio-card"><a [routerLink]="card.path"><h3>{{ card.title }} ↗</h3></a>
      @if (card.state()) { <p>{{ card.state() }}</p> } @else { <ul>@for (item of card.rows(); track $index) { <li>{{ item }}</li> } @empty { <li>No matching items in this view.</li> }</ul> }
    </article> }
    <article class="studio-card"><a routerLink="/agents"><h3>Agent activity ↗</h3></a><p>Internal execution history is not exposed to this workspace.</p></article>
    <article class="studio-card"><a routerLink="/workflows"><h3>Workflow activity ↗</h3></a>
      @for (run of workflows.history().slice(0,3); track run.id) { <p>{{ run.workflow }} · {{ run.error ? 'Failed' : 'Completed' }}</p> } @empty { <p>No local workflow runs this session.</p> }</article>
  </div>`})
export class ActivityComponent implements OnInit {
  private readonly identity = inject(DevelopmentIdentityService);
  private readonly conversations = inject(ConversationApiService);
  private readonly tasks = inject(TaskApiService);
  private readonly knowledge = inject(KnowledgeApiService);
  private readonly destroy = inject(DestroyRef);
  readonly workflows = inject(WorkflowStudio);
  private sources() { return this.knowledge.listSources(); }
  readonly cards = [
    this.card('Recent conversations','/conversations',() => this.conversations.listConversations({limit:3}).pipe(map(r => {
      if (!r.data || !r.success) throw new Error('Conversation data unavailable.');
      return r.data.items.map(x => x.title || 'Untitled conversation');
    }))),
    this.card('Pending tasks · first page','/tasks',() => this.tasks.list().pipe(map(p => p.items.filter(x => x.status==='pending').slice(0,3).map(x => x.title)))),
    this.card('Knowledge collections','/knowledge',() => this.sources().pipe(map(p => p.items.slice(0,3).map(x => x.name)))),
    this.card('Documents · first collection','/knowledge',() => this.sources().pipe(switchMap(p => p.items.length ? this.knowledge.listDocuments(p.items[0].id).pipe(map(d => d.items.slice(0,3).map(x => x.title))) : of([]))))
  ];
  private card(title:string,path:string,load:()=>Observable<string[]>) {
    return {title,path,load,state:signal('An authorized workspace session is required.'),rows:signal<string[]>([])};
  }
  ngOnInit() {
    if (!this.identity.getHeaderUserId()) return;
    for (const card of this.cards) {
      card.state.set('Loading...');
      card.load().pipe(takeUntilDestroyed(this.destroy)).subscribe({next:rows => {card.rows.set(rows);card.state.set('');},
        error:() => card.state.set('Could not load this activity. Open the module for details.')});
    }
  }
}
