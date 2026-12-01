import { randomUUID } from 'node:crypto';
import { UniqueConstraintError, type Transaction } from 'sequelize';
import {
  AGENT_PERMISSION_IDENTIFIERS,
  AGENT_CONTRACT_VERSION,
  AgentContractError,
  validateAgentDefinition,
  type AgentCapability,
  type AgentCapabilityId,
  type AgentCategory,
  type AgentDefinition,
  type AgentJsonValue,
  type AgentOperation,
  type AgentPermission
} from './agent.contract.js';
import {
  AgentCatalogError,
  assertAgentCatalogVersionTransition,
  type AgentCatalogAdapterType,
  type AgentCatalogCapabilityMetadata,
  type AgentCatalogCapabilityRecord,
  type AgentCatalogDefinitionRecord,
  type AgentCatalogDefinitionState,
  type AgentCatalogExecutionResolution,
  type AgentCatalogVersionRecord,
  type AgentCatalogVersionState,
  type CreateAgentCatalogDefinitionInput,
  type CreateAgentCatalogVersionInput
} from './agent-catalog.contract.js';
import type { ModelRegistry } from '../../database/models/index.js';
import { AgentCatalogCapabilityModel } from '../../database/models/agent-catalog-capability.model.js';
import { AgentCatalogCapabilityPermissionModel } from '../../database/models/agent-catalog-capability-permission.model.js';
import { AgentCatalogDefinitionModel } from '../../database/models/agent-catalog-definition.model.js';
import { AgentCatalogEventModel } from '../../database/models/agent-catalog-event.model.js';
import { AgentCatalogVersionModel } from '../../database/models/agent-catalog-version.model.js';
import {
  AUTHORIZATION_PERMISSION_DEFINITIONS,
  type AuthorizationDecision
} from '../authorization/authorization.service.js';
import type { TrustedAgentResource } from '../authorization/trusted-authorization.composition.js';
import type { TrustedAuthorizationComposition } from '../authorization/trusted-authorization.composition.js';
import type { AgentEligibilityFilter } from './agent.registry.js';

const CATALOG_IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const METADATA_VERSION = '1.0' as const;
const SUPPORTED_ADAPTERS: readonly AgentCatalogAdapterType[] = ['UNAVAILABLE', 'DETERMINISTIC_TEST'];

export interface AgentCatalogServiceDependencies {
  models: ModelRegistry;
  authorization?: Pick<TrustedAuthorizationComposition,
  'resolveTrustedPrincipal' | 'evaluateAgentActivation'>;
  now?: () => number;
}

export class AgentCatalogService {
  private readonly now: () => number;

  constructor(private readonly dependencies: AgentCatalogServiceDependencies) {
    this.now = dependencies.now ?? Date.now;
  }

  async resolve(agentId: string, transaction?: Transaction): Promise<TrustedAgentResource | null> {
    if (!isCatalogIdentifier(agentId)) return null;
    const definition = await this.dependencies.models.AgentCatalogDefinition.findOne({
      where: { agentId },
      attributes: ['ownerId'],
      transaction
    });
    return definition ? { ownerPrincipalId: definition.ownerId, sensitivity: 'RESTRICTED' } : null;
  }

