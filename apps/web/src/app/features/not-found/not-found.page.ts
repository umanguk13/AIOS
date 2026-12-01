import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'aios-not-found-page',
  standalone: true,
  imports: [RouterLink],
  template: `<section class="page not-found-page"><span class="eyebrow">404 / lost signal</span><h1>This page took<br><em>a different route.</em></h1><p>Nothing is broken. There is simply no workspace here yet.</p><a class="button button-primary" routerLink="/dashboard">Return to overview</a></section>`
})
export class NotFoundPage {}
