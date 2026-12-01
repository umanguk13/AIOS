import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';
const storageKey = 'aios-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly mode = signal<ThemeMode>(this.readMode());

  private readonly device = window.matchMedia('(prefers-color-scheme: dark)');
  constructor() {
    const sync = () => this.apply(this.mode());
    sync(); this.device.addEventListener('change',sync);
    inject(DestroyRef).onDestroy(() => this.device.removeEventListener('change',sync));
  }

  setMode(mode: ThemeMode): void {
    this.mode.set(mode);
    localStorage.setItem(storageKey, mode);
    this.apply(mode);
  }

  cycle(): void {
    const next: Record<ThemeMode, ThemeMode> = { system: 'light', light: 'dark', dark: 'system' };
    this.setMode(next[this.mode()]);
  }

  private readMode(): ThemeMode {
    const value = localStorage.getItem(storageKey);
    return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
  }

  private apply(mode: ThemeMode): void {
    const root = this.document.documentElement;
    root.dataset['theme'] = mode === 'system' ? this.device.matches ? 'dark' : 'light' : mode;
  }
}
