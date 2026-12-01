import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import { DependencyStatus, ReadinessDTO } from '../../core/models/health.models';
import { HealthApiService } from '../../core/services/health-api.service';
import { ProfileService } from '../../core/services/profile.service';
import { ActivityComponent } from './activity.component';

@Component({
  selector: 'aios-dashboard-page',
  standalone: true,
  imports: [RouterLink, StatusPillComponent, ActivityComponent],
  template: `
    <section class="page dashboard-page">
      <div class="page-heading reveal">
        <div><span class="eyebrow">AIOS / Personal studio</span><h1>Welcome{{ profile.name() ? ', ' + profile.name() : ' back' }}.</h1><p class="lede">Pick up a thread, organize what you know, or start something new.</p></div>
      </div>
      <section class="prompt-pad"><label for="dashboard-draft">What would you like to work on?</label>
        <textarea #draft id="dashboard-draft" (input)="prompt.set(draft.value)" maxlength="10000" rows="2" placeholder="Draft a question for your assistant..."></textarea>
        <a class="button button-primary" routerLink="/assistant" [state]="{draft:prompt()}">Open assistant →</a></section>

      <div class="signal-strip reveal delay-1">
        <div class="signal-copy"><span class="signal-orb"></span><div><strong>{{ readinessLabel() }}</strong><p>{{ readinessMessage() }}</p></div></div>
        <aios-status-pill [label]="readinessLabel()" [tone]="readinessTone()" />
      </div>

      <div class="section-heading reveal delay-2"><div><span class="eyebrow">At a glance</span><h2>Studio overview</h2></div></div>
      <div class="dashboard-grid reveal delay-2">
        <article class="feature-card workspace-card"><div class="card-kicker"><span>01</span><span class="card-arrow">↗</span></div><h3>AI Assistant</h3><p>Draft a request and review the reply in context.</p><a routerLink="/assistant" class="text-link">Open assistant workspace <span>→</span></a><div class="card-illustration assistant-illustration"><span></span><span></span><span></span></div></article>
        <article class="feature-card"><div class="card-kicker"><span>02</span><span class="card-arrow">↗</span></div><h3>Projects</h3><p>Give related conversations a home when the shape of the work becomes clear.</p><a routerLink="/projects" class="text-link">View projects <span>→</span></a><div class="line-illustration"><i></i><i></i><i></i></div></article>
        <article class="feature-card system-card"><div class="card-kicker"><span>03</span><button type="button" [disabled]="checking()" (click)="refreshReadiness()">Refresh</button></div><h3>System status</h3><div class="status-row"><span>API readiness</span><aios-status-pill [label]="readinessLabel()" [tone]="readinessTone()" /></div><div class="status-row"><span>PostgreSQL</span><aios-status-pill [label]="dependencyLabel('postgres')" [tone]="dependencyTone('postgres')" /></div><div class="status-row"><span>Redis</span><aios-status-pill [label]="dependencyLabel('redis')" [tone]="dependencyTone('redis')" /></div><div class="status-row"><span>AI engine</span><aios-status-pill [label]="dependencyLabel('aiEngine')" [tone]="dependencyTone('aiEngine')" /></div></article>
      </div>
      <aios-workspace-activity />
      <div class="dashboard-footer"><div><span class="eyebrow">Provider availability</span><p>Service readiness is not a live model test. <a routerLink="/integrations">Review integrations →</a></p></div></div>
      @if (error()) { <p role="alert">{{ error() }}</p> }
    </section>
  `
})
export class DashboardPage implements OnInit, OnDestroy {
  private readonly health = inject(HealthApiService);
  readonly profile = inject(ProfileService);
  readonly prompt = signal('');
  private subscription?: Subscription;
  readonly readiness = signal<'ready' | 'not_ready' | 'unavailable' | 'checking'>('checking');
  readonly dependencies = signal<ReadinessDTO['dependencies'] | null>(null);
  readonly checking = signal(false);
  readonly error = signal('');

  ngOnInit(): void { this.refreshReadiness(); }
  ngOnDestroy(): void { this.subscription?.unsubscribe(); }

  refreshReadiness(): void {
    if (this.checking()) return;
    this.checking.set(true);
    this.error.set('');
    this.subscription = this.health.getReadiness().subscribe({
      next: (response) => {
        if (!response.data?.dependencies
          || response.success !== (response.data.status === 'ready')) {
          this.readiness.set('unavailable');
          this.dependencies.set(null);
          this.error.set('The API returned an incomplete readiness response.');
        } else {
          this.readiness.set(response.data.status);
          this.dependencies.set(response.data.dependencies);
        }
        this.checking.set(false);
      },
      error: () => {
        this.readiness.set('unavailable');
        this.dependencies.set(null);
        this.error.set('API readiness could not be checked. The API may be unavailable.');
        this.checking.set(false);
      }
    });
  }

  readinessLabel(): string {
    if (this.readiness() === 'checking') return 'Checking';
    if (this.readiness() === 'ready') return 'Ready';
    if (this.readiness() === 'not_ready') return 'Not ready';
    return 'Unavailable';
  }

  readinessMessage(): string {
    if (this.readiness() === 'checking') return 'Checking the API dependency status.';
    if (this.readiness() === 'ready') return 'Required API dependencies report ready.';
    if (this.readiness() === 'not_ready') return 'One or more required API dependencies are unavailable.';
    return 'API readiness could not be confirmed.';
  }

  dependencyLabel(name: keyof ReadinessDTO['dependencies']): string {
    const status = this.dependencies()?.[name]?.status;
    return status ? statusLabel(status) : this.readiness() === 'checking' ? 'Checking' : 'Unknown';
  }

  dependencyTone(name: keyof ReadinessDTO['dependencies']): 'ready' | 'muted' | 'warning' {
    const status = this.dependencies()?.[name]?.status;
    return status ? statusTone(status) : this.readiness() === 'checking' ? 'muted' : 'warning';
  }

  readinessTone(): 'ready' | 'muted' | 'warning' {
    if (this.readiness() === 'ready') return 'ready';
    if (this.readiness() === 'checking') return 'muted';
    return 'warning';
  }
}

function statusLabel(status: DependencyStatus): string {
  if (status === 'ok') return 'Ready';
  return status === 'not_configured' ? 'Not configured' : 'Unavailable';
}

function statusTone(status: DependencyStatus): 'ready' | 'muted' | 'warning' {
  if (status === 'ok') return 'ready';
  return status === 'not_configured' ? 'muted' : 'warning';
}
