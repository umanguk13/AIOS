import type {
  KnowledgeChunk,
  RetrievalQuery,
  RetrievalResult
} from './knowledge.contracts.js';

export interface QueryAnalysis {
  normalizedQuery: string;
  terms: readonly string[];
}

export interface RetrievalPlan {
  query: RetrievalQuery;
  strategy: 'PRIMARY';
}

export interface QueryAnalyzer {
  analyze(query: RetrievalQuery): QueryAnalysis;
}

export interface RetrievalPlanner {
  plan(query: RetrievalQuery, analysis: QueryAnalysis): RetrievalPlan;
}

export interface RetrievalCandidateFilter {
  filter(query: RetrievalQuery, candidates: readonly RetrievalResult[]): Promise<RetrievalResult[]>;
}

export interface RetrievalReranker {
  rerank(query: RetrievalQuery, candidates: readonly RetrievalResult[]): Promise<RetrievalResult[]>;
}

export interface RetrievalDeduplicator {
  deduplicate(candidates: readonly RetrievalResult[]): RetrievalResult[];
}

export interface KnowledgeChunkReader {
  get(chunkId: string): Promise<KnowledgeChunk | null>;
}

export type RagTelemetryEventName =
  | 'rag.query.started'
  | 'rag.query.completed'
  | 'rag.query.failed'
  | 'rag.retrieval.started'
  | 'rag.retrieval.completed'
  | 'rag.context.built'
  | 'rag.context.truncated'
  | 'rag.citation.generated';

export interface RagTelemetryEvent {
  event: RagTelemetryEventName;
  requestId: string;
  executionId: string;
  userReference?: string;
  scope?: RetrievalQuery['scope'];
  resultCount?: number;
  latencyMs?: number;
  status?: 'STARTED' | 'COMPLETED' | 'FAILED';
  errorCode?: string;
}

export interface RagTelemetry {
  emit(event: RagTelemetryEvent): void;
}
