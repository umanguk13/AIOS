import { Injectable, signal } from '@angular/core';

export const operations = ['Trim whitespace', 'Remove blank lines', 'Remove duplicate lines', 'Sort lines', 'Require nonempty text'] as const;
export type Operation = typeof operations[number];
export interface LocalWorkflow { id: string; name: string; steps: Operation[] }
interface Run { id: string; workflow: string; time: Date; finished: number; error?: string }

export function transform(input: string, op: Operation): string {
  const lines = input.split(/\r?\n/);
  switch (op) {
    case 'Trim whitespace': return lines.map(line => line.trim()).join('\n');
    case 'Remove blank lines': return lines.filter(line => line.trim()).join('\n');
    case 'Remove duplicate lines': return [...new Set(lines)].join('\n');
    case 'Sort lines': return lines.sort().join('\n');
    case 'Require nonempty text':
      if (!input.trim()) throw new Error('The previous step produced no text.');
      return input;
  }
}

@Injectable({providedIn:'root'})
export class WorkflowStudio {
  readonly workflows = signal<LocalWorkflow[]>([]);
  readonly history = signal<Run[]>([]);
  create(name:string, steps: Operation[]) {
    if (!name.trim() || !steps.length || steps.length > 12 || this.workflows().length >= 50)
      throw new Error('A workflow needs a name and 1–12 steps. This session holds up to 50 workflows.');
    const workflow = {id:crypto.randomUUID(),name:name.trim(),steps:[...steps]};
    this.workflows.update(rows => [workflow,...rows]); return workflow;
  }
  run(workflow:LocalWorkflow, input:string) {
    const record:Run = {id:crypto.randomUUID(),workflow:workflow.name,time:new Date(),finished:0};
    let output = input;
    try {
      for (const op of workflow.steps) { output = transform(output,op); record.finished++; }
      return output;
    } catch (error) {
      record.error = `Step ${record.finished + 1}: ${error instanceof Error ? error.message : 'Transformation failed.'}`;
      throw new Error(record.error);
    } finally {
      this.history.update(rows => [record,...rows].slice(0,50));
    }
  }
}
