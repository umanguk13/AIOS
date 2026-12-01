import type { BaseConfig } from '@aios/config';
import type { RagLimits } from './contracts/knowledge.contracts.js';

export type RagEnvironmentConfig = Pick<
  BaseConfig,
  | 'ragEnabled'
  | 'ragMaxTopK'
  | 'ragDefaultTopK'
  | 'ragScoreThreshold'
  | 'ragMaxContextChars'
  | 'ragMaxResults'
  | 'ragMaxDocumentSize'
  | 'ragRetrievalTimeoutMs'
>;

export function getRagLimits(config: RagEnvironmentConfig): RagLimits {
  return {
    enabled: config.ragEnabled,
    maxTopK: config.ragMaxTopK,
    defaultTopK: config.ragDefaultTopK,
    scoreThreshold: config.ragScoreThreshold,
    maxContextChars: config.ragMaxContextChars,
    maxResults: config.ragMaxResults,
    maxDocumentSize: config.ragMaxDocumentSize,
    retrievalTimeoutMs: config.ragRetrievalTimeoutMs
  };
}