  async createDefinition(
    value: unknown,
    authenticationContextRef: string
  ): Promise<AgentCatalogDefinitionRecord> {
    const input = parseDefinitionInput(value);
    const principalId = await this.requirePrincipal(authenticationContextRef);
    assertUserOwnedScope(input.owner, principalId);
    const authorization = this.requireAuthorization();
    const now = new Date(this.now());

    let result: AgentCatalogDefinitionRecord | null;
    try {
      result = await this.dependencies.models.sequelize.transaction(async (transaction) => {
        const user = await this.dependencies.models.User.findOne({
          where: { id: principalId, status: 'active' },
          attributes: ['id'],
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (!user) throw new AgentCatalogError('CATALOG_AUTHORIZATION_INDETERMINATE');

        const existing = await this.dependencies.models.AgentCatalogDefinition.findOne({
          where: { agentId: input.agentId },
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (existing) throw new AgentCatalogError('CATALOG_DUPLICATE');

        const definition = await this.dependencies.models.AgentCatalogDefinition.create({
          catalogAgentId: randomUUID(),
          agentId: input.agentId,
          stableKey: input.stableKey,
          ownerScope: 'USER',
          ownerId: principalId,
          status: 'DRAFT',
          provisioningSource: 'TRUSTED_INTERNAL_SERVICE',
          createdByPrincipalId: principalId,
          metadataVersion: METADATA_VERSION,
          createdAt: now,
          updatedAt: now
        }, { transaction });
        const decision = await authorization.evaluateAgentActivation(
          input.agentId,
          authenticationContextRef,
          catalogCorrelationRef(input.agentId),
          transaction
        );
        if (!decision.allowed) {
          await definition.destroy({ transaction });
          await this.createEvent(transaction, {
            catalogAgentId: null,
            agentVersionId: null,
            agentId: input.agentId,
            version: null,
            actorPrincipalId: principalId,
            eventType: 'MUTATION_DENIED',
            previousState: null,
            nextState: null,
            reasonCode: authorizationReason(decision)
          });
          return null;
        }
        await this.createEvent(transaction, {
          catalogAgentId: definition.catalogAgentId,
          agentVersionId: null,
          agentId: definition.agentId,
          version: null,
          actorPrincipalId: principalId,
          eventType: 'DEFINITION_CREATED',
          previousState: null,
          nextState: 'DRAFT',
          reasonCode: 'PROVISIONED'
        });
        return toDefinitionRecord(definition);
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) throw new AgentCatalogError('CATALOG_DUPLICATE');
      throw error;
    }
    if (!result) throw new AgentCatalogError('CATALOG_AUTHORIZATION_DENIED');
    return result;
  }

  async createVersion(
    value: unknown,
    authenticationContextRef: string
  ): Promise<AgentCatalogVersionRecord> {
    const input = parseVersionInput(value);
    const definition = validateDefinition(input.definition);
    if (definition.status !== 'DRAFT') throw new AgentCatalogError('CATALOG_DEFINITION_INVALID');
    const principalId = await this.requirePrincipal(authenticationContextRef);
    const authorization = this.requireAuthorization();
    const now = new Date(this.now());

    let result: AgentCatalogVersionRecord | null;
    try {
      result = await this.dependencies.models.sequelize.transaction(async (transaction) => {
        const catalogDefinition = await this.findDefinitionForOwner(
          definition.agentId,
          principalId,
          transaction,
          true
        );
        if (catalogDefinition.status === 'ARCHIVED') {
          throw new AgentCatalogError('CATALOG_VERSION_NOT_ELIGIBLE');
        }
        const duplicate = await this.dependencies.models.AgentCatalogVersion.findOne({
          where: { catalogAgentId: catalogDefinition.catalogAgentId, version: definition.version },
          transaction
        });
        if (duplicate) throw new AgentCatalogError('CATALOG_DUPLICATE');
        const decision = await authorization.evaluateAgentActivation(
          definition.agentId,
          authenticationContextRef,
          catalogCorrelationRef(definition.agentId),
          transaction
        );
        if (!decision.allowed) {
          await this.createEvent(transaction, {
            catalogAgentId: catalogDefinition.catalogAgentId,
            agentVersionId: null,
            agentId: definition.agentId,
            version: definition.version,
            actorPrincipalId: principalId,
            eventType: 'MUTATION_DENIED',
            previousState: null,
            nextState: null,
            reasonCode: authorizationReason(decision)
          });
          return null;
        }

        const validated = validateVersionDefinition(definition, catalogDefinition.ownerId, input.capabilities);
        const version = await this.dependencies.models.AgentCatalogVersion.create({
          agentVersionId: randomUUID(),
          catalogAgentId: catalogDefinition.catalogAgentId,
          version: validated.version,
          status: 'DRAFT',
          contractSchemaVersion: AGENT_CONTRACT_VERSION,
          name: validated.name,
          description: validated.description,
          category: validated.category,
          metadata: (validated.metadata ?? {}) as AgentJsonValue,
          supportedTaskTypes: [...validated.supportedTaskTypes],
          supportedIntents: [...validated.supportedIntents],
          requestedPermissions: [...validated.requestedPermissions],
          dependencies: [...validated.dependencies],
          modelConfiguration: validated.modelConfiguration
            ? validated.modelConfiguration as unknown as AgentJsonValue
            : null,
          createdByPrincipalId: principalId,
          createdAt: now,
          updatedAt: now
        }, { transaction });

        for (const capability of validated.capabilities) {
          const metadata = input.capabilities.find((item) => item.capabilityId === capability.capabilityId);
          if (!metadata) throw new AgentCatalogError('CATALOG_DEFINITION_INVALID');
          const capabilityRow = await this.dependencies.models.AgentCatalogCapability.create({
            agentCapabilityId: randomUUID(),
            agentVersionId: version.agentVersionId,
            capabilityId: capability.capabilityId,
            displayName: metadata.displayName,
            description: metadata.description,
            operation: capability.operation,
            inputSchemaRef: schemaReference(definition.agentId, definition.version, capability.capabilityId, 'input'),
            inputSchema: capability.inputSchema as AgentJsonValue & AgentCapability['inputSchema'],
            outputSchemaRef: schemaReference(definition.agentId, definition.version, capability.capabilityId, 'output'),
            outputSchema: capability.outputSchema as AgentJsonValue & AgentCapability['outputSchema'],
            capabilityVersion: capability.contractVersion,
            contractVersion: capability.contractVersion,
            status: 'DRAFT',
            adapterType: metadata.adapterType,
            maxInputBytes: capability.limits.maxInputBytes,
            maxOutputBytes: capability.limits.maxOutputBytes,
            timeoutMs: capability.limits.timeoutMs,
            createdByPrincipalId: principalId,
            createdAt: now,
            updatedAt: now
          }, { transaction });
          await this.dependencies.models.AgentCatalogCapabilityPermission.bulkCreate(
            capability.requiredPermissions.map((permissionId) => ({
              agentCapabilityId: capabilityRow.agentCapabilityId,
              permissionId
            })),
            { transaction }
          );
        }
        await this.createEvent(transaction, {
          catalogAgentId: catalogDefinition.catalogAgentId,
          agentVersionId: version.agentVersionId,
          agentId: definition.agentId,
          version: definition.version,
          actorPrincipalId: principalId,
          eventType: 'VERSION_CREATED',
          previousState: null,
          nextState: 'DRAFT',
          reasonCode: 'VERSION_PROVISIONED'
        });
        return this.loadVersionRecord(definition.agentId, definition.version, transaction);
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) throw new AgentCatalogError('CATALOG_DUPLICATE');
      throw error;
    }
    if (!result) throw new AgentCatalogError('CATALOG_AUTHORIZATION_DENIED');
    return result;
  }

  async validateVersion(
    agentId: string,
    versionName: string,
    authenticationContextRef: string
  ): Promise<AgentCatalogVersionRecord> {
    const principalId = await this.requirePrincipal(authenticationContextRef);
    const authorization = this.requireAuthorization();
    const result = await this.dependencies.models.sequelize.transaction(async (transaction) => {
      const { definition, version } = await this.findVersionForOwner(
        agentId,
        versionName,
        principalId,
        transaction,
        true
      );
      assertAgentCatalogVersionTransition(version.status, 'VALIDATING');
      const record = await this.loadVersionRecord(agentId, versionName, transaction);
      validateVersionDefinition(
        { ...record.definition, status: 'DRAFT' },
        definition.ownerId,
        record.capabilities.map((item) => ({
          capabilityId: item.capability.capabilityId,
          displayName: item.displayName,
          description: item.description,
          adapterType: item.adapterType
        }))
      );
      const decision = await authorization.evaluateAgentActivation(
        agentId,
        authenticationContextRef,
        catalogCorrelationRef(agentId),
        transaction
      );
      if (!decision.allowed) {
        await this.createMutationDeniedEvent(definition, version, principalId, decision, transaction);
        return null;
      }

      const now = new Date(this.now());
      await version.update({ status: 'VALIDATING', updatedAt: now }, { transaction });
      await this.createLifecycleEvent(definition, version, principalId, 'VERSION_VALIDATING', 'DRAFT', 'VALIDATING', transaction);
      assertAgentCatalogVersionTransition('VALIDATING', 'VALIDATED');
      await version.update({ status: 'VALIDATED', updatedAt: now }, { transaction });
      await this.createLifecycleEvent(definition, version, principalId, 'VERSION_VALIDATED', 'VALIDATING', 'VALIDATED', transaction);
      await this.setCapabilityStates(version.agentVersionId, 'VALIDATED', now, transaction);
      return this.loadVersionRecord(agentId, versionName, transaction);
    });
    if (!result) throw new AgentCatalogError('CATALOG_AUTHORIZATION_DENIED');
    return result;
  }

  async publishVersion(
    agentId: string,
    versionName: string,
    authenticationContextRef: string
  ): Promise<AgentCatalogVersionRecord> {
    return this.transitionVersion(agentId, versionName, authenticationContextRef, 'PUBLISHED');
  }

  async activateVersion(
    agentId: string,
    versionName: string,
    authenticationContextRef: string
  ): Promise<AgentCatalogVersionRecord> {
    return this.transitionVersion(agentId, versionName, authenticationContextRef, 'ACTIVE');
  }

  async disableVersion(
    agentId: string,
    versionName: string,
    authenticationContextRef: string
  ): Promise<AgentCatalogVersionRecord> {
    return this.transitionVersion(agentId, versionName, authenticationContextRef, 'DISABLED');
  }

  async deprecateVersion(
    agentId: string,
    versionName: string,
    authenticationContextRef: string
  ): Promise<AgentCatalogVersionRecord> {
    return this.transitionVersion(agentId, versionName, authenticationContextRef, 'DEPRECATED');
  }

  async archiveVersion(
    agentId: string,
    versionName: string,
    authenticationContextRef: string
  ): Promise<AgentCatalogVersionRecord> {
    return this.transitionVersion(agentId, versionName, authenticationContextRef, 'ARCHIVED');
  }

  async getDefinition(
    agentId: string,
    authenticationContextRef: string
  ): Promise<AgentCatalogDefinitionRecord> {
    const principalId = await this.requirePrincipal(authenticationContextRef);
    const definition = await this.findDefinitionForOwner(agentId, principalId);
    return toDefinitionRecord(definition);
  }

  async getVersion(
    agentId: string,
    versionName: string,
    authenticationContextRef: string
  ): Promise<AgentCatalogVersionRecord> {
    const principalId = await this.requirePrincipal(authenticationContextRef);
    await this.findDefinitionForOwner(agentId, principalId);
    return this.dependencies.models.sequelize.transaction((transaction) =>
      this.loadVersionRecord(agentId, versionName, transaction));
  }

  async listEligible(
    filter: AgentEligibilityFilter,
    authenticationContextRef: string
  ): Promise<AgentCatalogVersionRecord[]> {
    const principalId = await this.requirePrincipal(authenticationContextRef);
    const definitions = await this.dependencies.models.AgentCatalogDefinition.findAll({
      where: { ownerId: principalId, status: 'ACTIVE' },
      order: [['agentId', 'ASC']],
      limit: 100
    });
    const eligible: AgentCatalogVersionRecord[] = [];
    for (const definition of definitions) {
      const activeVersion = await this.dependencies.models.AgentCatalogVersion.findOne({
        where: { catalogAgentId: definition.catalogAgentId, status: 'ACTIVE' },
        order: [['version', 'ASC']]
      });
      if (!activeVersion) continue;
      const record = await this.dependencies.models.sequelize.transaction((transaction) =>
        this.loadVersionRecord(definition.agentId, activeVersion.version, transaction));
      if (matchesFilter(record, filter)) eligible.push(record);
    }
    return eligible;
  }

  async resolveForExecution(
    agentId: string,
    versionName: string,
    capabilityId: string,
    authenticationContextRef: string
  ): Promise<AgentCatalogExecutionResolution> {
    const record = await this.getVersion(agentId, versionName, authenticationContextRef);
    if (record.status !== 'ACTIVE' || record.definition.status !== 'ACTIVE') {
      throw new AgentCatalogError('CATALOG_VERSION_NOT_ELIGIBLE');
    }
    const capabilityRecord = record.capabilities.find((item) => item.capability.capabilityId === capabilityId);
    if (!capabilityRecord) throw new AgentCatalogError('CATALOG_CAPABILITY_NOT_FOUND');
    if (capabilityRecord.status !== 'ACTIVE'
      || capabilityRecord.adapterType !== 'DETERMINISTIC_TEST'
      || capabilityRecord.capability.requiredPermissions.length === 0) {
      throw new AgentCatalogError('CATALOG_VERSION_NOT_ELIGIBLE');
    }
    return {
      agentId,
      version: versionName,
      capabilityId: capabilityRecord.capability.capabilityId,
      definition: record.definition,
      capability: capabilityRecord.capability,
      declaredPermissions: [...capabilityRecord.capability.requiredPermissions],
      adapterType: 'DETERMINISTIC_TEST'
    };
  }

  async assertInvocationResolutionCurrent(
    resolution: AgentCatalogExecutionResolution,
    transaction: Transaction
  ): Promise<boolean> {
    const definition = await this.dependencies.models.AgentCatalogDefinition.findOne({
      where: { agentId: resolution.agentId },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!definition || definition.ownerScope !== 'USER'
      || definition.status !== 'ACTIVE'
      || definition.ownerId !== resolution.definition.owner.ownerId) return false;

    const version = await this.dependencies.models.AgentCatalogVersion.findOne({
      where: {
        catalogAgentId: definition.catalogAgentId,
        version: resolution.version
      },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!version || version.status !== 'ACTIVE') return false;

    const capability = await this.dependencies.models.AgentCatalogCapability.findOne({
      where: {
        agentVersionId: version.agentVersionId,
        capabilityId: resolution.capabilityId
      },
      transaction,
      lock: transaction.LOCK.SHARE
    });
    if (!capability || capability.status !== 'ACTIVE'
      || capability.adapterType !== resolution.adapterType
      || resolution.adapterType !== 'DETERMINISTIC_TEST') return false;

    const permissions = await this.dependencies.models.AgentCatalogCapabilityPermission.findAll({
      where: { agentCapabilityId: capability.agentCapabilityId },
      order: [['permissionId', 'ASC']],
      transaction,
      lock: transaction.LOCK.SHARE
    });
    const declaredPermissions = [...permissions.map((row) => row.permissionId)].sort();
    const record = await this.loadVersionRecord(resolution.agentId, resolution.version, transaction);
    const resolvedCapability = record.capabilities.find((item) =>
      item.capability.capabilityId === resolution.capabilityId);
    return record.status === 'ACTIVE'
      && record.definition.status === 'ACTIVE'
      && JSON.stringify(record.definition) === JSON.stringify(resolution.definition)
      && JSON.stringify(resolvedCapability?.capability) === JSON.stringify(resolution.capability)
      && sameStrings(declaredPermissions, [...resolution.declaredPermissions].sort())
      && sameStrings(declaredPermissions, [...resolution.capability.requiredPermissions].sort());
  }

  async assertPlanningResolutionsCurrent(
    resolutions: readonly AgentCatalogExecutionResolution[],
    authenticationContextRef: string
  ): Promise<boolean> {
    if (!Array.isArray(resolutions) || resolutions.length === 0 || resolutions.length > 8) return false;
    const principalId = await this.requirePrincipal(authenticationContextRef);
    const uniqueResolutions = new Map<string, AgentCatalogExecutionResolution>();
    for (const resolution of resolutions) {
      if (resolution.definition.owner.scope !== 'USER'
        || resolution.definition.owner.ownerId !== principalId) return false;
      uniqueResolutions.set(
        `${resolution.agentId}\u0000${resolution.version}`,
        resolution
      );
    }
    const orderedResolutions = [...uniqueResolutions.values()]
      .sort((left, right) => left.agentId.localeCompare(right.agentId)
        || left.version.localeCompare(right.version));
    return this.dependencies.models.sequelize.transaction(async (transaction) => {
      for (const resolution of orderedResolutions) {
        if (!await this.assertInvocationResolutionCurrent(resolution, transaction)) return false;
      }
      return true;
    });
  }

  async resolveCapabilities(
    agentId: string,
    versionName: string,
    authenticationContextRef: string
  ): Promise<readonly AgentCatalogCapabilityRecord[]> {
    return (await this.getVersion(agentId, versionName, authenticationContextRef)).capabilities;
  }

  private async transitionVersion(
    agentId: string,
    versionName: string,
    authenticationContextRef: string,
    nextState: AgentCatalogVersionState
  ): Promise<AgentCatalogVersionRecord> {
    const principalId = await this.requirePrincipal(authenticationContextRef);
    const authorization = this.requireAuthorization();
    const result = await this.dependencies.models.sequelize.transaction(async (transaction) => {
      const { definition, version } = await this.findVersionForOwner(
        agentId,
        versionName,
        principalId,
        transaction,
        true
      );
      assertAgentCatalogVersionTransition(version.status, nextState);
      if (nextState === 'ACTIVE') {
        const activeVersion = await this.dependencies.models.AgentCatalogVersion.findOne({
          where: { catalogAgentId: definition.catalogAgentId, status: 'ACTIVE' },
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (activeVersion && activeVersion.agentVersionId !== version.agentVersionId) {
          throw new AgentCatalogError('CATALOG_VERSION_NOT_ELIGIBLE');
        }
      }
      const decision = await authorization.evaluateAgentActivation(
        agentId,
        authenticationContextRef,
        catalogCorrelationRef(agentId),
        transaction
      );
      if (!decision.allowed) {
        await this.createMutationDeniedEvent(definition, version, principalId, decision, transaction);
        return null;
      }

      const previousState = version.status;
      const now = new Date(this.now());
      await version.update({ status: nextState, updatedAt: now }, { transaction });
      await this.setCapabilityStates(version.agentVersionId, nextState, now, transaction);
      await this.reconcileDefinitionState(definition, nextState, now, transaction);
      await this.createLifecycleEvent(
        definition,
        version,
        principalId,
        eventForState(nextState),
        previousState,
        nextState,
        transaction
      );
      return this.loadVersionRecord(agentId, versionName, transaction);
    });
    if (!result) throw new AgentCatalogError('CATALOG_AUTHORIZATION_DENIED');
    return result;
  }

  private async requirePrincipal(authenticationContextRef: string): Promise<string> {
    if (typeof authenticationContextRef !== 'string' || authenticationContextRef.length < 1
      || !this.dependencies.authorization) {
      throw new AgentCatalogError('CATALOG_AUTHORIZATION_INDETERMINATE');
    }
    const principalId = await this.dependencies.authorization.resolveTrustedPrincipal(authenticationContextRef);
    if (!principalId) throw new AgentCatalogError('CATALOG_AUTHORIZATION_INDETERMINATE');
    const user = await this.dependencies.models.User.findOne({
      where: { id: principalId, status: 'active' },
      attributes: ['id']
    });
    if (!user) throw new AgentCatalogError('CATALOG_AUTHORIZATION_INDETERMINATE');
    return principalId;
  }

  private requireAuthorization(): NonNullable<AgentCatalogServiceDependencies['authorization']> {
    if (!this.dependencies.authorization) throw new AgentCatalogError('CATALOG_AUTHORIZATION_INDETERMINATE');
    return this.dependencies.authorization;
  }

  private async findDefinitionForOwner(
    agentId: string,
    principalId: string,
    transaction?: Transaction,
    lock = false
  ): Promise<AgentCatalogDefinitionModel> {
    if (!isCatalogIdentifier(agentId)) throw new AgentCatalogError('CATALOG_REQUEST_INVALID');
    const definition = await this.dependencies.models.AgentCatalogDefinition.findOne({
      where: { agentId },
      transaction,
      ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {})
    });
    if (!definition) throw new AgentCatalogError('CATALOG_NOT_FOUND');
    if (definition.ownerScope !== 'USER' || definition.ownerId !== principalId) {
      throw new AgentCatalogError('CATALOG_OWNERSHIP_DENIED');
    }
    return definition;
  }

  private async findVersionForOwner(
    agentId: string,
    versionName: string,
    principalId: string,
    transaction: Transaction,
    lock = false
  ): Promise<{ definition: AgentCatalogDefinitionModel; version: AgentCatalogVersionModel }> {
    const definition = await this.findDefinitionForOwner(agentId, principalId, transaction, lock);
    const version = await this.dependencies.models.AgentCatalogVersion.findOne({
      where: { catalogAgentId: definition.catalogAgentId, version: versionName },
      transaction,
      ...(lock ? { lock: transaction.LOCK.UPDATE } : {})
    });
    if (!version) throw new AgentCatalogError('CATALOG_NOT_FOUND');
    return { definition, version };
  }

  private async loadVersionRecord(
    agentId: string,
    versionName: string,
    transaction: Transaction
  ): Promise<AgentCatalogVersionRecord> {
    if (!isCatalogIdentifier(agentId) || typeof versionName !== 'string') {
      throw new AgentCatalogError('CATALOG_REQUEST_INVALID');
    }
    const definition = await this.dependencies.models.AgentCatalogDefinition.findOne({
      where: { agentId },
      transaction
    });
    if (!definition) throw new AgentCatalogError('CATALOG_NOT_FOUND');
    const version = await this.dependencies.models.AgentCatalogVersion.findOne({
      where: { catalogAgentId: definition.catalogAgentId, version: versionName },
      transaction
    });
    if (!version) throw new AgentCatalogError('CATALOG_NOT_FOUND');
    const capabilityRows = await this.dependencies.models.AgentCatalogCapability.findAll({
      where: { agentVersionId: version.agentVersionId },
      order: [['capabilityId', 'ASC']],
      transaction
    });
    const permissionRows = capabilityRows.length
      ? await this.dependencies.models.AgentCatalogCapabilityPermission.findAll({
        where: { agentCapabilityId: capabilityRows.map((capability) => capability.agentCapabilityId) },
        order: [['permissionId', 'ASC']],
        transaction
      })
      : [];
    const permissionsByCapability = new Map<string, AgentPermission[]>();
    for (const row of permissionRows) {
      const permissionList = permissionsByCapability.get(row.agentCapabilityId) ?? [];
      permissionList.push(row.permissionId);
      permissionsByCapability.set(row.agentCapabilityId, permissionList);
    }
    const capabilities = capabilityRows.map((row) => {
      const capability: AgentCapability = {
        capabilityId: row.capabilityId as AgentCapabilityId,
        operation: row.operation as AgentOperation,
        inputSchema: row.inputSchema,
        outputSchema: row.outputSchema,
        requiredPermissions: permissionsByCapability.get(row.agentCapabilityId) ?? [],
        limits: {
          maxInputBytes: row.maxInputBytes,
          maxOutputBytes: row.maxOutputBytes,
          timeoutMs: row.timeoutMs
        },
        contractVersion: row.contractVersion as typeof AGENT_CONTRACT_VERSION
      };
      return {
        capability,
        capabilityKey: row.capabilityId,
        displayName: row.displayName,
        description: row.description,
        inputSchemaRef: row.inputSchemaRef,
        outputSchemaRef: row.outputSchemaRef,
        status: row.status,
        adapterType: row.adapterType,
        createdByPrincipalId: row.createdByPrincipalId
      } satisfies AgentCatalogCapabilityRecord;
    });
    const agentDefinition = toAgentDefinition(definition, version, capabilities);
    return {
      agentId,
      version: version.version,
      status: version.status,
      contractSchemaVersion: version.contractSchemaVersion,
      definition: agentDefinition,
      capabilities,
      createdByPrincipalId: version.createdByPrincipalId,
      createdAt: version.createdAt.toISOString(),
      updatedAt: version.updatedAt.toISOString()
    };
  }

  private async setCapabilityStates(
    agentVersionId: string,
    status: AgentCatalogVersionState,
    now: Date,
    transaction: Transaction
  ): Promise<void> {
    await this.dependencies.models.AgentCatalogCapability.update(
      { status, updatedAt: now },
      { where: { agentVersionId }, transaction }
    );
  }

  private async reconcileDefinitionState(
    definition: AgentCatalogDefinitionModel,
    transitionedTo: AgentCatalogVersionState,
    now: Date,
    transaction: Transaction
  ): Promise<void> {
    const states = await this.dependencies.models.AgentCatalogVersion.findAll({
      where: { catalogAgentId: definition.catalogAgentId },
      attributes: ['status'],
      transaction
    });
    let status: AgentCatalogDefinitionState;
    if (states.some((version) => version.status === 'ACTIVE')) status = 'ACTIVE';
    else if (states.some((version) => ['PUBLISHED', 'DISABLED'].includes(version.status))) status = 'DISABLED';
    else if (states.some((version) => ['DRAFT', 'VALIDATING', 'VALIDATED'].includes(version.status))) status = 'DRAFT';
    else if (states.some((version) => version.status === 'DEPRECATED')) status = 'DEPRECATED';
    else if (transitionedTo === 'ARCHIVED' || states.every((version) => version.status === 'ARCHIVED')) status = 'ARCHIVED';
    else status = 'DRAFT';
    await definition.update({ status, updatedAt: now }, { transaction });
  }

  private async createMutationDeniedEvent(
    definition: AgentCatalogDefinitionModel,
    version: AgentCatalogVersionModel,
    principalId: string,
    decision: AuthorizationDecision,
    transaction: Transaction
  ): Promise<void> {
    await this.createEvent(transaction, {
      catalogAgentId: definition.catalogAgentId,
      agentVersionId: version.agentVersionId,
      agentId: definition.agentId,
      version: version.version,
      actorPrincipalId: principalId,
      eventType: 'MUTATION_DENIED',
      previousState: version.status,
      nextState: version.status,
      reasonCode: authorizationReason(decision)
    });
  }

  private async createLifecycleEvent(
    definition: AgentCatalogDefinitionModel,
    version: AgentCatalogVersionModel,
    principalId: string,
    eventType: AgentCatalogEventModel['eventType'],
    previousState: string,
    nextState: string,
    transaction: Transaction
  ): Promise<void> {
    await this.createEvent(transaction, {
      catalogAgentId: definition.catalogAgentId,
      agentVersionId: version.agentVersionId,
      agentId: definition.agentId,
      version: version.version,
      actorPrincipalId: principalId,
      eventType,
      previousState,
      nextState,
      reasonCode: reasonForEvent(eventType)
    });
  }

  private async createEvent(
    transaction: Transaction,
    event: {
      catalogAgentId: string | null;
      agentVersionId: string | null;
      agentId: string;
      version: string | null;
      actorPrincipalId: string | null;
      eventType: AgentCatalogEventModel['eventType'];
      previousState: string | null;
      nextState: string | null;
      reasonCode: string;
    }
  ): Promise<void> {
    await this.dependencies.models.AgentCatalogEvent.create({
      catalogEventId: randomUUID(),
      ...event,
      reasonCode: event.reasonCode.slice(0, 64),
      correlationRef: catalogCorrelationRef(event.agentId),
      occurredAt: new Date(this.now())
    }, { transaction });
  }
}

function parseDefinitionInput(value: unknown): CreateAgentCatalogDefinitionInput {
  if (!isRecord(value) || !hasOnlyKeys(value, ['agentId', 'stableKey', 'owner'])
    || !isCatalogIdentifier(value.agentId) || !isCatalogIdentifier(value.stableKey) || !isRecord(value.owner)
    || !hasOnlyKeys(value.owner, ['scope', 'ownerId'])) {
    throw new AgentCatalogError('CATALOG_REQUEST_INVALID');
  }
  if (value.owner.scope !== 'USER') throw new AgentCatalogError('CATALOG_SCOPE_UNSUPPORTED');
  if (!isCatalogIdentifier(value.owner.ownerId)) throw new AgentCatalogError('CATALOG_REQUEST_INVALID');
  return value as unknown as CreateAgentCatalogDefinitionInput;
}

function parseVersionInput(value: unknown): CreateAgentCatalogVersionInput {
  if (!isRecord(value) || !hasOnlyKeys(value, ['definition', 'capabilities'])
    || !Array.isArray(value.capabilities) || value.capabilities.length === 0
    || value.capabilities.length > 32) {
    throw new AgentCatalogError('CATALOG_REQUEST_INVALID');
  }
  const capabilities = value.capabilities.map((item) => {
    if (!isRecord(item) || !hasOnlyKeys(item, ['capabilityId', 'displayName', 'description', 'adapterType'])
      || typeof item.capabilityId !== 'string'
      || typeof item.displayName !== 'string' || item.displayName.trim().length < 1 || item.displayName.length > 120
      || typeof item.description !== 'string' || item.description.trim().length < 1 || item.description.length > 500
      || !SUPPORTED_ADAPTERS.includes(item.adapterType as AgentCatalogAdapterType)) {
      throw new AgentCatalogError('CATALOG_REQUEST_INVALID');
    }
    return {
      capabilityId: item.capabilityId as AgentCapabilityId,
      displayName: item.displayName.trim(),
      description: item.description.trim(),
      adapterType: item.adapterType as AgentCatalogAdapterType
    };
  });
  if (new Set(capabilities.map((item) => item.capabilityId)).size !== capabilities.length) {
    throw new AgentCatalogError('CATALOG_DEFINITION_INVALID');
  }
  return {
    definition: value.definition as AgentDefinition,
    capabilities
  };
}

function validateDefinition(value: unknown): AgentDefinition {
  try {
    return validateAgentDefinition(value);
  } catch (error) {
    if (error instanceof AgentContractError) throw new AgentCatalogError('CATALOG_DEFINITION_INVALID');
    throw error;
  }
}

function validateVersionDefinition(
  definition: AgentDefinition,
  ownerId: string,
  metadata: readonly AgentCatalogCapabilityMetadata[]
): AgentDefinition {
  const validated = validateDefinition(definition);
  if (validated.owner.scope !== 'USER' || validated.owner.ownerId !== ownerId) {
    throw new AgentCatalogError('CATALOG_OWNERSHIP_DENIED');
  }
  if (validated.status !== 'DRAFT') throw new AgentCatalogError('CATALOG_DEFINITION_INVALID');
  const permissionIds = new Set(AUTHORIZATION_PERMISSION_DEFINITIONS.map((item) => item.permissionId));
  const contractPermissionIds = new Set<string>(AGENT_PERMISSION_IDENTIFIERS);
  const capabilityIds = new Set(validated.capabilities.map((item) => item.capabilityId));
  if (metadata.length !== capabilityIds.size
    || metadata.some((item) => !capabilityIds.has(item.capabilityId))) {
    throw new AgentCatalogError('CATALOG_DEFINITION_INVALID');
  }
  for (const capability of validated.capabilities) {
    if (capability.requiredPermissions.length === 0) {
      throw new AgentCatalogError('CATALOG_PERMISSION_REQUIRED');
    }
    if (capability.requiredPermissions.some((permissionId) =>
      !permissionIds.has(permissionId) || !contractPermissionIds.has(permissionId))) {
      throw new AgentCatalogError('CATALOG_DEFINITION_INVALID');
    }
  }
  if (validated.requestedPermissions.some((permissionId) =>
    !permissionIds.has(permissionId) || !contractPermissionIds.has(permissionId))) {
    throw new AgentCatalogError('CATALOG_DEFINITION_INVALID');
  }
  return validated;
}

function assertUserOwnedScope(owner: AgentDefinition['owner'], principalId: string): void {
  if (owner.scope !== 'USER') throw new AgentCatalogError('CATALOG_SCOPE_UNSUPPORTED');
  if (owner.ownerId !== principalId) throw new AgentCatalogError('CATALOG_OWNERSHIP_DENIED');
}

function toDefinitionRecord(model: AgentCatalogDefinitionModel): AgentCatalogDefinitionRecord {
  return {
    agentId: model.agentId,
    stableKey: model.stableKey,
    owner: { scope: 'USER', ownerId: model.ownerId },
    status: model.status,
    provisioningSource: model.provisioningSource,
    createdByPrincipalId: model.createdByPrincipalId,
    metadataVersion: '1.0',
    createdAt: model.createdAt.toISOString(),
    updatedAt: model.updatedAt.toISOString()
  };
}

function toAgentDefinition(
  catalogDefinition: AgentCatalogDefinitionModel,
  version: AgentCatalogVersionModel,
  capabilities: readonly AgentCatalogCapabilityRecord[]
): AgentDefinition {
  const projectedStatus = catalogDefinition.status === 'ACTIVE'
    ? 'ACTIVE'
    : catalogDefinition.status === 'DISABLED'
      ? 'DISABLED'
      : catalogDefinition.status === 'DEPRECATED'
        ? 'DEPRECATED'
        : 'DRAFT';
  return validateDefinition({
    agentId: catalogDefinition.agentId,
    name: version.name,
    description: version.description,
    version: version.version,
    category: version.category,
    status: projectedStatus,
    owner: { scope: 'USER', ownerId: catalogDefinition.ownerId },
    metadata: version.metadata,
    supportedTaskTypes: version.supportedTaskTypes,
    supportedIntents: version.supportedIntents,
    capabilities: capabilities.map((item) => item.capability),
    requestedPermissions: version.requestedPermissions,
    dependencies: version.dependencies,
    ...(version.modelConfiguration === null ? {} : { modelConfiguration: version.modelConfiguration }),
    createdAt: version.createdAt.toISOString(),
    updatedAt: version.updatedAt.toISOString()
  });
}

function matchesFilter(record: AgentCatalogVersionRecord, filter: AgentEligibilityFilter): boolean {
  if (filter.taskType !== undefined && !record.definition.supportedTaskTypes.includes(filter.taskType)) return false;
  if (filter.intent !== undefined && !record.definition.supportedIntents.includes(filter.intent)) return false;
  if (filter.capabilityId !== undefined
    && !record.capabilities.some((item) => item.capability.capabilityId === filter.capabilityId)) return false;
  if (filter.requiredPermissions !== undefined
    && !filter.requiredPermissions.every((permission) => record.definition.requestedPermissions.includes(permission))) {
    return false;
  }
  return true;
}

function eventForState(state: AgentCatalogVersionState): AgentCatalogEventModel['eventType'] {
  const eventTypes: Partial<Record<AgentCatalogVersionState, AgentCatalogEventModel['eventType']>> = {
    PUBLISHED: 'VERSION_PUBLISHED',
    ACTIVE: 'VERSION_ACTIVATED',
    DISABLED: 'VERSION_DISABLED',
    DEPRECATED: 'VERSION_DEPRECATED',
    ARCHIVED: 'VERSION_ARCHIVED'
  };
  const eventType = eventTypes[state];
  if (!eventType) throw new AgentCatalogError('CATALOG_INVALID_TRANSITION');
  return eventType;
}

function reasonForEvent(eventType: AgentCatalogEventModel['eventType']): string {
  const reasons: Record<AgentCatalogEventModel['eventType'], string> = {
    DEFINITION_CREATED: 'PROVISIONED',
    VERSION_CREATED: 'VERSION_PROVISIONED',
    VERSION_VALIDATING: 'VALIDATING',
    VERSION_VALIDATED: 'VALIDATED',
    VERSION_PUBLISHED: 'PUBLISHED',
    VERSION_ACTIVATED: 'ACTIVATED',
    VERSION_DISABLED: 'DISABLED',
    VERSION_DEPRECATED: 'DEPRECATED',
    VERSION_ARCHIVED: 'ARCHIVED',
    MUTATION_DENIED: 'AUTHORIZATION_DENIED'
  };
  return reasons[eventType];
}

function authorizationReason(decision: AuthorizationDecision): string {
  return decision.outcome === 'INDETERMINATE' ? 'AUTHORIZATION_INDETERMINATE' : 'AUTHORIZATION_DENIED';
}

function catalogCorrelationRef(agentId: string): string {
  return `catalog:${agentId}:${randomUUID()}`.slice(0, 128);
}

function schemaReference(
  agentId: string,
  version: string,
  capabilityId: string,
  direction: 'input' | 'output'
): string {
  return `schema:${agentId}:${version}:${capabilityId}:${direction}`;
}

function isCatalogIdentifier(value: unknown): value is string {
  return typeof value === 'string' && CATALOG_IDENTIFIER.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
