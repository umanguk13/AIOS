import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { HealthApiService } from '../../core/services/health-api.service';
import { ReadinessDTO } from '../../core/models/health.models';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { AppConfigService } from '../../core/config/app-config.service';
import { ApiResponse } from '../../core/models/api.models';

interface Adapter { id:string; isDefault:boolean; capabilities:string[]; health:'not_checked' }

@Component({standalone:true,template:`
  <section class="page"><div class="page-heading compact"><div><span class="eyebrow">System / connections</span><h1>Integrations</h1>
    <p class="lede">Inspect service connectivity without sending prompts or exposing credentials.</p></div>
    <button class="button button-outline" (click)="check()" [disabled]="busy()">Refresh status</button></div>
    @if (error()) { <p role="alert">{{ error() }}</p> }
    <div class="module-grid">@for (service of services; track service.key) { <article class="studio-card">
      <span class="eyebrow">Dependency check</span><h2>{{ service.label }}</h2><p>{{ service.note }}</p>
      <span class="status-pill" [class.ready]="data()?.dependencies?.[service.key]?.status === 'ok'">{{ busy() ? 'Checking' : data()?.dependencies?.[service.key]?.status ?? 'Unknown' }}</span></article> }</div>
    <article class="studio-card"><span class="eyebrow">Server managed</span><h2>Language models</h2>
      <p>Routing and model defaults are configured by the API operator. Engine readiness does not verify a provider key, paid-model availability, or a completed inference.</p>
      <p>No credential entry, model override or paid provider activation is enabled here.</p>
      <button (click)="loadAdapters()" [disabled]="loadingAdapters()">Inspect registered adapters</button>
      @if (providerMessage()) { <p role="status">{{ providerMessage() }}</p> }
      @for (adapter of adapters(); track adapter.id) { <div class="status-row"><strong>{{ adapter.id }} {{ adapter.isDefault ? '(default)' : '' }}</strong>
        <span>{{ adapter.capabilities.join(', ') }} · Health not checked</span></div> }</article></section>`})
export class IntegrationsPage implements OnInit {
  private readonly health = inject(HealthApiService); private readonly destroy = inject(DestroyRef);
  readonly data = signal<ReadinessDTO|null>(null); readonly error = signal(''); readonly busy=signal(false);
  private readonly http = inject(HttpClient); private readonly config = inject(AppConfigService);
  readonly adapters = signal<Adapter[]>([]); readonly providerMessage=signal(''); readonly loadingAdapters=signal(false);
  loadAdapters() {
    if (this.loadingAdapters()) return;
    this.loadingAdapters.set(true); this.providerMessage.set('Loading adapter metadata...'); this.adapters.set([]);
    this.http.get<ApiResponse<{items:Adapter[]}>>(`${this.config.apiBaseUrl}/v1/ai/providers`).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loadingAdapters.set(false))).subscribe({
      next:r => {
        if (!r.success || !r.data) { this.providerMessage.set(r.error?.message ?? 'Incomplete adapter response.'); return; }
        this.adapters.set(r.data.items); this.providerMessage.set(r.data.items.length ? '' : 'No registered adapters.');
      },error:(e:unknown) => this.providerMessage.set(e instanceof HttpErrorResponse && e.status===401 ? 'An authorized session is required to inspect adapters.' : 'Could not load registered adapters.')
    });
  }
  readonly services = [
    {key:'aiEngine',label:'AI engine',note:'Internal Python inference service.'},
    {key:'postgres',label:'PostgreSQL',note:'Workspace records and message history.'},
    {key:'redis',label:'Redis',note:'Configured cache and coordination service.'}
  ] as const;
  ngOnInit() { this.check(); }
  check() {
    if (this.busy()) return; this.busy.set(true); this.error.set('');
    this.health.getReadiness().pipe(takeUntilDestroyed(this.destroy),finalize(() => this.busy.set(false))).subscribe({
      next:r => { this.data.set(r.data); }, error:() => { this.data.set(null); this.error.set('Cannot reach the API readiness service.'); }
    });
  }
}
