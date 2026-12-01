import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class RequestContextService {
  readonly lastRequestId = signal<string | null>(null);

  createRequestId(): string {
    const requestId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    this.lastRequestId.set(requestId);
    return requestId;
  }

  recordResponse(requestId: string | null): void {
    if (requestId) this.lastRequestId.set(requestId);
  }
}
