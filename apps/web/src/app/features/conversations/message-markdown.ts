import { Component, Pipe, PipeTransform, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

type Span = { kind: 'text' | 'code' | 'strong'; text: string };
type Block = { kind: 'paragraph' | 'heading'; spans: Span[] }
  | { kind: 'list'; items: Span[][] }
  | { kind: 'code'; language: string; text: string };

function spans(value: string): Span[] {
  const parts: Span[] = [];
  let start = 0;
  for (const match of value.matchAll(/`([^`\n]+)`|\*\*([^*\n]+)\*\*/g)) {
    if (match.index > start) parts.push({ kind: 'text', text: value.slice(start, match.index) });
    parts.push(match[1] === undefined ? { kind: 'strong', text: match[2] } : { kind: 'code', text: match[1] });
    start = match.index + match[0].length;
  }
  if (start < value.length) parts.push({ kind: 'text', text: value.slice(start) });
  return parts;
}

@Pipe({ name: 'messageBlocks', standalone: true })
export class MessageBlocks implements PipeTransform {
  transform(value: string): Block[] {
    const blocks: Block[] = [];
    const lines = value.replace(/\r\n?/g, '\n').split('\n');
    let paragraph: string[] = [];
    const flush = () => {
      if (paragraph.length) blocks.push({ kind: 'paragraph', spans: spans(paragraph.join('\n')) });
      paragraph = [];
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const fence = /^```([^`]*)$/.exec(line);
      const heading = /^#{1,6}\s+(.+)/.exec(line);
      if (fence) {
        flush();
        const start = ++i;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) i++;
        blocks.push({ kind: 'code', language: fence[1].trim(), text: lines.slice(start, i).join('\n') });
      } else if (heading) {
        flush(); blocks.push({ kind: 'heading', spans: spans(heading[1]) });
      } else if (/^[-*]\s+/.test(line)) {
        flush();
        const items = [spans(line.replace(/^[-*]\s+/, ''))];
        while (i + 1 < lines.length && /^[-*]\s+/.test(lines[i + 1])) items.push(spans(lines[++i].replace(/^[-*]\s+/, '')));
        blocks.push({ kind: 'list', items });
      } else if (!line.trim()) flush();
      else paragraph.push(line);
    }
    flush();
    return blocks;
  }
}

@Component({
  selector: 'aios-message-markdown', standalone: true, imports: [MessageBlocks, NgTemplateOutlet],
  template: `
    <ng-template #inline let-parts>
      @for (part of parts; track $index) {
        @switch (part.kind) {
          @case ('strong') { <strong>{{ part.text }}</strong> }
          @case ('code') { <code>{{ part.text }}</code> }
          @default { {{ part.text }} }
        }
      }
    </ng-template>
    @for (block of content() | messageBlocks; track $index) {
      @switch (block.kind) {
        @case ('code') { <figure><figcaption>{{ block.language || 'Code' }}</figcaption><pre><code>{{ block.text }}</code></pre></figure> }
        @case ('list') { <ul>@for (item of block.items; track $index) { <li><ng-container *ngTemplateOutlet="inline; context: { $implicit: item }"/></li> }</ul> }
        @case ('heading') { <h3><ng-container *ngTemplateOutlet="inline; context: { $implicit: block.spans }"/></h3> }
        @case ('paragraph') { <p><ng-container *ngTemplateOutlet="inline; context: { $implicit: block.spans }"/></p> }
      }
    }
  `,
  styles: [`
    :host { display: block; line-height: 1.65; }
    p, li { white-space: pre-wrap; } p, ul, figure, h3 { margin: .6rem 0 0; }
    h3 { font-size: 1.05rem; } code, figcaption { font-family: var(--font-mono), monospace; }
    figure { border: 1px solid var(--line); border-radius: .5rem; overflow: hidden; background: var(--paper); }
    figcaption { font-size: .72rem; padding: .45rem .8rem; border-bottom: 1px solid var(--line); }
    pre { padding: .8rem; margin: 0; overflow: auto; }
  `]
})
export class MessageMarkdown { readonly content = input.required<string>(); }
