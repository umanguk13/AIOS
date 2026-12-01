import { createHash } from 'node:crypto';
import { AppError } from '../../../errors/app-error.js';
import type { DocumentProcessingInput, KnowledgeDocumentProcessor, ProcessingStructureUnit } from './processing.types.js';
import { assertProcessingWithinDeadline, normalizeUtf8, processingError } from './processing.types.js';

abstract class BaseTextProcessor implements KnowledgeDocumentProcessor {
  abstract readonly contentType: string;
  protected abstract parse(text: string, input: DocumentProcessingInput): ProcessingStructureUnit[];

  async process(input: DocumentProcessingInput) {
    if (input.contentType !== this.contentType) {
      throw processingError('KNOWLEDGE_PROCESSING_UNSUPPORTED_TYPE', 'No processor is available for this content type.');
    }
    const text = normalizeUtf8(input);
    const structure = this.parse(text, input);
    assertProcessingWithinDeadline(input.limits);
    const normalizedText = structure.map((unit) => unit.content).join('\n\n');
    if (!normalizedText.trim()) throw processingError('KNOWLEDGE_DOCUMENT_EMPTY', 'Document has no processable text.');
    if (normalizedText.length > input.limits.maxTextChars) {
      throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Normalized document exceeds the text character limit.');
    }
    return {
      documentId: input.documentId,
      documentVersionId: input.documentVersionId,
      contentType: input.contentType,
      title: input.title,
      text: normalizedText,
      contentHash: createHash('sha256').update(normalizedText, 'utf8').digest('hex'),
      metadata: {},
      structure
    };
  }
}

export class PlainTextProcessor extends BaseTextProcessor {
  readonly contentType = 'text/plain';

  protected parse(text: string): ProcessingStructureUnit[] {
    return splitParagraphs(text);
  }
}

export class MarkdownProcessor extends BaseTextProcessor {
  readonly contentType = 'text/markdown';

