import { createHash, randomUUID } from 'node:crypto';
import { Op, QueryTypes, type Transaction } from 'sequelize';
import type { Logger } from '../../logging/logger.js';
import type { ModelRegistry } from '../../database/models/index.js';
import type { TrustedAuthenticationContextRegistry } from './authentication-context.registry.js';
import {
  AUTHORIZATION_CONTRACT_VERSION,
  AUTHORIZATION_RESOURCE_TYPES,
  AUTHORIZATION_PERMISSION_DEFINITIONS,
  AuthorizationService,
  parseAuthorizationGrant,
  parseAuthorizationPolicy,
  type AgentAuthorizationEvaluationRequest,
  type AgentPlanAuthorizationEvaluationRequest,
  type AuthorizationAuditRecord,
  type AuthorizationAction,
  type AuthorizationDecision,
  type AuthorizationDecisionRequest,
  type AuthorizationGrant,
  type AuthorizationPolicy,
  type AuthorizationPrincipal,
  type AuthorizationApproval,
  type ApprovalValidationResult,
  type AuthorizationApprovalUseRequest,
  type AuthorizationReasonCode,
  type AuthorizationResource,
  type AuthorizationResourceReference,
  type AuthorizationResourceType,
  type AuthorizationServiceDependencies,
  type AuthorizationAgentResourceReference
} from './authorization.service.js';
import type { AuthorizationPolicyModel } from '../../database/models/authorization-policy.model.js';
import type { AuthorizationGrantModel } from '../../database/models/authorization-grant.model.js';
import type { AuthorizationApprovalModel } from '../../database/models/authorization-approval.model.js';

const APPLICATION_SCOPE = 'aios-personal';
const MAX_POLICIES = 500;
const MAX_GRANTS = 1_000;
const MAX_RESOLVED_RESOURCES = 100;

export interface TrustedAgentResource {
  ownerPrincipalId: string | null;
  sensitivity?: AuthorizationResource['sensitivity'];
}

export interface TrustedAgentResourceCatalog {
  resolve(agentId: string, transaction?: Transaction): TrustedAgentResource | null | Promise<TrustedAgentResource | null>;
}

interface EvaluationSnapshot {
  principals: Map<string, AuthorizationPrincipal>;
  resources: Map<string, AuthorizationResource | null>;
  policies?: readonly AuthorizationPolicy[];
  grants?: readonly AuthorizationGrant[];
  auditRecords: AuthorizationAuditRecord[];
  dependencyFailed: boolean;
}

export class TrustedAuthorizationComposition {
  private activeSnapshot: EvaluationSnapshot | null = null;
  private readonly evaluator: AuthorizationService;

  constructor(
    private readonly models: ModelRegistry,
    private readonly contexts: TrustedAuthenticationContextRegistry,
    private readonly auditRetentionDays: number,
    private readonly logger: Logger,
    private readonly agentCatalog?: TrustedAgentResourceCatalog
  ) {
    if (!Number.isSafeInteger(auditRetentionDays) || auditRetentionDays < 1 || auditRetentionDays > 3650) {
      throw new Error('Authorization audit retention is invalid.');
    }

    const dependencies: AuthorizationServiceDependencies = {
      principals: {
        resolve: (reference) => {
          const snapshot = this.requireSnapshot();
          if (snapshot.dependencyFailed) throw new Error('Trusted principal resolution failed.');
          return snapshot.principals.get(reference) ?? null;
        }
      },
      resources: {
        resolve: (reference) => {
          const snapshot = this.requireSnapshot();
          if (snapshot.dependencyFailed) throw new Error('Trusted resource resolution failed.');
          return snapshot.resources.get(resourceKey(reference)) ?? null;
        }
      },
      policies: {
        getPolicies: () => {
          const snapshot = this.requireSnapshot();
          if (snapshot.dependencyFailed || !snapshot.policies) throw new Error('Policy resolution failed.');
          return snapshot.policies;
        }
      },
      grants: {
        getGrants: () => {
          const snapshot = this.requireSnapshot();
          if (snapshot.dependencyFailed || !snapshot.grants) throw new Error('Grant resolution failed.');
          return snapshot.grants;
        }
      },
      audit: {
        record: (record) => {
          this.requireSnapshot().auditRecords.push(record);
        }
      }
    };
    this.evaluator = new AuthorizationService(dependencies);
  }

