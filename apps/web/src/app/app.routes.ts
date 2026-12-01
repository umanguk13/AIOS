import { Routes } from '@angular/router';
import type { CapabilityKey } from './features/capabilities/capability.page';
const guide = (path:CapabilityKey) => ({path,data:{capability:path},loadComponent:() => import('./features/capabilities/capability.page').then(m=>m.CapabilityPage)});

export const appRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'assistant' },
  { path: 'dashboard', loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage) },
  { path: 'assistant', loadComponent: () => import('./features/conversations/conversations.page').then(m=>m.ConversationsPage) },
  { path: 'conversations', loadComponent: () => import('./features/conversations/conversations.page').then((m) => m.ConversationsPage) },
  { path: 'projects', loadComponent: () => import('./features/projects/projects.page').then((m) => m.ProjectsPage) },
  { path: 'memories', loadComponent: () => import('./features/memories/memories.page').then((m) => m.MemoriesPage) },
  { path: 'knowledge', loadComponent: () => import('./features/knowledge/knowledge.page').then(m=>m.KnowledgePage) },
  guide('agents'), guide('skills'),
  { path:'tasks', loadComponent:() => import('./features/tasks/tasks.page').then(m=>m.TasksPage) },
  { path:'workflows', loadComponent:() => import('./features/workflows/workflows.page').then(m=>m.WorkflowsPage) },
  guide('computer'),
  { path:'integrations', loadComponent:() => import('./features/integrations/integrations.page').then(m=>m.IntegrationsPage) },
  { path: 'settings', loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage) },
  guide('security'),
  { path: '**', loadComponent: () => import('./features/not-found/not-found.page').then((m) => m.NotFoundPage) }
];
