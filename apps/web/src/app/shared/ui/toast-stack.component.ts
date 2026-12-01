import { Component, inject } from '@angular/core';

import { NotificationService } from '../../core/services/notification.service';

@Component({
  selector: 'aios-toast-stack',
  standalone: true,
  template: `
    <aside class="toast-stack" aria-label="Notifications">
      @for (item of notifications.items(); track item.id) {
        <button class="toast" [class]="item.tone" type="button" (click)="notifications.dismiss(item.id)">
          <span class="toast-dot" aria-hidden="true"></span>
          <span><strong>{{ item.message }}</strong>@if (item.detail) { <small>{{ item.detail }}</small> }</span>
        </button>
      }
    </aside>
  `
})
export class ToastStackComponent {
  readonly notifications = inject(NotificationService);
}
