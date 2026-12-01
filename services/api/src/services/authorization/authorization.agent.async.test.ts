import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrustedAsyncAgentAuthorizationAdapter } from './authorization.agent.js';
import type { TrustedAuthorizationComposition } from './trusted-authorization.composition.js';
import type {
  AgentAuthorizationEvaluationRequest,
  AgentPlanAuthorizationEvaluationRequest
} from './authorization.service.js';

test('asynchronous agent adapter replaces every caller-supplied authorization context', async () => {
  const calls: string[] = [];
  const authorization = {
    evaluateAgentActivation: async (_agentId: string, contextRef: string) => {
      calls.push(contextRef);
      return { allowed: true };
    },
    evaluateAgentRequest: async (request: AgentAuthorizationEvaluationRequest) => {
      calls.push(request.authenticationContextRef);
      return { allowed: true };
    },
    evaluateAgentPlan: async (request: AgentPlanAuthorizationEvaluationRequest) => {
      calls.push(request.authenticationContextRef);
      return { allowed: true };
    }
  } as unknown as TrustedAuthorizationComposition;
  const adapter = createTrustedAsyncAgentAuthorizationAdapter(authorization, () => 'server-context');

  const request: AgentAuthorizationEvaluationRequest = {
    agentId: 'agent-1',
    requiredPermissions: [],
    resourceReferences: [],
    authenticationContextRef: 'caller-context',
    correlationRef: 'caller-correlation'
  };
  assert.equal(await adapter.authorizeRequest(request), true);
  assert.equal(await adapter.authorizePlan([{
    agentId: 'agent-1',
    requiredPermissions: [],
    resourceReferences: [],
    authenticationContextRef: 'caller-context',
    correlationRef: 'caller-correlation'
  }], 'trusted-plan'), true);
  assert.deepEqual(calls, ['server-context', 'server-context']);
});
