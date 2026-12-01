import { Injectable, InjectionToken, inject, signal } from '@angular/core';

import { AppConfigService } from '../config/app-config.service';

const storageKey = 'aios.development.userId';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const DEVELOPMENT_IDENTITY_STORAGE = new InjectionToken<Storage | null>('DEVELOPMENT_IDENTITY_STORAGE', {
  providedIn: 'root',
  factory: () => typeof window === 'undefined' ? null : window.sessionStorage
});

@Injectable({ providedIn: 'root' })
export class DevelopmentIdentityService {
  private readonly config = inject(AppConfigService);
  private readonly storage = inject(DEVELOPMENT_IDENTITY_STORAGE);
  readonly userId = signal(this.readStoredUserId());

  get enabled(): boolean {
    return this.config.developmentAuthEnabled && !this.config.production;
  }

  setUserId(value: string): boolean {
    if (!this.enabled || !this.storage) return false;
    const userId = value.trim();
    if (userId && !uuidPattern.test(userId)) return false;
    if (userId) this.storage.setItem(storageKey, userId);
    else this.storage.removeItem(storageKey);
    this.userId.set(userId);
    return true;
  }

  getHeaderUserId(): string | null {
    if (!this.enabled) return null;
    const userId = this.readStoredUserId();
    return userId && uuidPattern.test(userId) ? userId : null;
  }

  private readStoredUserId(): string {
    if (!this.storage || !this.enabled) return '';
    const value = this.storage.getItem(storageKey) ?? '';
    return uuidPattern.test(value) ? value : '';
  }
}
