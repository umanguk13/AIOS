import { Component, input } from '@angular/core';

@Component({
  selector: 'aios-status-pill',
  standalone: true,
  template: '<span class="status-pill" [class]="tone()">{{ label() }}</span>'
})
export class StatusPillComponent {
  readonly label = input.required<string>();
  readonly tone = input<'ready' | 'muted' | 'warning'>('muted');
}
