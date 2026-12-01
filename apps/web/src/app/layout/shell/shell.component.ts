import { Component, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { workspaces } from '../workspaces';
import { ThemeService } from '../../core/services/theme.service';
import { NotificationService } from '../../core/services/notification.service';
import { DevelopmentIdentityService } from '../../core/services/development-identity.service';

@Component({
  selector: 'aios-shell', standalone: true, imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <a class="skip" href="#workspace">Skip to workspace</a>
    <div class="app-frame" [class.nav-open]="navOpen()">
      <aside class="sidebar" id="sidebar">
        <a class="brand-lockup" routerLink="/dashboard" (click)="close()"><div class="brand-mark">A</div><div><strong>AIOS</strong><span>Personal operating studio</span></div></a>
        <nav class="nav-scroll main-nav" aria-label="Primary navigation">
          @for (area of areas; track area) {
            <div class="sidebar-label">{{ area }}</div>
            @for (entry of spaces; track entry.path) {
              @if (entry.group === area) {
                <a [routerLink]="['/',entry.path]" routerLinkActive="active" ariaCurrentWhenActive="page" (click)="close()"><span class="nav-icon" aria-hidden="true">{{ entry.icon }}</span>{{ entry.label }}</a>
              }
            }
          }
        </nav>
        <div class="sidebar-foot"><a class="profile-chip" routerLink="/settings" (click)="close()"><span class="avatar">A</span>{{ identity.userId() ? 'Development profile' : 'Guest workspace' }}<span class="chevron">›</span></a></div>
      </aside>
      <div class="shell-main">
        <header class="topbar">
          <button class="icon-button menu-button" aria-label="Toggle navigation" aria-controls="sidebar" [attr.aria-expanded]="navOpen()" (click)="navOpen.set(!navOpen())">☰</button>
          <div class="breadcrumb"><span>Studio</span><b>/</b><strong>{{ section() }}</strong></div>
          <div class="topbar-actions"><button class="toolbar-button" (click)="openPanel('search')">Search <kbd>Ctrl K</kbd></button>
            <button class="icon-button" aria-label="Notifications" (click)="openPanel('activity')">☷</button>
            <button class="icon-button" aria-label="Cycle color theme" (click)="theme.cycle()">◐</button>
          </div>
        </header>
        <main class="content-area" id="workspace" tabindex="-1"><router-outlet /></main>
      </div>
      <button class="nav-scrim" aria-label="Close navigation" (click)="close()"></button>
    </div>
    <dialog #palette aria-labelledby="palette-title" class="palette">
      <div class="panel-heading"><h2 id="palette-title">{{ panel() === 'search' ? 'Go to workspace' : 'Notifications' }}</h2><button (click)="palette.close()" aria-label="Close dialog">×</button></div>
      @if (panel() === 'search') {
        <input #search type="search" aria-label="Find a workspace" placeholder="Search pages and actions..." [value]="query()" (input)="query.set(search.value)">
        <nav aria-label="Matching workspaces">@for (entry of matches(); track entry.path) {
          <a [routerLink]="['/',entry.path]" (click)="palette.close(); close()">{{ entry.icon }} &nbsp; {{ entry.label }} <small>{{ entry.group }}</small></a>
        } @empty { <p>No workspace matches this search.</p> }</nav>
      } @else {
        @for (item of notices.history(); track item.id) { <p><strong>{{ item.tone }}</strong> · {{ item.message }}</p> }
        @empty { <p>No notifications in this session.</p> }
      }
    </dialog>`
})
export class ShellComponent {
  private readonly router = inject(Router);
  readonly theme = inject(ThemeService);
  readonly identity = inject(DevelopmentIdentityService);
  readonly notices = inject(NotificationService);
  readonly spaces = workspaces;
  readonly areas = ['Workspace','Library','Operations','System'];
  readonly navOpen = signal(false);
  readonly panel = signal<'search'|'activity'>('search');
  readonly query = signal('');
  @ViewChild('palette', {static: true}) palette!: ElementRef<HTMLDialogElement>;

  section() { return this.spaces.find(s => this.router.url.split(/[?#]/)[0] === '/' + s.path)?.label ?? 'Workspace'; }
  matches() { return this.spaces.filter(s => `${s.label} ${s.group}`.toLowerCase().includes(this.query().trim().toLowerCase())); }
  close() { this.navOpen.set(false); }
  openPanel(panel: 'search'|'activity') {
    this.panel.set(panel); this.query.set(''); this.palette.nativeElement.showModal();
    requestAnimationFrame(() => this.palette.nativeElement.querySelector('input')?.focus());
  }
  @HostListener('window:keydown', ['$event']) key(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); this.openPanel('search'); }
    if (event.key === 'Escape') this.close();
  }
}
