import { Pipe, PipeTransform } from '@angular/core';
import type { OrchestrationExecutionResponse } from '../../core/models/orchestrator.models';

@Pipe({ name: 'replyDetails', standalone: true })
export class ReplyDetails implements PipeTransform {
  transform(metadata: Record<string, unknown>, execution?: OrchestrationExecutionResponse) {
    const rows: { label: string; value: string }[] = [];
    const add = (label: string, value: unknown, suffix = '') => {
      if (typeof value === 'string' && value.trim()) rows.push({ label, value });
      else if (typeof value === 'number' && Number.isFinite(value)) rows.push({ label, value: `${value}${suffix}` });
    };
    add('Provider', execution?.provider ?? metadata['provider']);
    add('Model', execution?.model ?? metadata['model']);
    add('Capability', execution?.capability);
    add('Execution', execution?.executionId ?? metadata['executionId']);
    add('Duration', execution?.latencyMs ?? metadata['latencyMs'], ' ms');
    const budget = execution?.contextBudget ?? metadata['contextBudget'];
    if (budget && typeof budget === 'object') {
      if ('historyMessageCount' in budget) add('History messages', budget.historyMessageCount);
      if ('memoryCount' in budget) add('Memories in context', budget.memoryCount);
    }
    const usage = execution?.usage ?? metadata['usage'];
    if (usage && typeof usage === 'object' && 'totalTokens' in usage) add('Total tokens', usage.totalTokens);
    if ((execution?.fallbackUsed ?? metadata['fallbackUsed']) === true) add('Routing', 'Fallback used');
    return rows;
  }
}
