import { Component, input } from '@angular/core';

@Component({
  selector: 'aios-empty-state',
  standalone: true,
  template: `
    <div class="empty-state">
      <div class="empty-mark" aria-hidden="true">{{ mark() }}</div>
      <h3>{{ title() }}</h3>
      <p>{{ description() }}</p>
      @if (actionLabel()) {
        <button class="button button-primary" type="button">{{ actionLabel() }}</button>
      }
    </div>
  `
})
export class EmptyStateComponent {
  readonly mark = input('·');
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly actionLabel = input('');
}
