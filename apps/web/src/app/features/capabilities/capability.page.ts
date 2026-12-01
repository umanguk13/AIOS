import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

const capabilities = {
  agents: {
    title: 'Agents', subtitle: 'Inspect the workforce contract before delegating work.',
    status: 'Internal only', cards: [
      ['Definitions', 'Supervisor, specialist and critic definitions declare task types, schemas, limits and required permissions. They are not a list of installed agents.'],
      ['Activation', 'An internal authorizer must approve activation. Draft or disabled definitions are not eligible for execution.'],
      ['Runs and history', 'No approved user-facing catalog, invocation or history API. Agent identities and run records are not exposed here.']]
  },
  skills: {
    title: 'Skills & Tools', subtitle: 'Understand the permissions behind a capability.',
    status: 'Registry not exposed', cards: [
      ['Capability contract', 'Agent capabilities declare input and output schemas, operation, resource limits and required permissions. No independent tool catalog API is available.'],
      ['Read and write', 'Knowledge read and write are separate declarations. Declaring a permission does not grant access.'],
      ['Execution', 'Tool activation, invocation and run history require an approved owner-scoped service. No tool is enabled from this page.']]
  },
  computer: {
    title: 'Browser & Computer', subtitle: 'Review what the assistant can access outside this workspace.',
    status: 'Execution blocked', cards: [
      ['Browser', 'Read and interact are separate permissions. There is no connected browser executor or live approval queue.'],
      ['Files and terminal', 'No shell or filesystem bridge is exposed. Choosing a document in Knowledge Studio uploads only that file.'],
      ['Approval boundary', 'A future request must identify the action, target, requester and scope. No action can be approved here until an audited executor and identity controls exist.']]
  },
  security: {
    title: 'Security & Privacy', subtitle: 'Know where your data goes and what stays under your control.',
    status: 'Production identity pending', cards: [
      ['Identity', 'Production sign-in is not deployed. The optional development identity is restricted to synthetic accounts in isolated environments; it is disabled by default.'],
      ['Memory', 'Save memories explicitly. Archive a memory to take it out of the active view. Archive is not permanent erasure.'],
      ['External access', 'Provider credentials stay on the server. Production OIDC, user-facing agent execution and host access await SEC-003 approvals.']]
  }
} as const;

export type CapabilityKey = keyof typeof capabilities;
@Component({
  standalone: true, imports: [RouterLink],
  template: `<section class="page feature-page"><div class="page-heading compact"><div>
    <span class="eyebrow">Workspace / capability guide</span><h1>{{ info.title }}</h1><p class="lede">{{ info.subtitle }}</p>
    </div></div><div class="signal-strip"><strong>Availability</strong><span class="status-pill warning">{{ info.status }}</span></div>
    <div class="module-grid">@for (card of info.cards; track card[0]) {
      <article class="studio-card"><span class="eyebrow">Boundary / 0{{ $index + 1 }}</span><h2>{{ card[0] }}</h2><p>{{ card[1] }}</p></article>
    }</div><a class="back-link" routerLink="/settings">Review workspace settings →</a></section>`
})
export class CapabilityPage {
  readonly info = capabilities[inject(ActivatedRoute).snapshot.data['capability'] as CapabilityKey];
}
