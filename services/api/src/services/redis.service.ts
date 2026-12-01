import { createClient, type RedisClientType } from 'redis';

import type { ApiConfig } from '../config/env.js';

export class RedisService {
  private readonly client: RedisClientType;
  private connecting?: Promise<void>;
  private readonly timeoutMs = 2000;

  constructor(private readonly config: ApiConfig) {
    this.client = createClient({
      url: config.backend.redisUrl,
      socket: { connectTimeout: this.timeoutMs, reconnectStrategy: false },
      disableOfflineQueue: true,
      commandOptions: { timeout: this.timeoutMs }
    });
    this.client.on('error', () => undefined);
  }

  get isEnabled(): boolean {
    return this.config.backend.redisEnabled;
  }

  get isOpen(): boolean {
    return this.client.isOpen;
  }

  async connect(): Promise<void> {
    if (!this.isEnabled || this.client.isReady) return;
    this.connecting ??= this.withDeadline(() => this.client.connect()).then(() => undefined)
      .finally(() => { this.connecting = undefined; });
    await this.connecting;
  }

  async ping(): Promise<string> {
    if (!this.isEnabled) return 'DISABLED';
    await this.connect();
    return this.withDeadline(() => this.client.ping());
  }

  async get(key: string): Promise<string | null> {
    if (!this.isEnabled) return null;
    await this.connect();
    return this.withDeadline(() => this.client.get(key));
  }

  async set(key: string, value: string, expirationSeconds?: number): Promise<void> {
    if (!this.isEnabled) return;
    await this.connect();
    if (expirationSeconds === undefined) {
      await this.withDeadline(() => this.client.set(key, value));
    } else {
      await this.withDeadline(() => this.client.set(key, value, { EX: expirationSeconds }));
    }
  }

  async delete(key: string): Promise<void> {
    if (!this.isEnabled) return;
    await this.connect();
    await this.withDeadline(() => this.client.del(key));
  }

  async disconnect(): Promise<void> {
    if (this.client.isOpen) this.client.destroy();
  }

  private async withDeadline<T>(operation: () => Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            if (this.client.isOpen) this.client.destroy();
            reject(new Error('Redis operation timed out.'));
          }, this.timeoutMs);
        })
      ]);
    } finally { clearTimeout(timer); }
  }
}
