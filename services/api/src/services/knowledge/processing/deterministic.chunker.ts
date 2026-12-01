import { createHash } from 'node:crypto';
import { AppError } from '../../../errors/app-error.js';
import type { KnowledgeJsonValue } from '../../rag/contracts/knowledge.contracts.js';
import type {
  KnowledgeChunkCandidate,
  NormalizedDocument,
  ProcessingLimits,
  ProcessingStructureUnit
} from './processing.types.js';
import { assertProcessingWithinDeadline } from './processing.types.js';

interface ChunkPart {
  text: string;
  source: ProcessingStructureUnit;
}

export class DeterministicKnowledgeChunker {
  chunk(document: NormalizedDocument, limits: ProcessingLimits): KnowledgeChunkCandidate[] {
    const parts = document.structure.flatMap((unit) =>
      splitUnit(unit, limits.maxChunkChars, limits.chunkOverlapChars, limits)
    );
    if (!parts.length) throw new AppError(422, 'KNOWLEDGE_DOCUMENT_EMPTY', 'Document has no processable text.');

    const chunks: Array<{ content: string; parts: ChunkPart[] }> = [];
    let current = '';
    let currentParts: ChunkPart[] = [];
    let previousContent = '';

    const pushCurrent = (): void => {
      const content = current.trim();
      if (content) chunks.push({ content, parts: currentParts });
      previousContent = content;
      current = '';
      currentParts = [];
    };

    for (const part of parts) {
      assertProcessingWithinDeadline(limits);
      const partBoundary = structureBoundary(part.source);
      const currentBoundary = currentParts.length
        ? structureBoundary(currentParts.at(-1)!.source)
        : partBoundary;
      const structureChanged = currentParts.length > 0 && currentBoundary !== partBoundary;
      const separator = current ? '\n\n' : '';
      if (current && (structureChanged || current.length + separator.length + part.text.length > limits.maxChunkChars)) {
        pushCurrent();
      }
      if (!current && !structureChanged && previousContent && limits.chunkOverlapChars > 0) {
        const maxOverlap = Math.min(limits.chunkOverlapChars, Math.max(0, limits.maxChunkChars - part.text.length - 2));
        const overlap = suffixAtBoundary(previousContent, maxOverlap);
        if (overlap && !part.text.startsWith(overlap)) current = overlap;
      }
      const nextSeparator = current ? '\n\n' : '';
      if (current.length + nextSeparator.length + part.text.length > limits.maxChunkChars) {
        current = '';
        currentParts = [];
      }
      current += `${current ? '\n\n' : ''}${part.text}`;
      currentParts.push(part);
      if (current.length >= limits.maxChunkChars) pushCurrent();
    }
    pushCurrent();

    if (chunks.length > limits.maxChunks) {
      throw new AppError(413, 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Document produces more than the configured chunk limit.');
    }
    return chunks.map(({ content, parts: chunkParts }, index) => {
      if (content.length > limits.maxChunkChars) {
        throw new AppError(500, 'KNOWLEDGE_CHUNKING_FAILED', 'Chunk exceeds the configured character limit.');
      }
      const contentHash = createHash('sha256').update(content, 'utf8').digest('hex');
      const metadata: Record<string, KnowledgeJsonValue> = {
        documentId: document.documentId,
        documentVersionId: document.documentVersionId,
        chunkSequence: index + 1,
        contentHash,
        contentType: document.contentType
      };
      mergeStructureMetadata(metadata, chunkParts.map((part) => part.source));
      const metadataSize = Buffer.byteLength(JSON.stringify(metadata), 'utf8');
      if (metadataSize > limits.maxMetadataBytes) {
        throw new AppError(413, 'KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Chunk metadata exceeds the configured limit.');
      }
      return {
        sequence: index + 1,
        content,
        contentHash,
        charCount: content.length,
        tokenEstimate: Math.ceil(content.length / 4),
        metadata
      };
    });
  }
}

function splitUnit(
  unit: ProcessingStructureUnit,
  maximum: number,
  overlap: number,
  limits: ProcessingLimits
): ChunkPart[] {
  const text = unit.content.trim();
  if (!text) return [];
  if (text.length <= maximum) return [{ text, source: unit }];
  const pieceLimit = maximum - Math.min(overlap, maximum - 3) - 2;
  const pieces: ChunkPart[] = [];
  let start = 0;
  while (start < text.length) {
    assertProcessingWithinDeadline(limits);
    const end = chooseBoundary(text, start, pieceLimit);
    const segment = text.slice(start, end).trim();
    if (segment) pieces.push({ text: segment, source: unit });
    start = end;
    while (start < text.length && /\s/.test(text[start] ?? '')) start += 1;
  }
  return pieces;
}

function chooseBoundary(text: string, start: number, maximum: number): number {
  const hardEnd = safeCodePointEnd(text, start, maximum);
  if (hardEnd >= text.length) return text.length;
  const candidates: Array<(text: string, start: number, end: number) => number> = [
    (source, from, end) => lastMatchEnd(source, /\n[ \t]*\n/g, from, end),
    (source, from, end) => lastMatchEnd(source, /\n/g, from, end),
    (source, from, end) => lastMatchEnd(source, /[.!?][ \t]+/g, from, end),
    (source, from, end) => lastMatchEnd(source, /[ \t]+/g, from, end)
  ];
  for (const findBoundary of candidates) {
    const boundary = findBoundary(text, start, hardEnd);
    if (boundary > start) return boundary;
  }
  return hardEnd;
}

function lastMatchEnd(text: string, pattern: RegExp, start: number, end: number): number {
  pattern.lastIndex = start;
  let boundary = -1;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null && match.index + match[0].length <= end) {
    boundary = match.index + match[0].length;
  }
  return boundary;
}

