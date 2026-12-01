export const workspaces = [
  { path: 'dashboard', label: 'Dashboard', icon: '⌂', group: 'Workspace' },
  { path: 'assistant', label: 'AI Assistant', icon: '✦', group: 'Workspace' },
  { path: 'conversations', label: 'Conversations', icon: '◌', group: 'Workspace' },
  { path: 'projects', label: 'Projects', icon: '▦', group: 'Workspace' },
  { path: 'memories', label: 'Memory', icon: '✳', group: 'Library' },
  { path: 'knowledge', label: 'Knowledge Studio', icon: '▤', group: 'Library' },
  { path: 'agents', label: 'Agents', icon: '◎', group: 'Operations' },
  { path: 'skills', label: 'Skills & Tools', icon: '◇', group: 'Operations' },
  { path: 'tasks', label: 'Tasks', icon: '☑', group: 'Operations' },
  { path: 'workflows', label: 'Workflows', icon: '⇢', group: 'Operations' },
  { path: 'computer', label: 'Browser & Computer', icon: '▣', group: 'Operations' },
  { path: 'integrations', label: 'Integrations', icon: '⊕', group: 'System' },
  { path: 'settings', label: 'Settings', icon: '◒', group: 'System' },
  { path: 'security', label: 'Security & Privacy', icon: '◈', group: 'System' }
] as const;
