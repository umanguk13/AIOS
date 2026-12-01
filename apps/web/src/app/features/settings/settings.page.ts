import { TitleCasePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { ThemeMode, ThemeService } from '../../core/services/theme.service';
import { DevelopmentIdentityService } from '../../core/services/development-identity.service';
import { ProfileService } from '../../core/services/profile.service';

@Component({
  selector: 'aios-settings-page',
  standalone: true,
  imports: [FormsModule, RouterLink, TitleCasePipe],
  template: `
    <section class="page feature-page settings-page">
      <div class="page-heading compact reveal"><div><span class="eyebrow">System / preferences</span><h1>Settings</h1><p class="lede">Shape the room. The important things stay yours.</p></div></div>
      <div class="studio-card"><div class="settings-title"><div><span class="eyebrow">Local preferences</span><h2>Your studio</h2></div></div>
      <form class="preference-row" (ngSubmit)="saveProfile()"><label>Display name<input name="profileName" maxlength="60" [(ngModel)]="displayName" placeholder="Guest"></label><div><p>This tab's greeting only. It does not identify you to the API.</p><button type="submit">Save profile</button></div></form>
      @if (profileNotice()) { <p role="status">{{ profileNotice() }}</p> }
      <div class="preference-row"><div><strong>Color mode</strong><p>Follow your device or choose an appearance.</p></div><div class="mode-picker">@for (mode of modes; track mode) { <button type="button" [attr.aria-pressed]="theme.mode() === mode" [class.selected]="theme.mode() === mode" (click)="theme.setMode(mode)">{{ mode | titlecase }}</button> }</div></div>
      <div class="preference-row"><strong>Providers and services</strong><a class="button button-outline" routerLink="/integrations">Open integrations</a></div>
      <div class="preference-row"><strong>Explicit user memory</strong><a class="button button-outline" routerLink="/memories">Manage memories</a></div>
      <div class="preference-row"><strong>Identity and permissions</strong><a class="button button-outline" routerLink="/security">Security &amp; Privacy</a></div>
      @if (developmentIdentity.enabled) {
        <section class="preference-row development-identity" aria-labelledby="development-identity-title">
          <div><strong id="development-identity-title">Development-only API identity</strong><p>Optional test adapter only. Use the UUID of an existing synthetic user in an isolated development database. This does not sign you in or provision an account.</p></div>
          <form (ngSubmit)="saveDevelopmentIdentity()">
            <label for="development-user-id">Synthetic user UUID</label>
            <input id="development-user-id" name="developmentUserId" [(ngModel)]="developmentUserId" autocomplete="off" spellcheck="false">
            <div class="mode-picker"><button type="submit">Save for this session</button><button type="button" (click)="clearDevelopmentIdentity()">Clear</button></div>
            @if (identityNotice()) { <p role="status">{{ identityNotice() }}</p> }
            @if (identityError()) { <p role="alert">{{ identityError() }}</p> }
          </form>
        </section>
      }
      </div>
    </section>
  `,
  styles: [`.development-identity form { display: grid; gap: .75rem; min-width: min(100%, 24rem); } .development-identity input { font: inherit; padding: .6rem; }`]
})
export class SettingsPage {
  readonly theme = inject(ThemeService);
  readonly developmentIdentity = inject(DevelopmentIdentityService);
  readonly modes: ThemeMode[] = ['system', 'light', 'dark'];
  private readonly profile = inject(ProfileService);
  displayName = this.profile.name();
  readonly profileNotice = signal('');
  saveProfile() { this.profile.save(this.displayName); this.displayName=this.profile.name(); this.profileNotice.set('Profile saved for this tab.'); }
  readonly identityNotice = signal('');
  readonly identityError = signal('');
  developmentUserId = this.developmentIdentity.userId();

  saveDevelopmentIdentity(): void {
    this.identityNotice.set('');
    this.identityError.set('');
    if (!this.developmentIdentity.setUserId(this.developmentUserId)) {
      this.identityError.set('Enter a valid UUID for an existing synthetic user.');
      return;
    }
    this.developmentUserId = this.developmentIdentity.userId();
    this.identityNotice.set(this.developmentUserId
      ? 'Development identity saved for this browser session.'
      : 'Development identity cleared for this browser session.');
  }

  clearDevelopmentIdentity(): void {
    this.developmentUserId = '';
    this.saveDevelopmentIdentity();
  }
}
