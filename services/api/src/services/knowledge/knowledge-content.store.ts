import { access, mkdir, open, readFile, realpath, unlink } from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../../errors/app-error.js';

export interface KnowledgeContentStore {
  put(storageReference: string, content: Buffer): Promise<void>;
  get(storageReference: string): Promise<Buffer>;
  exists(storageReference: string): Promise<boolean>;
  delete(storageReference: string): Promise<void>;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class LocalKnowledgeContentStore implements KnowledgeContentStore {
  private rootPromise: Promise<string> | null = null;

  constructor(private readonly configuredRoot: string) {
    if (!configuredRoot.trim()) {
      throw new AppError(500, 'KNOWLEDGE_CONFIGURATION_ERROR', 'Knowledge content storage is not configured.');
    }
  }

  async put(storageReference: string, content: Buffer): Promise<void> {
    const filename = await this.resolveReference(storageReference);
    let handle;
    let created = false;
    try {
      handle = await open(filename, 'wx', 0o600);
      created = true;
      await handle.writeFile(content);
      await handle.sync();
    } catch {
      if (handle) await handle.close().catch(() => undefined);
      if (created) await unlink(filename).catch(() => undefined);
      throw new AppError(503, 'KNOWLEDGE_STORAGE_FAILED', 'Knowledge content could not be stored.');
    } finally {
      if (handle) await handle.close().catch(() => undefined);
    }
  }

  async get(storageReference: string): Promise<Buffer> {
    try {
      return await readFile(await this.resolveReference(storageReference));
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(503, 'KNOWLEDGE_STORAGE_FAILED', 'Knowledge content could not be read.');
    }
  }

  async exists(storageReference: string): Promise<boolean> {
    try {
      await access(await this.resolveReference(storageReference));
      return true;
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') return false;
      if (error instanceof AppError) throw error;
      throw new AppError(503, 'KNOWLEDGE_STORAGE_FAILED', 'Knowledge content availability could not be checked.');
    }
  }

  async delete(storageReference: string): Promise<void> {
    try {
      await unlink(await this.resolveReference(storageReference));
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') return;
      if (error instanceof AppError) throw error;
      throw new AppError(503, 'KNOWLEDGE_STORAGE_FAILED', 'Knowledge content cleanup failed.');
    }
  }

  private async resolveReference(reference: string): Promise<string> {
    if (!uuidPattern.test(reference)) {
      throw new AppError(400, 'KNOWLEDGE_INVALID_INPUT', 'Knowledge storage reference is invalid.');
    }
    try {
      if (!this.rootPromise) {
        this.rootPromise = mkdir(path.resolve(this.configuredRoot), { recursive: true })
          .then(() => realpath(path.resolve(this.configuredRoot)));
      }
      const root = await this.rootPromise;
      const filename = path.resolve(root, `${reference.toLowerCase()}.blob`);
      if (!filename.startsWith(`${root}${path.sep}`)) {
        throw new AppError(400, 'KNOWLEDGE_INVALID_INPUT', 'Knowledge storage reference is invalid.');
      }
      return filename;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(503, 'KNOWLEDGE_STORAGE_FAILED', 'Knowledge content storage is unavailable.');
    }
  }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}