function safeCodePointEnd(text: string, start: number, maximum: number): number {
  let end = Math.min(text.length, start + maximum);
  if (end < text.length && end > start) {
    const previous = text.charCodeAt(end - 1);
    const next = text.charCodeAt(end);
    if (previous >= 0xD800 && previous <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF) end -= 1;
  }
  return end;
}

function suffixAtBoundary(value: string, maximum: number): string {
  if (maximum <= 0) return '';
  if (value.length <= maximum) return value.trim();
  const start = value.length - maximum;
  const boundary = value.indexOf(' ', start);
  const selected = boundary >= start && boundary < value.length - 1 ? boundary + 1 : start;
  return value.slice(selected).trim();
}

function mergeStructureMetadata(
  metadata: Record<string, KnowledgeJsonValue>,
  units: ProcessingStructureUnit[]
): void {
  const heading = units.find((unit) => unit.headingPath?.length)?.headingPath;
  if (heading) metadata.headingPath = heading;
  const paragraphNumbers = units.flatMap((unit) => unit.paragraphRange ? [unit.paragraphRange.start, unit.paragraphRange.end] : []);
  if (paragraphNumbers.length) metadata.paragraphRange = { start: Math.min(...paragraphNumbers), end: Math.max(...paragraphNumbers) };
  const rowNumbers = units.flatMap((unit) => unit.rowRange ? [unit.rowRange.start, unit.rowRange.end] : []);
  if (rowNumbers.length) metadata.rowRange = { start: Math.min(...rowNumbers), end: Math.max(...rowNumbers) };
  const jsonPaths = [...new Set(units.flatMap((unit) => unit.jsonPath ? [unit.jsonPath] : []))];
  if (jsonPaths.length === 1) metadata.jsonPath = jsonPaths[0]!;
  else if (jsonPaths.length > 1) metadata.jsonPaths = jsonPaths.slice(0, 32);
  const sections = [...new Set(units.flatMap((unit) => unit.section ? [unit.section] : []))];
  if (sections.length === 1) metadata.section = sections[0]!;
}

function structureBoundary(unit: ProcessingStructureUnit): string {
  return JSON.stringify({
    headingPath: unit.headingPath ?? [],
    section: unit.section === 'heading' || unit.section === 'code-block' ? unit.section : undefined
  });
}