  evaluate(request: AuthorizationDecisionRequest): Promise<AuthorizationDecision> {
    return this.runEvaluation(
      request?.authenticationContextRef,
      request?.resource ? [request.resource] : [],
      () => this.evaluator.evaluate(request)
    );
  }

  evaluateAgentActivation(
    agentId: string,
    authenticationContextRef: string,
    correlationRef = agentId,
    transaction?: Transaction
  ): Promise<AuthorizationDecision> {
    const reference: AuthorizationResourceReference = { resourceType: 'AGENT', resourceId: agentId };
    return this.runEvaluation(authenticationContextRef, [reference], () =>
      this.evaluator.evaluateAgentActivation(agentId, authenticationContextRef, correlationRef), transaction);
  }

  evaluateAgentRequest(request: AgentAuthorizationEvaluationRequest): Promise<AuthorizationDecision> {
    const references = agentResourceReferences(request);
    return this.runEvaluation(request?.authenticationContextRef, references, () =>
      this.evaluator.evaluateAgentRequest(request));
  }

  evaluateAgentPlan(request: AgentPlanAuthorizationEvaluationRequest): Promise<AuthorizationDecision> {
    const references = Array.isArray(request?.steps) ? request.steps.flatMap(agentResourceReferences) : [];
    return this.runEvaluation(request?.authenticationContextRef, references, () =>
      this.evaluator.evaluateAgentPlan(request));
  }

  async resolveTrustedPrincipal(authenticationContextRef: string): Promise<string | null> {
    return this.models.sequelize.transaction(async (transaction) => {
      const principal = await this.resolvePrincipal(authenticationContextRef, transaction);
      return principal?.principalId ?? null;
    });
  }

  async resolveTrustedResource(
    authenticationContextRef: string,
    reference: AuthorizationResourceReference
  ): Promise<AuthorizationResource | null> {
    return this.models.sequelize.transaction(async (transaction) => {
      const principal = await this.resolvePrincipal(authenticationContextRef, transaction);
      if (!principal) return null;
      return this.resolveResource(reference, transaction);
    });
  }

  async requestApproval(
    request: AuthorizationDecisionRequest,
    reason: string,
    options: { taskId?: string; ttlMs?: number } = {}
  ): Promise<AuthorizationApproval> {
    if (typeof reason !== 'string' || reason.trim().length < 1 || reason.length > 500
      || (options.taskId !== undefined && !UUID.test(options.taskId))
      || (options.ttlMs !== undefined
        && (!Number.isSafeInteger(options.ttlMs) || options.ttlMs < 60_000 || options.ttlMs > 7 * 24 * 60 * 60 * 1000))) {
      throw new Error('Approval request is invalid.');
    }
    const decision = await this.evaluate(request);
    if (decision.outcome !== 'REQUIRES_APPROVAL' || !decision.principalRef || !decision.resource) {
      throw new Error('Authorization decision does not require an approval.');
    }
    if (decision.action === 'UNKNOWN') throw new Error('Authorization decision action is invalid.');
    const createdAt = new Date();
    const requestedExpiry = createdAt.getTime() + (options.ttlMs ?? 24 * 60 * 60 * 1000);
    const grantExpiry = decision.expiresAt ? Date.parse(decision.expiresAt) : requestedExpiry;
    const expiresAt = new Date(Math.min(requestedExpiry, grantExpiry));
    if (expiresAt.getTime() <= createdAt.getTime()) throw new Error('Approval would already be expired.');
    const approvalId = randomUUID();
    const row = await this.models.AuthorizationApproval.create({
      approvalId,
      requesterPrincipalId: decision.principalRef,
      approverPrincipalId: null,
      taskId: options.taskId ?? null,
      agentId: request.agentId ?? null,
      requestedAction: decision.action,
      resourceType: decision.resource.resourceType,
      resourceId: decision.resource.resourceId,
      requestedScope: 'RESOURCE',
      reason: reason.trim(),
      requestedPermissions: [request.permissionId],
      status: 'PENDING',
      createdAt,
      expiresAt,
      decisionTimestamp: null
    });
    return approvalFromModel(row);
  }

