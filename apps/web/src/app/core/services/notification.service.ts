import { Injectable, signal } from '@angular/core';

export type NotificationTone = 'success' | 'info' | 'warning' | 'error';

export interface NotificationItem {
  id: number;
  tone: NotificationTone;
  message: string;
  detail?: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private nextId = 0;
  readonly items = signal<NotificationItem[]>([]);
  readonly history = signal<NotificationItem[]>([]);

  show(tone: NotificationTone, message: string, detail?: string): void {
    const id = ++this.nextId;
    this.history.update(items => [{ id, tone, message }, ...items].slice(0, 25));
    this.items.update((items) => [...items, { id, tone, message, detail }]);
    window.setTimeout(() => this.dismiss(id), 5000);
  }

  success(message: string, detail?: string): void { this.show('success', message, detail); }
  info(message: string, detail?: string): void { this.show('info', message, detail); }
  warning(message: string, detail?: string): void { this.show('warning', message, detail); }
  error(message: string, detail?: string): void { this.show('error', message, detail); }

  dismiss(id: number): void { this.items.update((items) => items.filter((item) => item.id !== id)); }
}
