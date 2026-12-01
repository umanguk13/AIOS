import type { KnowledgeMetadata, KnowledgeScope } from '../../rag/contracts/knowledge.contracts.js';
import { AppError } from '../../../errors/app-error.js';

export interface ProcessingLimits {
  maxProcessingBytes: number;
  maxTextChars: number;
  maxChunks: number;
  maxChunkChars: number;
  chunkOverlapChars: number;
  maxMetadataBytes: number;
  maxJsonDepth: number;
  maxJsonArrayItems: number;
  maxCsvRows: number;
  maxCsvColumns: number;
  timeoutMs: number;
  deadlineAt?: number;
}

export interface ProcessingStructureUnit {
  content: string;
  headingPath?: string[];
  paragraphRange?: { start: number; end: number };
  rowRange?: { start: number; end: number };
  jsonPath?: string;
  section?: string;
}

export interface NormalizedDocument {
  documentId: string;
  documentVersionId: string;
  ownerId: string;
  scope: KnowledgeScope;
  contentType: string;
  title: string;
  text: string;
  contentHash: string;
  metadata: KnowledgeMetadata;
  structure: ProcessingStructureUnit[];
}

export interface DocumentProcessingInput {
  documentId: string;
  documentVersionId: string;
  ownerId: string;
  scope: KnowledgeScope;
  title: string;
  contentType: string;
  contentHash: string;
  content: Buffer;
  limits: ProcessingLimits;
}

export interface KnowledgeDocumentProcessor {
  readonly contentType: string;
  process(input: DocumentProcessingInput): Promise<Omit<NormalizedDocument, 'ownerId' | 'scope'>>;
}

export interface KnowledgeChunkCandidate {
  sequence: number;
  content: string;
  contentHash: string;
  charCount: number;
  tokenEstimate: number;
  metadata: KnowledgeMetadata;
}

export interface PersistedChunkInput extends KnowledgeChunkCandidate {
  id: string;
  logicalId: string;
  documentId: string;
  documentVersionId: string;
  ownerId: string;
  scope: KnowledgeScope;
  contentType: string;
}

export function normalizeUtf8(input: DocumentProcessingInput): string {
  assertProcessingWithinDeadline(input.limits);
  if (input.content.length === 0) throw processingError('KNOWLEDGE_DOCUMENT_EMPTY', 'Document content is empty.');
  if (input.content.length > input.limits.maxProcessingBytes) {
    throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Document exceeds the processing byte limit.');
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(input.content);
  } catch {
    throw processingError('KNOWLEDGE_PROCESSING_INVALID_CONTENT', 'Document is not valid UTF-8 text.');
  }
  text = text.replace(/\r\n?/g, '\n').normalize('NFC');
  assertProcessingWithinDeadline(input.limits);
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) {
    throw processingError('KNOWLEDGE_PROCESSING_INVALID_CONTENT', 'Document contains prohibited control characters.');
  }
  if (text.length > input.limits.maxTextChars) {
    throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Normalized document exceeds the text character limit.');
  }
  if (text.trim().length === 0) throw processingError('KNOWLEDGE_DOCUMENT_EMPTY', 'Document has no processable text.');
  return text;
}

export function assertProcessingWithinDeadline(limits: ProcessingLimits): void {
  if (limits.deadlineAt !== undefined && Date.now() >= limits.deadlineAt) {
    throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Document processing exceeded its time limit.');
  }
}

export function processingError(
  code: 'KNOWLEDGE_DOCUMENT_EMPTY' | 'KNOWLEDGE_PROCESSING_INVALID_CONTENT' | 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED' | 'KNOWLEDGE_PROCESSING_UNSUPPORTED_TYPE',
  message: string
): AppError {
  const statuses: Record<typeof code, number> = {
    KNOWLEDGE_DOCUMENT_EMPTY: 422,
    KNOWLEDGE_PROCESSING_INVALID_CONTENT: 422,
    KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED: 413,
    KNOWLEDGE_PROCESSING_UNSUPPORTED_TYPE: 415
  };
  return new AppError(statuses[code], code, message);
}