  async transitionApproval(
    approvalId: string,
    transition: 'APPROVED' | 'REJECTED' | 'CANCELLED',
    authenticationContextRef: string
  ): Promise<boolean> {
    if (!UUID.test(approvalId) || !IDENTIFIER.test(authenticationContextRef)
      || !['APPROVED', 'REJECTED', 'CANCELLED'].includes(transition)) {
      throw new Error('Approval transition input is invalid.');
    }
    return this.models.sequelize.transaction(async (transaction) => {
      const row = await this.models.AuthorizationApproval.findByPk(approvalId, {
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!row || row.status !== 'PENDING') return false;
      const now = new Date();
      if (row.expiresAt.getTime() <= now.getTime()) {
        await row.update({ status: 'EXPIRED' }, { transaction });
        await this.persistLifecycleAudit(transaction, row, null, 'APPROVE', 'DENY', 'APPROVAL_EXPIRED');
        return false;
      }

      const actor = await this.resolvePrincipal(authenticationContextRef, transaction);
      if (!actor || (transition === 'CANCELLED'
        ? actor.principalId !== row.requesterPrincipalId
        : actor.principalId === row.requesterPrincipalId || actor.principalType === 'AGENT')) {
        await this.persistLifecycleAudit(
          transaction,
          row,
          actor?.principalId ?? null,
          transition === 'CANCELLED' ? 'UPDATE' : 'APPROVE',
          'DENY',
          actor?.principalId === row.requesterPrincipalId ? 'SELF_APPROVAL_DENIED' : 'APPROVER_NOT_AUTHORIZED'
        );
        return false;
      }

      const action = transition === 'CANCELLED' ? 'UPDATE' : 'APPROVE';
      const permissionId = transition === 'CANCELLED' ? 'approval.cancel' : 'approval.approve';
      const decision = await this.runEvaluation(authenticationContextRef, [
        { resourceType: 'APPROVAL', resourceId: approvalId }
      ], () => this.evaluator.evaluate({
        authenticationContextRef,
        resource: { resourceType: 'APPROVAL', resourceId: approvalId },
        action,
        permissionId,
        correlationRef: `approval:${approvalId}`
      }), transaction);
      if (!decision.allowed || !decision.principalRef) return false;

      const [updated] = await this.models.AuthorizationApproval.update({
        status: transition,
        approverPrincipalId: transition === 'CANCELLED' ? null : decision.principalRef,
        decisionTimestamp: transition === 'CANCELLED' ? null : now
      }, {
        where: { approvalId, status: 'PENDING' },
        transaction
      });
      if (updated !== 1) throw new Error('Approval state changed during its locked transition.');
      return true;
    });
  }

  async validateStoredApproval(
    approvalId: string,
    approverAuthenticationContextRef: string,
    intendedUse?: AuthorizationApprovalUseRequest
  ): Promise<ApprovalValidationResult> {
    if (!UUID.test(approvalId)) return { valid: false, approved: false, reasonCode: 'APPROVAL_INVALID' };
    return this.models.sequelize.transaction(async (transaction) => {
      const row = await this.models.AuthorizationApproval.findByPk(approvalId, {
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!row) return { valid: false, approved: false, reasonCode: 'APPROVAL_INVALID' };
      const approval = approvalFromModel(row);
      let validation: ApprovalValidationResult = { valid: false, approved: false, reasonCode: 'APPROVAL_INVALID' };
      const decision = await this.runEvaluation(approverAuthenticationContextRef, [
        { resourceType: 'APPROVAL', resourceId: approvalId }
      ], () => {
        validation = this.evaluator.validateApproval(
          approval,
          approverAuthenticationContextRef,
          Date.now(),
          intendedUse
        );
        return this.evaluator.evaluate({
          authenticationContextRef: approverAuthenticationContextRef,
          resource: { resourceType: 'APPROVAL', resourceId: approvalId },
          action: 'APPROVE',
          permissionId: 'approval.approve',
          correlationRef: `approval-validation:${approvalId}`
        });
      }, transaction);
      if (validation.approved && !decision.allowed) {
        return {
          valid: false,
          approved: false,
          reasonCode: decision.reasonCodes[0] === 'AUDIT_UNAVAILABLE'
            ? 'AUDIT_UNAVAILABLE'
            : 'APPROVER_NOT_AUTHORIZED'
        };
      }
      return validation;
    });
  }

  async expireDueApprovals(): Promise<number> {
    const now = new Date();
    return this.models.sequelize.transaction(async (transaction) => {
      const expired = await this.models.AuthorizationApproval.findAll({
        where: { status: 'PENDING', expiresAt: { [Op.lte]: now } },
        limit: 500,
        transaction,
        lock: transaction.LOCK.UPDATE,
        skipLocked: true
      });
      for (const row of expired) {
        await row.update({ status: 'EXPIRED' }, { transaction });
        await this.persistLifecycleAudit(transaction, row, null, 'APPROVE', 'DENY', 'APPROVAL_EXPIRED');
      }
      return expired.length;
    });
  }

  async savePolicy(policy: AuthorizationPolicy): Promise<void> {
    const validated = validateAuthorizationPolicy(policy);
    const values = {
      policyId: validated.policyId,
      version: validated.version,
      status: validated.status,
      effect: validated.effect,
      principalTypes: [...validated.principalTypes],
      resourceTypes: [...validated.resourceTypes],
      actions: [...validated.actions],
      permissionIds: [...validated.permissionIds],
      scope: validated.scope,
      resourceId: validated.resourceId ?? null,
      applicationScope: validated.applicationScope ?? null,
      tenantRef: validated.tenantRef ?? null,
      conditions: structuredClone(validated.conditions),
      priority: validated.priority,
      approvalRequired: validated.approvalRequired ?? false
    };
    const existing = await this.models.AuthorizationPolicy.findOne({ where: { policyId: validated.policyId } });
    if (existing) await existing.update(values);
    else await this.models.AuthorizationPolicy.create(values);
  }

  async addGrant(grant: Omit<AuthorizationGrant, 'grantId'>, grantedBy: string): Promise<string> {
    const grantId = randomUUID();
    const validated = validateAuthorizationGrant({ ...grant, grantId });
    if (!IDENTIFIER.test(grantedBy)) throw new Error('Grant actor reference is invalid.');
    await this.models.AuthorizationGrant.create({
      grantId,
      principalId: validated.principalId,
      agentId: validated.agentId ?? null,
      permissionId: validated.permissionId,
      resourceType: validated.resourceType,
      action: validated.action,
      scope: validated.scope,
      resourceId: validated.resourceId ?? null,
      applicationScope: validated.applicationScope ?? null,
      tenantRef: validated.tenantRef ?? null,
      expiresAt: new Date(validated.expiresAt),
      grantedBy,
      revokedAt: null,
      revokedBy: null,
      revocationReason: null
    });
    return grantId;
  }

  async revokeGrant(grantId: string, revokedBy: string, reason: string): Promise<boolean> {
    if (!UUID.test(grantId) || !IDENTIFIER.test(revokedBy)
      || typeof reason !== 'string' || reason.trim().length === 0 || reason.length > 500) {
      throw new Error('Grant revocation input is invalid.');
    }
    const [updated] = await this.models.AuthorizationGrant.update({
      revokedAt: new Date(),
      revokedBy,
      revocationReason: reason.trim()
    }, { where: { grantId, revokedAt: null } });
    return updated === 1;
  }

  async pruneExpiredAuditEvents(): Promise<number> {
    const expired = await this.models.sequelize.query<{ decision_id: string }>(
      'SELECT decision_id FROM authorization_audit_events WHERE retention_expires_at <= now() ORDER BY retention_expires_at ASC LIMIT 1000',
      { type: QueryTypes.SELECT }
    );
    if (!expired.length) return 0;
    return this.models.AuthorizationAudit.destroy({
      where: { decisionId: { [Op.in]: expired.map((event) => event.decision_id) } }
    });
  }

  private async runEvaluation(
    authenticationContextRef: string | undefined,
    references: readonly AuthorizationResourceReference[],
    evaluate: () => AuthorizationDecision,
    transaction?: Transaction
  ): Promise<AuthorizationDecision> {
    if (transaction) {
      return this.evaluateInTransaction(authenticationContextRef, references, evaluate, transaction);
    }
    return this.models.sequelize.transaction((evaluationTransaction) =>
      this.evaluateInTransaction(authenticationContextRef, references, evaluate, evaluationTransaction));
  }

  private async evaluateInTransaction(
    authenticationContextRef: string | undefined,
    references: readonly AuthorizationResourceReference[],
    evaluate: () => AuthorizationDecision,
    transaction: Transaction
  ): Promise<AuthorizationDecision> {
    const snapshot: EvaluationSnapshot = {
      principals: new Map(),
      resources: new Map(),
      auditRecords: [],
      dependencyFailed: false
    };

    try {
      await this.models.sequelize.query('SET LOCAL statement_timeout = 2000', { transaction });
      const principal = await this.resolvePrincipal(authenticationContextRef, transaction);
      if (principal && authenticationContextRef) {
        snapshot.principals.set(authenticationContextRef, principal);
        const uniqueReferenceMap = new Map<string, AuthorizationResourceReference>();
        for (const reference of references) {
          if (!isResourceLookupReference(reference)) continue;
          uniqueReferenceMap.set(resourceKey(reference), reference);
        }
        const uniqueReferences = [...uniqueReferenceMap.values()].slice(0, MAX_RESOLVED_RESOURCES);
        const resources = await Promise.all(uniqueReferences.map((reference) => this.resolveResource(reference, transaction)));
        uniqueReferences.forEach((reference, index) => {
          snapshot.resources.set(resourceKey(reference), resources[index]);
        });
        const [policies, grants] = await Promise.all([
          this.models.AuthorizationPolicy.findAll({
            limit: MAX_POLICIES + 1,
            transaction,
            lock: transaction.LOCK.SHARE
          }),
          this.models.AuthorizationGrant.findAll({
            where: { principalId: principal.principalId, revokedAt: null },
            limit: MAX_GRANTS + 1,
            transaction,
            lock: transaction.LOCK.SHARE
          })
        ]);
        snapshot.policies = policies.map(policyFromModel);
        snapshot.grants = grants.map(grantFromModel);
      } else {
        snapshot.policies = [];
        snapshot.grants = [];
      }
    } catch (error) {
      snapshot.dependencyFailed = true;
      this.logger.error('authorization.trusted_dependency_failed', {
        error: error instanceof Error ? error.name : 'UnknownError'
      });
    }

    // The evaluator runs synchronously, so concurrent requests cannot replace this snapshot mid-decision.
    this.activeSnapshot = snapshot;
    let decision: AuthorizationDecision;
    try {
      decision = evaluate();
    } catch (error) {
      this.logger.error('authorization.evaluation_failed', {
        error: error instanceof Error ? error.name : 'UnknownError'
      });
      decision = {
        contractVersion: AUTHORIZATION_CONTRACT_VERSION,
        decisionId: randomUUID(),
        allowed: false,
        outcome: 'INDETERMINATE',
        principalRef: snapshot.principals.get(authenticationContextRef ?? '')?.principalId ?? null,
        action: 'UNKNOWN',
        resource: null,
        policyReferences: [],
        reasonCodes: ['POLICY_EVALUATION_FAILED'],
        evaluatedAt: new Date().toISOString(),
        approvalRequired: false
      };
      snapshot.auditRecords.push({
        decisionId: decision.decisionId,
        principalRef: decision.principalRef,
        action: decision.action,
        resource: decision.resource,
        policyReferences: decision.policyReferences,
        outcome: decision.outcome,
        reasonCodes: decision.reasonCodes,
        timestamp: decision.evaluatedAt,
        correlationRef: 'authorization-evaluation-failed'
      });
    } finally {
      this.activeSnapshot = null;
    }
    if (!snapshot.auditRecords.length) {
      this.logger.error('authorization.audit_record_missing', { decisionId: decision.decisionId });
      return failClosed(decision, 'AUDIT_UNAVAILABLE');
    }

    try {
      await this.persistAudit(snapshot.auditRecords, transaction);
      return decision;
    } catch (error) {
      this.logger.error('authorization.audit_write_failed', {
        decisionId: decision.decisionId,
        error: error instanceof Error ? error.name : 'UnknownError'
      });
      return failClosed(decision, 'AUDIT_UNAVAILABLE');
    }
  }

  private async resolvePrincipal(
    authenticationContextRef: string | undefined,
    transaction?: Transaction
  ): Promise<AuthorizationPrincipal | null> {
    if (!authenticationContextRef || !IDENTIFIER.test(authenticationContextRef)) return null;
    const identity = this.contexts.resolve(authenticationContextRef);
    if (!identity) return null;
    const user = await this.models.User.findOne({
      where: { id: identity.userId, status: 'active' },
      attributes: ['id'],
      transaction,
      lock: transaction?.LOCK.SHARE
    });
    if (!user) return null;
    const identityDigest = createHash('sha256')
      .update(`${identity.provider}\u0000${identity.subject}`)
      .digest('hex');
    return {
      contractVersion: AUTHORIZATION_CONTRACT_VERSION,
      principalId: user.id,
      principalType: 'USER',
      authenticatedIdentityRef: `identity:${identityDigest}`,
      applicationScope: APPLICATION_SCOPE,
      authenticationContextRef
    };
  }

  private async resolveResource(
    reference: AuthorizationResourceReference,
    transaction?: Transaction
  ): Promise<AuthorizationResource | null> {
    const base = {
      contractVersion: AUTHORIZATION_CONTRACT_VERSION,
      resourceType: reference.resourceType,
      resourceId: reference.resourceId,
      applicationScope: APPLICATION_SCOPE,
      tenantRef: null
    } as const;

    if (reference.resourceType === 'CONVERSATION') {
      const conversation = await this.models.Conversation.findByPk(reference.resourceId, {
        attributes: ['id', 'userId', 'status'],
        transaction,
        lock: transaction?.LOCK.SHARE
      });
      if (!conversation || !['active', 'archived'].includes(conversation.status)) return null;
      return {
        ...base,
        ownerPrincipalId: conversation.userId,
        sensitivity: 'PERSONAL'
      };
    }

    if (reference.resourceType === 'TASK') {
      const task = await this.models.Task.findByPk(reference.resourceId, {
        attributes: ['id', 'userId', 'status'],
        transaction,
        lock: transaction?.LOCK.SHARE
      });
      if (!task || !['pending', 'running', 'completed', 'failed'].includes(task.status)) return null;
      return {
        ...base,
        ownerPrincipalId: task.userId,
        sensitivity: 'PERSONAL'
      };
    }

    if (reference.resourceType === 'KNOWLEDGE_DOCUMENT') {
      const document = await this.models.KnowledgeDocument.findByPk(reference.resourceId, {
        attributes: ['id', 'ownerId', 'status'],
        transaction,
        lock: transaction?.LOCK.SHARE
      });
      if (!document || document.status !== 'READY') return null;
      return {
        ...base,
        ownerPrincipalId: document.ownerId,
        sensitivity: 'PERSONAL'
      };
    }

    if (reference.resourceType === 'AGENT' && this.agentCatalog) {
      const agent = await this.agentCatalog.resolve(reference.resourceId, transaction);
      if (!agent) return null;
      return {
        ...base,
        ownerPrincipalId: agent.ownerPrincipalId,
        sensitivity: agent.sensitivity ?? 'RESTRICTED'
      };
    }

    if (reference.resourceType === 'APPROVAL') {
      const approval = await this.models.AuthorizationApproval.findByPk(reference.resourceId, {
        attributes: ['approvalId', 'requesterPrincipalId', 'status', 'expiresAt'],
        transaction,
        lock: transaction?.LOCK.SHARE
      });
      if (!approval || !['PENDING', 'APPROVED'].includes(approval.status)
        || approval.expiresAt.getTime() <= Date.now()) return null;
      return {
        ...base,
        ownerPrincipalId: approval.requesterPrincipalId,
        sensitivity: 'CONFIDENTIAL'
      };
    }

    return null;
  }

  private async persistAudit(records: readonly AuthorizationAuditRecord[], transaction?: Transaction): Promise<void> {
    const now = Date.now();
    const rows = records.map((record) => ({
      decisionId: record.decisionId,
      principalRef: record.principalRef,
      action: record.action,
      resourceType: record.resource?.resourceType ?? null,
      resourceId: record.resource?.resourceId ?? null,
      policyReferences: [...record.policyReferences],
      outcome: record.outcome,
      reasonCodes: [...record.reasonCodes],
      timestamp: new Date(record.timestamp),
      correlationRef: record.correlationRef,
      retentionExpiresAt: new Date(now + this.auditRetentionDays * 24 * 60 * 60 * 1000)
    }));
    if (transaction) {
      await this.models.AuthorizationAudit.bulkCreate(rows, { transaction });
      return;
    }
    await this.models.sequelize.transaction(async (auditTransaction) => {
      await this.models.AuthorizationAudit.bulkCreate(rows, { transaction: auditTransaction });
    });
  }

  private async persistLifecycleAudit(
    transaction: Transaction,
    approval: AuthorizationApprovalModel,
    principalRef: string | null,
    action: AuthorizationAction,
    outcome: AuthorizationDecision['outcome'],
    reasonCode: AuthorizationReasonCode
  ): Promise<void> {
    await this.persistAudit([{
      decisionId: randomUUID(),
      principalRef,
      action,
      resource: { resourceType: 'APPROVAL', resourceId: approval.approvalId },
      policyReferences: [],
      outcome,
      reasonCodes: [reasonCode],
      timestamp: new Date().toISOString(),
      correlationRef: `approval:${approval.approvalId}`
    }], transaction);
  }

  private requireSnapshot(): EvaluationSnapshot {
    if (!this.activeSnapshot) throw new Error('Authorization evaluation snapshot is unavailable.');
    return this.activeSnapshot;
  }
}

export function createTrustedAuthorizationComposition(
  models: ModelRegistry,
  contexts: TrustedAuthenticationContextRegistry,
  auditRetentionDays: number,
  logger: Logger,
  agentCatalog?: TrustedAgentResourceCatalog
): TrustedAuthorizationComposition {
  return new TrustedAuthorizationComposition(models, contexts, auditRetentionDays, logger, agentCatalog);
}

function agentResourceReferences(request: AgentAuthorizationEvaluationRequest): AuthorizationResourceReference[] {
  if (!request || typeof request !== 'object') return [];
  const references: AuthorizationResourceReference[] = [
    ...(typeof request.agentId === 'string' ? [{ resourceType: 'AGENT' as const, resourceId: request.agentId }] : [])
  ];
  if (!Array.isArray(request.requiredPermissions) || !Array.isArray(request.resourceReferences)) return references;
  for (const permissionId of request.requiredPermissions.slice(0, 32)) {
    const definition = AUTHORIZATION_PERMISSION_DEFINITIONS.find((item) => item.permissionId === permissionId);
    if (!definition) continue;
    for (const resource of request.resourceReferences.slice(0, 20)) {
      const mapped = toAuthorizationResourceReference(resource);
      if (mapped?.resourceType === definition.resourceType) references.push(mapped);
    }
  }
  return references;
}

export function toAuthorizationResourceReference(
  reference: AuthorizationAgentResourceReference
): AuthorizationResourceReference | null {
  if (!reference || typeof reference !== 'object'
    || typeof reference.type !== 'string' || typeof reference.referenceId !== 'string') return null;
  const resourceTypes: Readonly<Record<AuthorizationAgentResourceReference['type'], AuthorizationResourceType | null>> = {
    CONVERSATION: 'CONVERSATION',
    TASK: 'TASK',
    FILE: 'FILE',
    DOCUMENT: 'KNOWLEDGE_DOCUMENT',
    BROWSER: 'BROWSER',
    TERMINAL: 'TERMINAL',
    WORKFLOW: 'WORKFLOW',
    AGENT: 'AGENT',
    OTHER: null
  };
  const resourceType = resourceTypes[reference.type];
  return resourceType ? { resourceType, resourceId: reference.referenceId } : null;
}

function policyFromModel(model: AuthorizationPolicyModel): AuthorizationPolicy {
  return {
    policyId: model.policyId,
    version: model.version,
    status: model.status,
    effect: model.effect,
    principalTypes: model.principalTypes,
    resourceTypes: model.resourceTypes,
    actions: model.actions,
    permissionIds: model.permissionIds,
    scope: model.scope,
    ...(model.resourceId === null ? {} : { resourceId: model.resourceId }),
    ...(model.applicationScope === null ? {} : { applicationScope: model.applicationScope }),
    ...(model.tenantRef === null ? {} : { tenantRef: model.tenantRef }),
    conditions: model.conditions,
    priority: model.priority,
    approvalRequired: model.approvalRequired
  };
}

function grantFromModel(model: AuthorizationGrantModel): AuthorizationGrant {
  return {
    grantId: model.grantId,
    principalId: model.principalId,
    ...(model.agentId === null ? {} : { agentId: model.agentId }),
    permissionId: model.permissionId,
    resourceType: model.resourceType,
    action: model.action,
    scope: model.scope,
    ...(model.resourceId === null ? {} : { resourceId: model.resourceId }),
    ...(model.applicationScope === null ? {} : { applicationScope: model.applicationScope }),
    ...(model.tenantRef === null ? {} : { tenantRef: model.tenantRef }),
    expiresAt: model.expiresAt.toISOString()
  };
}

function approvalFromModel(model: AuthorizationApprovalModel): AuthorizationApproval {
  return {
    approvalId: model.approvalId,
    principalRef: model.requesterPrincipalId,
    ...(model.taskId === null ? {} : { taskId: model.taskId }),
    ...(model.agentId === null ? {} : { agentId: model.agentId }),
    requestedAction: model.requestedAction,
    resource: { resourceType: model.resourceType, resourceId: model.resourceId },
    requestedScope: model.requestedScope,
    reason: model.reason,
    requestedPermissions: [...model.requestedPermissions],
    createdAt: model.createdAt.toISOString(),
    expiresAt: model.expiresAt.toISOString(),
    status: model.status,
    ...(model.approverPrincipalId === null ? {} : { approverPrincipalRef: model.approverPrincipalId }),
    ...(model.decisionTimestamp === null ? {} : { decisionTimestamp: model.decisionTimestamp.toISOString() })
  };
}

function resourceKey(reference: AuthorizationResourceReference): string {
  return `${reference.resourceType}:${reference.resourceId}`;
}

function isResourceLookupReference(value: unknown): value is AuthorizationResourceReference {
  return typeof value === 'object' && value !== null
    && 'resourceType' in value && typeof value.resourceType === 'string'
    && (AUTHORIZATION_RESOURCE_TYPES as readonly string[]).includes(value.resourceType)
    && 'resourceId' in value && typeof value.resourceId === 'string'
    && IDENTIFIER.test(value.resourceId);
}

function failClosed(decision: AuthorizationDecision, reason: 'AUDIT_UNAVAILABLE'): AuthorizationDecision {
  if (decision.outcome !== 'ALLOW' && decision.outcome !== 'REQUIRES_APPROVAL') return decision;
  return {
    ...decision,
    allowed: false,
    outcome: 'INDETERMINATE',
    reasonCodes: [reason],
    approvalRequired: false
  };
}

const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateAuthorizationPolicy(value: AuthorizationPolicy): AuthorizationPolicy {
  return parseAuthorizationPolicy(value);
}

function validateAuthorizationGrant(value: AuthorizationGrant): AuthorizationGrant {
  const parsed = parseAuthorizationGrant(value);
  if (!UUID.test(parsed.principalId)) throw new Error('Authorization grant principal is invalid.');
  return parsed;
}
