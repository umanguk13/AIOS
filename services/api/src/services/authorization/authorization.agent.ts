import type {
  AgentAuthorizationService,
  AgentDefinition,
  AgentDefinitionActivationAuthorizer
} from '../agents/agent.contract.js';
import { AuthorizationService } from './authorization.service.js';
import type {
  AgentAuthorizationEvaluationRequest,
  AgentPlanAuthorizationEvaluationRequest
} from './authorization.service.js';
import type { TrustedAuthorizationComposition } from './trusted-authorization.composition.js';

export function createAgentActivationAuthorizer(
  authorization: AuthorizationService,
  getTrustedAuthenticationContextRef: () => string
): AgentDefinitionActivationAuthorizer {
  return {
    authorizeActivation(definition: AgentDefinition): boolean {
      return authorization.evaluateAgentActivation(
        definition.agentId,
        getTrustedAuthenticationContextRef(),
        `agent-activation:${definition.agentId}`
      ).allowed;
    }
  };
}

export function createAgentAuthorizationAdapter(
  authorization: AuthorizationService,
  getTrustedAuthenticationContextRef: () => string
): AgentAuthorizationService {
  return {
    authorize(agentId, requiredPermissions, _untrustedContextRef, resourceReferences = []): boolean {
      return authorization.evaluateAgentRequest({
        agentId,
        requiredPermissions,
        authenticationContextRef: getTrustedAuthenticationContextRef(),
        resourceReferences,
        correlationRef: `agent-request:${agentId}`
      }).allowed;
    }
  };
}

export interface TrustedAsyncAgentAuthorizationAdapter {
  authorizeActivation(definition: AgentDefinition): Promise<boolean>;
  authorizeRequest(
    request: Omit<AgentAuthorizationEvaluationRequest, 'authenticationContextRef' | 'correlationRef'>
  ): Promise<boolean>;
  authorizePlan(
    steps: AgentPlanAuthorizationEvaluationRequest['steps'],
    correlationRef: string
  ): Promise<boolean>;
}

export function createTrustedAsyncAgentAuthorizationAdapter(
  authorization: TrustedAuthorizationComposition,
  getTrustedAuthenticationContextRef: () => string
): TrustedAsyncAgentAuthorizationAdapter {
  return {
    async authorizeActivation(definition): Promise<boolean> {
      const decision = await authorization.evaluateAgentActivation(
        definition.agentId,
        getTrustedAuthenticationContextRef(),
        `agent-activation:${definition.agentId}`
      );
      return decision.allowed;
    },
    async authorizeRequest(request): Promise<boolean> {
      const decision = await authorization.evaluateAgentRequest({
        ...request,
        authenticationContextRef: getTrustedAuthenticationContextRef(),
        correlationRef: `agent-request:${request.agentId}`
      });
      return decision.allowed;
    },
    async authorizePlan(steps, correlationRef): Promise<boolean> {
      const decision = await authorization.evaluateAgentPlan({
        steps,
        authenticationContextRef: getTrustedAuthenticationContextRef(),
        correlationRef
      });
      return decision.allowed;
    }
  };
}
