import { AppError } from '../../../errors/app-error.js';
import type {
  KnowledgeContext,
  KnowledgeContextItem,
  RagLimits,
  RetrievalQuery,
  RetrievalResult
} from '../contracts/knowledge.contracts.js';
import { validateRetrievalResult } from '../domain/knowledge.validation.js';

export class KnowledgeContextBuilder {
  constructor(private readonly limits: Pick<RagLimits, 'maxResults' | 'maxContextChars'>) {
    if (!Number.isSafeInteger(limits.maxResults) || limits.maxResults < 1
      || !Number.isSafeInteger(limits.maxContextChars) || limits.maxContextChars < 1) {
      throw new AppError(500, 'RAG_CONFIGURATION_ERROR', 'Knowledge context limits are invalid.');
    }
  }

  build(query: RetrievalQuery, candidates: readonly RetrievalResult[]): KnowledgeContext {
    const maxResults = Math.min(query.topK, this.limits.maxResults);
    const items: KnowledgeContextItem[] = [];
    const seenChunks = new Set<string>();
    let characterCount = 0;
    let truncated = false;

    const rankedCandidates = candidates.map(validateRetrievalResult).sort((left, right) => left.rank - right.rank);
    for (const result of rankedCandidates) {
      assertResultWithinAuthorizedScope(query, result);
      if (result.score < query.scoreThreshold || seenChunks.has(result.chunkId)) continue;
      if (items.length >= maxResults) {
        truncated = true;
        break;
      }
      const contentCharacters = Array.from(result.content).length;
      if (characterCount + contentCharacters > this.limits.maxContextChars) {
        truncated = true;
        break;
      }
      seenChunks.add(result.chunkId);
      characterCount += contentCharacters;
      items.push({
        content: result.content,
        trust: 'UNTRUSTED_REFERENCE',
        citation: {
          sourceId: result.provenance.sourceId,
          documentId: result.provenance.documentId,
          documentVersion: result.provenance.documentVersion,
          chunkId: result.provenance.chunkId,
          title: result.provenance.title,
          ...(result.provenance.location ? { location: result.provenance.location } : {})
        },
        score: result.score,
        rank: result.rank
      });
    }

    return { items, characterCount, truncated };
  }
}

function assertResultWithinAuthorizedScope(query: RetrievalQuery, result: RetrievalResult): void {
  if (result.scope !== query.scope) throw scopeDenied();
  if (query.scope === 'USER' && result.ownerId !== query.userId) throw scopeDenied();
  if (query.scope === 'PROJECT' && (!query.projectId || result.projectId !== query.projectId)) throw scopeDenied();
  if (query.scope === 'CONVERSATION' && (!query.conversationId || result.conversationId !== query.conversationId)) {
    throw scopeDenied();
  }
  if (query.scope === 'SYSTEM' && result.scope !== 'SYSTEM') throw scopeDenied();
}

function scopeDenied(): AppError {
  return new AppError(403, 'RAG_SCOPE_FORBIDDEN', 'A retrieval result is outside the authorized knowledge scope.');
}
