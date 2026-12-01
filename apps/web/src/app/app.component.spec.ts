import '@angular/compiler';

import { describe, expect, it } from 'vitest';

import { AppComponent } from './app.component';
import { appRoutes } from './app.routes';
import { workspaces } from './layout/workspaces';

describe('Angular bootstrap contract', () => {
  it('defines a root component and application routes', () => {
    expect(AppComponent).toBeDefined();
    for (const workspace of workspaces) expect(appRoutes.find(route => route.path === workspace.path)?.loadComponent).toBeTypeOf('function');
    expect(appRoutes.at(-1)?.path).toBe('**');
  });
});
