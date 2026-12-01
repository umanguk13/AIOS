export interface PendingClarification {
  schemaVersion: '1.0';
  id: string;
  questions: string[];
  expiresAt: string;
}

export function readPendingClarification(value: unknown): PendingClarification | null {
  if (!value || typeof value !== 'object') return null;
  const state = value as Record<string, unknown>;
  const { schemaVersion, id, expiresAt, questions } = state;
  if (schemaVersion !== '1.0'
    || typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id)
    || typeof expiresAt !== 'string' || !Number.isFinite(Date.parse(expiresAt))
    || !Array.isArray(questions) || questions.length < 1 || questions.length > 5
    || !questions.every((item): item is string => typeof item === 'string' && !!item.trim() && item.length <= 1000)) return null;
  return { schemaVersion: '1.0', id, questions, expiresAt };
}