  protected parse(text: string, input: DocumentProcessingInput): ProcessingStructureUnit[] {
    const lines = text.split('\n');
    const units: ProcessingStructureUnit[] = [];
    const headingPath: string[] = [];
    let paragraph: string[] = [];
    let paragraphNumber = 0;
    let codeFence: string | null = null;
    let codeLines: string[] = [];
    let listLines: string[] = [];

    const flushParagraph = (): void => {
      if (paragraph.length) {
        units.push({ content: paragraph.join('\n'), headingPath: [...headingPath], paragraphRange: { start: paragraphNumber, end: paragraphNumber } });
        paragraphNumber += 1;
        paragraph = [];
      }
    };
    const flushList = (): void => {
      if (listLines.length) {
        units.push({ content: listLines.join('\n'), headingPath: [...headingPath], paragraphRange: { start: paragraphNumber, end: paragraphNumber } });
        paragraphNumber += 1;
        listLines = [];
      }
    };
    const flushCode = (): void => {
      if (codeLines.length) {
        units.push({ content: codeLines.join('\n'), headingPath: [...headingPath], section: 'code-block', paragraphRange: { start: paragraphNumber, end: paragraphNumber } });
        paragraphNumber += 1;
        codeLines = [];
      }
    };

    for (const line of lines) {
      assertProcessingWithinDeadline(input.limits);
      const fence = /^\s*(```+|~~~+)/.exec(line)?.[1];
      if (codeFence) {
        flushParagraph();
        flushList();
        codeLines.push(line);
        if (fence?.[0] === codeFence[0] && fence.length >= codeFence.length) {
          codeFence = null;
          flushCode();
        }
        continue;
      }
      if (fence) {
        flushParagraph();
        flushList();
        codeFence = fence;
        codeLines = [line];
        continue;
      }
      const heading = /^(#{1,6})[ \t]+(.+?)\s*#*\s*$/.exec(line);
      if (heading) {
        flushParagraph();
        flushList();
        const level = heading[1].length;
        headingPath.splice(level - 1);
        headingPath[level - 1] = heading[2].trim();
        units.push({ content: `${'#'.repeat(level)} ${heading[2].trim()}`, headingPath: [...headingPath], section: 'heading' });
        continue;
      }
      if (/^\s*(?:[-+*]|\d+[.)])[ \t]+/.test(line)) {
        flushParagraph();
        listLines.push(line);
      } else if (!line.trim()) {
        flushParagraph();
        flushList();
      } else {
        flushList();
        paragraph.push(line);
      }
    }
    flushParagraph();
    flushList();
    if (codeFence) flushCode();
    return units;
  }
}

export class JsonDocumentProcessor extends BaseTextProcessor {
  readonly contentType = 'application/json';

  protected parse(text: string, input: DocumentProcessingInput): ProcessingStructureUnit[] {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      throw new AppError(422, 'KNOWLEDGE_PROCESSING_INVALID_CONTENT', 'JSON document syntax is invalid.');
    }
    assertProcessingWithinDeadline(input.limits);
    validateJsonBounds(parsed, input.limits.maxJsonDepth, input.limits.maxJsonArrayItems, input.limits);
    const canonical = canonicalJson(parsed, 0, input.limits.maxJsonDepth, input.limits);
    if (canonical.length > input.limits.maxTextChars) {
      throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'Normalized JSON exceeds the text character limit.');
    }
    const leaves: ProcessingStructureUnit[] = [];
    flattenJson(parsed, 'root', leaves, input.limits.maxTextChars, input);
    if (!leaves.length) leaves.push({ content: `root: ${canonical}`, jsonPath: 'root' });
    return leaves;
  }
}

export class CsvDocumentProcessor extends BaseTextProcessor {
  readonly contentType = 'text/csv';

  protected parse(text: string, input: DocumentProcessingInput): ProcessingStructureUnit[] {
    const rows = parseCsv(text, input.limits.maxCsvRows, input.limits.maxCsvColumns, input);
    if (rows.length < 2) throw processingError('KNOWLEDGE_DOCUMENT_EMPTY', 'CSV document must contain a header and at least one row.');
    const headers = rows[0].map((value, index) => value.trim() || `column_${index + 1}`);
    const units: ProcessingStructureUnit[] = [];
    for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex];
      const cells = headers.map((header, columnIndex) => `${header}: ${row[columnIndex] ?? ''}`);
      units.push({
        content: cells.join(' | '),
        rowRange: { start: rowIndex + 1, end: rowIndex + 1 },
        section: 'csv-row'
      });
    }
    return units;
  }
}

function splitParagraphs(text: string): ProcessingStructureUnit[] {
  const blocks = text.split(/\n[ \t]*\n+/).map((block) => block.trim()).filter(Boolean);
  return blocks.map((content, index) => ({
    content,
    paragraphRange: { start: index + 1, end: index + 1 }
  }));
}

function validateJsonBounds(
  value: unknown,
  maxDepth: number,
  maxArrayItems: number,
  limits: DocumentProcessingInput['limits']
): void {
  const stack: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }];
  while (stack.length) {
    assertProcessingWithinDeadline(limits);
    const item = stack.pop();
    if (!item) continue;
    if (item.depth > maxDepth) throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'JSON nesting exceeds the configured limit.');
    if (typeof item.value === 'string' && item.value.length > 100000) {
      throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'JSON string exceeds the configured limit.');
    }
    if (Array.isArray(item.value)) {
      if (item.value.length > maxArrayItems) throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'JSON array exceeds the configured limit.');
      item.value.forEach((child) => stack.push({ value: child, depth: item.depth + 1 }));
    } else if (item.value !== null && typeof item.value === 'object') {
      const entries = Object.entries(item.value);
      if (entries.length > maxArrayItems) throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'JSON object exceeds the configured item limit.');
      entries.forEach(([key, child]) => {
        if (key.length > 1024) throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'JSON key exceeds the configured limit.');
        stack.push({ value: child, depth: item.depth + 1 });
      });
    }
  }
}

function canonicalJson(
  value: unknown,
  depth: number,
  maxDepth: number,
  limits: DocumentProcessingInput['limits']
): string {
  assertProcessingWithinDeadline(limits);
  if (depth > maxDepth) throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'JSON nesting exceeds the configured limit.');
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item, depth + 1, maxDepth, limits)).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) => compareKeys(left, right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item, depth + 1, maxDepth, limits)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function flattenJson(
  value: unknown,
  path: string,
  units: ProcessingStructureUnit[],
  maxTextChars: number,
  input: DocumentProcessingInput
): void {
  assertProcessingWithinDeadline(input.limits);
  if (Array.isArray(value)) {
    if (!value.length) units.push({ content: `${path}: []`, jsonPath: path });
    value.forEach((item, index) => flattenJson(item, `${path}[${index}]`, units, maxTextChars, input));
    return;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) => compareKeys(left, right));
    if (!entries.length) units.push({ content: `${path}: {}`, jsonPath: path });
    entries.forEach(([key, item]) => flattenJson(item, `${path}.${key}`, units, maxTextChars, input));
    return;
  }
  const content = `${path}: ${JSON.stringify(value)}`;
  if (content.length > maxTextChars) throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'JSON leaf exceeds the text limit.');
  units.push({ content, jsonPath: path });
}

function parseCsv(
  text: string,
  maxRows: number,
  maxColumns: number,
  input: DocumentProcessingInput
): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  const pushField = (): void => {
    row.push(field);
    if (row.length > maxColumns) throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'CSV column count exceeds the configured limit.');
    field = '';
    closedQuote = false;
  };
  const pushRow = (): void => {
    pushField();
    rows.push(row);
    if (rows.length > maxRows) throw processingError('KNOWLEDGE_PROCESSING_LIMIT_EXCEEDED', 'CSV row count exceeds the configured limit.');
    row = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    if (index % 1024 === 0) assertProcessingWithinDeadline(input.limits);
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        field += char;
      }

      continue;
    }
    if (closedQuote && char !== ',' && char !== '\n') {
      throw processingError('KNOWLEDGE_PROCESSING_INVALID_CONTENT', 'CSV contains malformed quoting.');
    }
    if (char === '"' && field.length === 0 && !closedQuote) quoted = true;
    else if (char === ',') pushField();
    else if (char === '\n') pushRow();
    else if (char === '"') throw processingError('KNOWLEDGE_PROCESSING_INVALID_CONTENT', 'CSV contains malformed quoting.');
    else field += char;
  }
  if (quoted) throw processingError('KNOWLEDGE_PROCESSING_INVALID_CONTENT', 'CSV contains an unclosed quoted field.');
  if (field.length || row.length || closedQuote) pushRow();
  if (rows.length && rows.at(-1)?.every((cell) => cell === '')) rows.pop();
  if (rows.length && rows.some((item) => item.length !== rows[0].length)) {
    throw processingError('KNOWLEDGE_PROCESSING_INVALID_CONTENT', 'CSV rows have inconsistent column counts.');
  }
  return rows;
}

function compareKeys(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
