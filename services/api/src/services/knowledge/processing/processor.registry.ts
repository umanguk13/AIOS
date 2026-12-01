import { AppError } from '../../../errors/app-error.js';
import type { KnowledgeDocumentProcessor } from './processing.types.js';

export class KnowledgeDocumentProcessorRegistry {
  private readonly processors = new Map<string, KnowledgeDocumentProcessor>();

  register(processor: KnowledgeDocumentProcessor): void {
    const contentType = normalizeContentType(processor.contentType);
    if (!contentType) throw new AppError(500, 'KNOWLEDGE_PROCESSING_FAILED', 'Processor content type is invalid.');
    if (this.processors.has(contentType)) {
      throw new AppError(500, 'KNOWLEDGE_PROCESSING_FAILED', 'A processor is already registered for this content type.');
    }
    this.processors.set(contentType, processor);
  }

  resolve(contentType: string): KnowledgeDocumentProcessor {
    const processor = this.processors.get(normalizeContentType(contentType));
    if (!processor) {
      throw new AppError(415, 'KNOWLEDGE_PROCESSING_UNSUPPORTED_TYPE', 'Document content type is not supported for processing.');
    }
    return processor;
  }

  listSupportedTypes(): string[] {
    return [...this.processors.keys()].sort();
  }
}

function normalizeContentType(contentType: string): string {
  return typeof contentType === 'string' ? contentType.trim().toLowerCase().split(';', 1)[0] ?? '' : '';
}
