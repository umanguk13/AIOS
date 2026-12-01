import {
  AGENT_STATUSES,
  AGENT_CONTRACT_VERSION,
  AgentContractError,
  validateAgentDefinition,
  type AgentCapabilityId,
  type AgentDefinition,
  type AgentDefinitionActivationAuthorizer,
  type AgentOperation,
  type AgentPermission,
  type AgentStatus
} from './agent.contract.js';
import type { TaskIntentCategory } from '@aios/shared-types';

export interface AgentEligibilityFilter {
  taskType?: AgentOperation;
  intent?: TaskIntentCategory;
  capabilityId?: AgentCapabilityId;
  requiredPermissions?: readonly AgentPermission[];
}

export class InMemoryAgentRegistry {
  private readonly agents = new Map<string, AgentDefinition>();

  constructor(private readonly activationAuthorizer: AgentDefinitionActivationAuthorizer) {}

  register(value: unknown): AgentDefinition {
    const definition = validateAgentDefinition(value);
    if (this.agents.has(definition.agentId)) {
      throw new AgentContractError('AGENT_REGISTRATION_CONFLICT', 'Agent identifier is already registered.');
    }
    this.assertActivationAuthorized(definition);
    const stored = freezeDefinition(structuredClone(definition));
    this.agents.set(stored.agentId, stored);
    return structuredClone(stored);
  }

  get(agentId: string): AgentDefinition | undefined {
    const definition = this.agents.get(agentId);
    return definition ? structuredClone(definition) : undefined;
  }

  listEligible(filter: AgentEligibilityFilter = {}): AgentDefinition[] {
    return [...this.agents.values()]
      .filter((definition) => definition.status === 'ACTIVE')
      .filter((definition) => filter.taskType === undefined
        || (definition.supportedTaskTypes.includes(filter.taskType)
          && definition.capabilities.some((capability) => capability.operation === filter.taskType)))
      .filter((definition) => filter.intent === undefined || definition.supportedIntents.includes(filter.intent))
      .filter((definition) => filter.requiredPermissions === undefined
        || filter.requiredPermissions.every((permission) => definition.requestedPermissions.includes(permission)))
      .filter((definition) => filter.capabilityId === undefined
        || definition.capabilities.some((capability) => capability.capabilityId === filter.capabilityId))
      .sort((left, right) => left.agentId.localeCompare(right.agentId))
      .map((definition) => structuredClone(definition));
  }

  updateStatus(agentId: string, status: AgentStatus): AgentDefinition {
    const current = this.agents.get(agentId);
    if (!current) throw new AgentContractError('AGENT_NOT_FOUND', 'Agent is not registered.');
    if (!(AGENT_STATUSES as readonly string[]).includes(status)) {
      throw new AgentContractError('AGENT_DEFINITION_INVALID', 'Agent lifecycle status is invalid.');
    }
    if (status === 'ACTIVE') this.assertActivationAuthorized({ ...current, status });
    const updated = freezeDefinition({ ...current, status, updatedAt: new Date().toISOString() });
    this.agents.set(agentId, updated);
    return structuredClone(updated);
  }

  disable(agentId: string): AgentDefinition {
    return this.updateStatus(agentId, 'DISABLED');
  }

  isContractCompatible(contractVersion: string): boolean {
    return contractVersion === AGENT_CONTRACT_VERSION;
  }

  private assertActivationAuthorized(definition: AgentDefinition): void {
    if (definition.status === 'ACTIVE' && !this.activationAuthorizer.authorizeActivation(structuredClone(definition))) {
      throw new AgentContractError('AGENT_PERMISSION_DENIED', 'Agent activation was not authorized.');
    }
  }
}

function freezeDefinition(definition: AgentDefinition): AgentDefinition {
  for (const capability of definition.capabilities) {
    freezeJson(capability.inputSchema);
    freezeJson(capability.outputSchema);
    Object.freeze(capability.requiredPermissions);
    Object.freeze(capability.limits);
    Object.freeze(capability);
  }
  Object.freeze(definition.capabilities);
  Object.freeze(definition.supportedTaskTypes);
  Object.freeze(definition.supportedIntents);
  Object.freeze(definition.requestedPermissions);
  Object.freeze(definition.dependencies);
  freezeJson(definition.metadata);
  freezeJson(definition.modelConfiguration);
  Object.freeze(definition.owner);
  return Object.freeze(definition);
}

function freezeJson(value: unknown): void {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return;
  Object.values(value).forEach(freezeJson);
  Object.freeze(value);
}
