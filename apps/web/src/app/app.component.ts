import { Component } from '@angular/core';

import { ShellComponent } from './layout/shell/shell.component';
import { ToastStackComponent } from './shared/ui/toast-stack.component';

@Component({
  selector: 'aios-root',
  standalone: true,
  imports: [ShellComponent, ToastStackComponent],
  template: '<aios-shell /><aios-toast-stack />'
})
export class AppComponent {}
