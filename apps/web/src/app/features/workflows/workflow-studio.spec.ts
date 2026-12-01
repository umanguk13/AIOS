import '@angular/compiler';
import { describe,expect,it } from 'vitest';
import { WorkflowStudio } from './workflow-studio';
describe('tab-local workflow execution', () => {
  it('passes each step output into the next without retaining text in history', () => {
    const studio = new WorkflowStudio();
    const wf = studio.create('Normalize',['Trim whitespace','Remove duplicate lines','Sort lines']);
    expect(studio.run(wf,'zoo\nbees\n zoo ')).toBe('bees\nzoo');
    expect(studio.history()[0].finished).toBe(3);
    expect(JSON.stringify(studio.history())).not.toContain('bees');
  });
  it('records failure at the exact step and stops', () => {
    const studio = new WorkflowStudio();
    const wf = studio.create('Check',['Trim whitespace','Require nonempty text','Sort lines']);
    expect(() => studio.run(wf,'  ')).toThrow('Step 2');
    expect(studio.history()[0].finished).toBe(1);
  });
});
