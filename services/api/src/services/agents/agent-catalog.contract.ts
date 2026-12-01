import type {
  AgentCapability,
  AgentCapabilityId,
  AgentDefinition,
  AgentJsonValue,
  AgentPermission
} from './agent.contract.js';

export const AGENT_CATALOG_VERSION_STATES = [
  'DRAFT',
  'VALIDATING',
  'VALIDATED',
  'PUBLISHED',
  'ACTIVE',
  'DISABLED',
  'DEPRECATED',
  'ARCHIVED'
] as const;
export type AgentCatalogVersionState = typeof AGENT_CATALOG_VERSION_STATES[number];

export const AGENT_CATALOG_DEFINITION_STATES = [
  'DRAFT', 'ACTIVE', 'DISABLED', 'DEPRECATED', 'ARCHIVED'
] as const;
export type AgentCatalogDefinitionState = typeof AGENT_CATALOG_DEFINITION_STATES[number];

export type AgentCatalogAdapterType = 'UNAVAILABLE' | 'DETERMINISTIC_TEST';
export type AgentCatalogProvisioningSource = 'TRUSTED_INTERNAL_SERVICE';

export const AGENT_CATALOG_VERSION_TRANSITIONS: Readonly<
Record<AgentCatalogVersionState, readonly AgentCatalogVersionState[]>
> = Object.freeze({
  DRAFT: ['VALIDATING'],
  VALIDATING: ['VALIDATED'],
  VALIDATED: ['PUBLISHED'],
  PUBLISHED: ['ACTIVE', 'DEPRECATED'],
  ACTIVE: ['DISABLED', 'DEPRECATED'],
  DISABLED: ['ACTIVE', 'DEPRECATED', 'ARCHIVED'],
  DEPRECATED: ['ARCHIVED'],
  ARCHIVED: []
});

export type AgentCatalogEventType =
  | 'DEFINITION_CREATED'
  | 'VERSION_CREATED'
  | 'VERSION_VALIDATING'
  | 'VERSION_VALIDATED'
  | 'VERSION_PUBLISHED'
  | 'VERSION_ACTIVATED'
  | 'VERSION_DISABLED'
  | 'VERSION_DEPRECATED'
  | 'VERSION_ARCHIVED'
  | 'MUTATION_DENIED';

export interface AgentCatalogCapabilityMetadata {
  capabilityId: AgentCapabilityId;
  displayName: string;
  description: string;
  adapterType: AgentCatalogAdapterType;
}

export interface CreateAgentCatalogDefinitionInput {
  agentId: string;
  stableKey: string;
  owner: AgentDefinition['owner'];
}

export interface CreateAgentCatalogVersionInput {
  definition: AgentDefinition;
  capabilities: readonly AgentCatalogCapabilityMetadata[];
}

export interface AgentCatalogDefinitionRecord {
  agentId: string;
  stableKey: string;
  owner: AgentDefinition['owner'];
  status: AgentCatalogDefinitionState;
  provisioningSource: AgentCatalogProvisioningSource;
  createdByPrincipalId: string;
  metadataVersion: '1.0';
  createdAt: string;
  updatedAt: string;
}

export interface AgentCatalogCapabilityRecord {
  capability: AgentCapability;
  capabilityKey: string;
  displayName: string;
  description: string;
  inputSchemaRef: string;
  outputSchemaRef: string;
  status: AgentCatalogVersionState;
  adapterType: AgentCatalogAdapterType;
  createdByPrincipalId: string;
}

export interface AgentCatalogVersionRecord {
  agentId: string;
  version: string;
  status: AgentCatalogVersionState;
  contractSchemaVersion: string;
  definition: AgentDefinition;
  capabilities: readonly AgentCatalogCapabilityRecord[];
  createdByPrincipalId: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentCatalogExecutionResolution {
  agentId: string;
  version: string;
  capabilityId: AgentCapabilityId;
  definition: AgentDefinition;
  capability: AgentCapability;
  declaredPermissions: readonly AgentPermission[];
  adapterType: 'DETERMINISTIC_TEST';
}

export type AgentCatalogJson = AgentJsonValue;

export type AgentCatalogErrorCode =
  | 'CATALOG_REQUEST_INVALID'
  | 'CATALOG_DEFINITION_INVALID'
  | 'CATALOG_NOT_FOUND'
  | 'CATALOG_DUPLICATE'
  | 'CATALOG_SCOPE_UNSUPPORTED'
  | 'CATALOG_OWNERSHIP_DENIED'
  | 'CATALOG_AUTHORIZATION_DENIED'
  | 'CATALOG_AUTHORIZATION_INDETERMINATE'
  | 'CATALOG_INVALID_TRANSITION'
  | 'CATALOG_VERSION_NOT_ELIGIBLE'
  | 'CATALOG_CAPABILITY_NOT_FOUND'
  | 'CATALOG_PERMISSION_REQUIRED'
  | 'CATALOG_IMMUTABLE';

export class AgentCatalogError extends Error {
  constructor(readonly code: AgentCatalogErrorCode) {
    super(code);
    this.name = 'AgentCatalogError';
  }
}

export function assertAgentCatalogVersionTransition(
  from: AgentCatalogVersionState,
  to: AgentCatalogVersionState
): void {
  if (!AGENT_CATALOG_VERSION_STATES.includes(from)
    || !AGENT_CATALOG_VERSION_TRANSITIONS[from].includes(to)) {
    throw new AgentCatalogError('CATALOG_INVALID_TRANSITION');
  }
}
