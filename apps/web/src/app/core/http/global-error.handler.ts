import { ErrorHandler, Injectable, inject } from '@angular/core';

import { NotificationService } from '../services/notification.service';

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly notifications = inject(NotificationService);

  handleError(error: unknown): void {
    console.error('Unexpected application error', error);
    this.notifications.error('Something unexpected happened. Please try again.');
  }
}
