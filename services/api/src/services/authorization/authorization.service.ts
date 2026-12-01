import { randomUUID } from 'node:crypto';

export const AUTHORIZATION_CONTRACT_VERSION = '1.0' as const;

export const AUTHORIZATION_PRINCIPAL_TYPES = Object.freeze(['USER', 'SYSTEM', 'SERVICE', 'AGENT'] as const);
export type AuthorizationPrincipalType = typeof AUTHORIZATION_PRINCIPAL_TYPES[number];

export const AUTHORIZATION_RESOURCE_TYPES = Object.freeze([
  'CONVERSATION', 'KNOWLEDGE_DOCUMENT', 'FILE', 'AGENT', 'SKILL', 'WORKFLOW',
  'TASK', 'BROWSER', 'TERMINAL', 'APPROVAL'
] as const);
export type AuthorizationResourceType = typeof AUTHORIZATION_RESOURCE_TYPES[number];

export const AUTHORIZATION_ACTIONS = Object.freeze([
  'READ', 'CREATE', 'UPDATE', 'DELETE', 'EXECUTE', 'APPROVE', 'ADMINISTER'
] as const);
export type AuthorizationAction = typeof AUTHORIZATION_ACTIONS[number];

export const AUTHORIZATION_SCOPES = Object.freeze(['SELF', 'RESOURCE', 'APPLICATION', 'TENANT', 'SYSTEM'] as const);
export type AuthorizationScope = typeof AUTHORIZATION_SCOPES[number];

export const AUTHORIZATION_OUTCOMES = Object.freeze(['ALLOW', 'DENY', 'REQUIRES_APPROVAL', 'INDETERMINATE'] as const);
export type AuthorizationOutcome = typeof AUTHORIZATION_OUTCOMES[number];

export const AUTHORIZATION_PERMISSION_DEFINITIONS: readonly AuthorizationPermissionDefinition[] = Object.freeze([
  permission('conversation.read', 'CONVERSATION', 'READ', 'Read an authorized conversation.'),
  permission('knowledge.read', 'KNOWLEDGE_DOCUMENT', 'READ', 'Read an authorized knowledge document.'),
  permission('knowledge.write', 'KNOWLEDGE_DOCUMENT', 'UPDATE', 'Update an authorized knowledge document.'),
  permission('files.read', 'FILE', 'READ', 'Read an authorized file.'),
  permission('files.write', 'FILE', 'UPDATE', 'Update an authorized file.'),
  permission('browser.read', 'BROWSER', 'READ', 'Read an authorized browser resource.'),
  permission('browser.interact', 'BROWSER', 'EXECUTE', 'Interact with an authorized browser resource.'),
  permission('terminal.execute', 'TERMINAL', 'EXECUTE', 'Execute an authorized terminal operation.'),
  permission('workflow.execute', 'WORKFLOW', 'EXECUTE', 'Execute an authorized workflow.'),
  permission('agent.execute', 'AGENT', 'EXECUTE', 'Submit an authorized request to an agent.'),
  permission('agent.activate', 'AGENT', 'ADMINISTER', 'Activate an authorized agent definition.', ['RESOURCE', 'SYSTEM']),
  permission('approval.approve', 'APPROVAL', 'APPROVE', 'Approve an authorized approval request.', ['RESOURCE', 'SYSTEM']),
  permission('approval.cancel', 'APPROVAL', 'UPDATE', 'Cancel an authorized pending approval.', ['RESOURCE', 'SYSTEM'])
].map((definition) => Object.freeze({
  ...definition,
  applicableScopes: Object.freeze([...definition.applicableScopes])
})));

export interface AuthorizationPermissionDefinition {
  permissionId: string;
  version: string;
  description: string;
  resourceType: AuthorizationResourceType;
  action: AuthorizationAction;
  applicableScopes: readonly AuthorizationScope[];
}

export interface AuthorizationPrincipal {
  contractVersion: typeof AUTHORIZATION_CONTRACT_VERSION;
  principalId: string;
  principalType: AuthorizationPrincipalType;
  authenticatedIdentityRef: string;
  applicationScope: string;
  tenantRef?: string;
  authenticationContextRef: string;
}

export interface AuthorizationPrincipalResolver {
  resolve(authenticationContextRef: string): AuthorizationPrincipal | null;
}

export interface AuthorizationResourceReference {
  resourceType: AuthorizationResourceType;
  resourceId: string;
}

export interface AuthorizationResource extends AuthorizationResourceReference {
  contractVersion: typeof AUTHORIZATION_CONTRACT_VERSION;
  ownerPrincipalId: string | null;
  applicationScope: string | null;
  tenantRef: string | null;
  sensitivity: 'PUBLIC' | 'PERSONAL' | 'CONFIDENTIAL' | 'RESTRICTED';
}

export interface AuthorizationResourceResolver {
  resolve(reference: AuthorizationResourceReference): AuthorizationResource | null;
}

export type AuthorizationPolicyCondition =
  | { type: 'OWNER_IS_PRINCIPAL' }
  | { type: 'TENANT_MATCHES_PRINCIPAL' }
  | { type: 'APPLICATION_MATCHES_PRINCIPAL' }
  | { type: 'PRINCIPAL_TYPE_IS'; principalType: AuthorizationPrincipalType }
  | { type: 'RESOURCE_SENSITIVITY_AT_MOST'; sensitivity: AuthorizationResource['sensitivity'] };

export interface AuthorizationPolicy {
  policyId: string;
  version: string;
  status: 'ACTIVE' | 'DISABLED';
  effect: 'ALLOW' | 'DENY';
  principalTypes: readonly AuthorizationPrincipalType[];
  resourceTypes: readonly AuthorizationResourceType[];
  actions: readonly AuthorizationAction[];
  permissionIds: readonly string[];
  scope: AuthorizationScope;
  resourceId?: string;
  applicationScope?: string;
  tenantRef?: string;
  conditions: readonly AuthorizationPolicyCondition[];
  priority: number;
  approvalRequired?: boolean;
}

export interface AuthorizationPolicyProvider {
  getPolicies(): readonly AuthorizationPolicy[];
}

export interface AuthorizationGrant {
  grantId: string;
  principalId: string;
  agentId?: string;
  permissionId: string;
  resourceType: AuthorizationResourceType;
  action: AuthorizationAction;
  scope: AuthorizationScope;
  resourceId?: string;
  applicationScope?: string;
  tenantRef?: string;
  expiresAt: string;
}

export interface AuthorizationGrantProvider {
  getGrants(principalId: string): readonly AuthorizationGrant[];
}

export interface AuthorizationDecisionRequest {
  authenticationContextRef: string;
  resource: AuthorizationResourceReference;
  action: string;
  permissionId: string;
  correlationRef: string;
  agentId?: string;
}

export interface AuthorizationDecision {
  contractVersion: typeof AUTHORIZATION_CONTRACT_VERSION;
  decisionId: string;
  allowed: boolean;
  outcome: AuthorizationOutcome;
  principalRef: string | null;
  action: AuthorizationAction | 'UNKNOWN';
  resource: AuthorizationResourceReference | null;
  policyReferences: readonly string[];
  reasonCodes: readonly AuthorizationReasonCode[];
  evaluatedAt: string;
  expiresAt?: string;
  approvalRequired: boolean;
}

export type AuthorizationReasonCode =
  | 'ALLOWED'
  | 'EXPLICIT_DENY'
  | 'APPROVAL_REQUIRED'
  | 'MISSING_PERMISSION'
  | 'UNKNOWN_PERMISSION'
  | 'UNKNOWN_ACTION'
  | 'UNKNOWN_RESOURCE'
  | 'INVALID_REQUEST'
  | 'INVALID_PRINCIPAL'
  | 'INCOMPLETE_TRUSTED_CONTEXT'
  | 'RESOURCE_NOT_FOUND'
  | 'RESOURCE_REFERENCE_MISMATCH'
  | 'INVALID_POLICY'
  | 'POLICY_DEPENDENCY_MISSING'
  | 'POLICY_EVALUATION_FAILED'
  | 'POLICY_TIMEOUT'
  | 'GRANT_EXPIRED'
  | 'AUDIT_UNAVAILABLE'
  | 'AGENT_NOT_AUTHORIZED'
  | 'APPROVAL_INVALID'
  | 'APPROVAL_EXPIRED'
  | 'APPROVER_NOT_AUTHORIZED'
  | 'SELF_APPROVAL_DENIED'
  | 'DELEGATION_SCOPE_EXPANSION';

export interface AuthorizationAuditRecord {
  decisionId: string;
  principalRef: string | null;
  action: AuthorizationAction | 'UNKNOWN';
  resource: AuthorizationResourceReference | null;
  policyReferences: readonly string[];
  outcome: AuthorizationOutcome;
  reasonCodes: readonly AuthorizationReasonCode[];
  timestamp: string;
  correlationRef: string;
}

export interface AuthorizationAuditSink {
  record(record: AuthorizationAuditRecord): void;
}

export interface AuthorizationScopeTarget {
  resourceId?: string;
  applicationScope?: string;
  tenantRef?: string;
}

export interface AuthorizationAgentResourceReference {
  type: 'CONVERSATION' | 'TASK' | 'FILE' | 'DOCUMENT' | 'BROWSER' | 'TERMINAL' | 'WORKFLOW' | 'AGENT' | 'OTHER';
  referenceId: string;
}

export interface AgentAuthorizationEvaluationRequest {
  agentId: string;
  requiredPermissions: readonly string[];
  authenticationContextRef: string;
  resourceReferences: readonly AuthorizationAgentResourceReference[];
  correlationRef: string;
}

export interface AgentPlanAuthorizationEvaluationRequest {
  steps: readonly AgentAuthorizationEvaluationRequest[];
  authenticationContextRef: string;
  correlationRef: string;
}

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

export interface AuthorizationApproval {
  approvalId: string;
  principalRef: string;
  taskId?: string;
  agentId?: string;
  requestedAction: AuthorizationAction;
  resource: AuthorizationResourceReference;
  requestedScope?: AuthorizationScope;
  reason: string;
  requestedPermissions: readonly string[];
  createdAt: string;
  expiresAt: string;
  status: ApprovalStatus;
  approverPrincipalRef?: string;
  decisionTimestamp?: string;
}

export interface ApprovalValidationResult {
  valid: boolean;
  approved: boolean;
  reasonCode: AuthorizationReasonCode;
}

export interface AuthorizationApprovalUseRequest {
  action: AuthorizationAction;
  resource: AuthorizationResourceReference;
  requestedPermissions: readonly string[];
  taskId?: string;
  agentId?: string;
  requestedScope?: AuthorizationScope;
}

export interface AuthorizationServiceDependencies {
  principals: AuthorizationPrincipalResolver;
  resources: AuthorizationResourceResolver;
  policies: AuthorizationPolicyProvider;
  grants: AuthorizationGrantProvider;
  audit: AuthorizationAuditSink;
  maxEvaluationMs?: number;
  now?: () => number;
}

const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const SENSITIVITY = ['PUBLIC', 'PERSONAL', 'CONFIDENTIAL', 'RESTRICTED'] as const;
const MAX_POLICIES = 500;
const MAX_GRANTS = 1_000;
const MAX_AGENT_RESOURCES = 20;
const MAX_AGENT_PERMISSIONS = 32;

export class AuthorizationService {
  private readonly now: () => number;
  private readonly maxEvaluationMs: number;

  constructor(private readonly dependencies: AuthorizationServiceDependencies) {
    if (!dependencies?.principals || !dependencies.resources || !dependencies.policies
      || !dependencies.grants || !dependencies.audit) {
      throw new Error('Authorization dependencies are required.');
    }
    this.now = dependencies.now ?? Date.now;
    this.maxEvaluationMs = dependencies.maxEvaluationMs ?? 100;
    if (!Number.isSafeInteger(this.maxEvaluationMs) || this.maxEvaluationMs < 1 || this.maxEvaluationMs > 5_000) {
      throw new Error('Authorization evaluation time limit is invalid.');
    }
  }

  evaluate(request: AuthorizationDecisionRequest): AuthorizationDecision {
    const startedAt = this.now();
    const evaluatedAt = new Date(startedAt).toISOString();
    const action = isOneOf(request?.action, AUTHORIZATION_ACTIONS) ? request.action : 'UNKNOWN';
    const resource = isResourceReference(request?.resource) ? { ...request.resource } : null;
    const correlationRef = isIdentifier(request?.correlationRef) ? request.correlationRef : 'authorization';
    const decisionId = randomUUID();
    let principalRef: string | null = null;
    let policyReferences: readonly string[] = [];
    let result: AuthorizationDecision;

    const finish = (
      outcome: AuthorizationOutcome,
      reasonCode: AuthorizationReasonCode,
      extra: { principalRef?: string | null; policies?: readonly string[]; expiresAt?: string } = {}
    ): AuthorizationDecision => ({
      contractVersion: AUTHORIZATION_CONTRACT_VERSION,
      decisionId,
      allowed: outcome === 'ALLOW',
      outcome,
      principalRef: extra.principalRef === undefined ? principalRef : extra.principalRef,
      action,
      resource,
      policyReferences: extra.policies ?? policyReferences,
      reasonCodes: [reasonCode],
      evaluatedAt,
      ...(extra.expiresAt === undefined ? {} : { expiresAt: extra.expiresAt }),
      approvalRequired: outcome === 'REQUIRES_APPROVAL'
    });

    if (!isDecisionRequest(request)) {
      result = finish('DENY', 'INVALID_REQUEST');
      return this.auditDecision(result, correlationRef);
    }
    if (action === 'UNKNOWN') {
      result = finish('DENY', 'UNKNOWN_ACTION');
      return this.auditDecision(result, correlationRef);
    }
    if (!isOneOf(request.resource.resourceType, AUTHORIZATION_RESOURCE_TYPES)) {
      result = finish('DENY', 'UNKNOWN_RESOURCE');
      return this.auditDecision(result, correlationRef);
    }
    const permission = AUTHORIZATION_PERMISSION_DEFINITIONS.find((item) => item.permissionId === request.permissionId);
    if (!permission || permission.resourceType !== request.resource.resourceType || permission.action !== action) {
      result = finish('DENY', 'UNKNOWN_PERMISSION');
      return this.auditDecision(result, correlationRef);
    }

    try {
      const principal = this.dependencies.principals.resolve(request.authenticationContextRef);
      if (!isPrincipal(principal) || principal.authenticationContextRef !== request.authenticationContextRef) {
        result = finish('INDETERMINATE', 'INCOMPLETE_TRUSTED_CONTEXT');
        return this.auditDecision(result, correlationRef);
      }
      principalRef = principal.principalId;
      if (this.exceeded(startedAt)) {
        result = finish('INDETERMINATE', 'POLICY_TIMEOUT');
        return this.auditDecision(result, correlationRef);
      }

      const resolved = this.dependencies.resources.resolve(request.resource);
      if (!isResource(resolved) || resolved.resourceType !== request.resource.resourceType
        || resolved.resourceId !== request.resource.resourceId) {
        result = finish('DENY', 'RESOURCE_NOT_FOUND');
        return this.auditDecision(result, correlationRef);
      }
      if (this.exceeded(startedAt)) {
        result = finish('INDETERMINATE', 'POLICY_TIMEOUT');
        return this.auditDecision(result, correlationRef);
      }

      const policies = this.dependencies.policies.getPolicies();
      const grants = this.dependencies.grants.getGrants(principal.principalId);
      if (!Array.isArray(policies) || policies.length > MAX_POLICIES
        || !policies.every(isPolicy) || !Array.isArray(grants) || grants.length > MAX_GRANTS
        || !grants.every(isGrant)) {
        result = finish('DENY', 'INVALID_POLICY');
        return this.auditDecision(result, correlationRef);
      }
      if (this.exceeded(startedAt)) {
        result = finish('INDETERMINATE', 'POLICY_TIMEOUT');
        return this.auditDecision(result, correlationRef);
      }

      const matchingPolicies = policies
        .filter((policy) => policy.status === 'ACTIVE'
          && policy.principalTypes.includes(principal.principalType)
          && policy.resourceTypes.includes(resolved.resourceType)
          && policy.actions.includes(action)
          && policy.permissionIds.includes(permission.permissionId)
          && permission.applicableScopes.includes(policy.scope)
          && policyMatchesScope(policy, principal, resolved))
        .sort((left, right) => right.priority - left.priority || left.policyId.localeCompare(right.policyId));
      const matchingPoliciesWithConditions = matchingPolicies.filter((policy) =>
        policy.conditions.every((condition) => conditionMatches(condition, principal, resolved)));
      policyReferences = matchingPoliciesWithConditions.map((policy) => policy.policyId);

      if (this.exceeded(startedAt)) {
        result = finish('INDETERMINATE', 'POLICY_TIMEOUT');
      } else if (matchingPoliciesWithConditions.some((policy) => policy.effect === 'DENY')) {
        result = finish('DENY', 'EXPLICIT_DENY');
      } else {
        const allowPolicies = matchingPoliciesWithConditions.filter((policy) => policy.effect === 'ALLOW');
        const matchingGrants = grants.filter((grant) => grant.principalId === principal.principalId
          && grant.agentId === request.agentId
          && grant.permissionId === permission.permissionId
          && grant.resourceType === resolved.resourceType
          && grant.action === action
          && permission.applicableScopes.includes(grant.scope)
          && grantMatchesScope(grant, principal, resolved));
        const activeGrant = matchingGrants.find((grant) => Date.parse(grant.expiresAt) > this.now());
        const expiredGrant = matchingGrants.some((grant) => Date.parse(grant.expiresAt) <= this.now());

        if (allowPolicies.length === 0) {
          result = finish('DENY', 'MISSING_PERMISSION');
        } else if (!activeGrant) {
          result = finish('DENY', expiredGrant ? 'GRANT_EXPIRED' : 'MISSING_PERMISSION');
        } else {
          const approvalPolicy = allowPolicies.find((policy) => policy.approvalRequired === true);
          result = approvalPolicy
            ? finish('REQUIRES_APPROVAL', 'APPROVAL_REQUIRED', {
              policies: matchingPoliciesWithConditions.map((policy) => policy.policyId),
              expiresAt: activeGrant.expiresAt
            })
            : finish('ALLOW', 'ALLOWED', {
              policies: matchingPoliciesWithConditions.map((policy) => policy.policyId),
              expiresAt: activeGrant.expiresAt
            });
        }
      }
    } catch {
      result = finish('INDETERMINATE', 'POLICY_EVALUATION_FAILED');
    }

    if (this.exceeded(startedAt)) result = finish('INDETERMINATE', 'POLICY_TIMEOUT');
    return this.auditDecision(result, correlationRef);
  }

  evaluateAgentActivation(
    agentId: string,
    authenticationContextRef: string,
    correlationRef = agentId
  ): AuthorizationDecision {
    return this.evaluate({
      authenticationContextRef,
      resource: { resourceType: 'AGENT', resourceId: agentId },
      action: 'ADMINISTER',
      permissionId: 'agent.activate',
      correlationRef
    });
  }

  evaluateAgentRequest(request: AgentAuthorizationEvaluationRequest): AuthorizationDecision {
    const candidate: unknown = request;
    if (!isAgentEvaluationRequest(candidate)) {
      const invalidRequest = isRecord(candidate) ? candidate : {};
      return this.invalidAgentDecision(
        typeof invalidRequest.authenticationContextRef === 'string' ? invalidRequest.authenticationContextRef : undefined,
        typeof invalidRequest.correlationRef === 'string' ? invalidRequest.correlationRef : undefined
      );
    }
    const decisions = [this.evaluate({
      authenticationContextRef: request.authenticationContextRef,
      resource: { resourceType: 'AGENT', resourceId: request.agentId },
      action: 'EXECUTE',
      permissionId: 'agent.execute',
      agentId: request.agentId,
      correlationRef: request.correlationRef
    })];

    for (const permissionId of request.requiredPermissions) {
      const definition = AUTHORIZATION_PERMISSION_DEFINITIONS.find((item) => item.permissionId === permissionId);
      const matchingResources = definition
        ? request.resourceReferences
          .map(toAuthorizationResourceReference)
          .filter((resource): resource is AuthorizationResourceReference =>
            resource !== null && resource.resourceType === definition.resourceType)
        : [];
      if (!definition || matchingResources.length === 0) {
        decisions.push(this.evaluate({
          authenticationContextRef: request.authenticationContextRef,
          resource: {
            resourceType: definition?.resourceType ?? 'AGENT',
            resourceId: definition ? request.agentId : '__unknown_permission__'
          },
          action: definition?.action ?? 'UNKNOWN',
          permissionId,
          agentId: request.agentId,
          correlationRef: request.correlationRef
        }));
        continue;
      }
      for (const resource of matchingResources) {
        decisions.push(this.evaluate({
          authenticationContextRef: request.authenticationContextRef,
          resource,
          action: definition.action,
          permissionId,
          agentId: request.agentId,
          correlationRef: request.correlationRef
        }));
      }
    }
    return combineDecisions(decisions, 'AGENT_NOT_AUTHORIZED');
  }

  evaluateAgentPlan(request: AgentPlanAuthorizationEvaluationRequest): AuthorizationDecision {
    if (!request || !isIdentifier(request.authenticationContextRef) || !isIdentifier(request.correlationRef)
      || !Array.isArray(request.steps) || request.steps.length === 0 || request.steps.length > 100) {
      return this.invalidAgentDecision(request?.authenticationContextRef, request?.correlationRef);
    }
    const decisions = request.steps.map((step) => this.evaluateAgentRequest({
      ...step,
      authenticationContextRef: request.authenticationContextRef,
      correlationRef: request.correlationRef
    }));
    return combineDecisions(decisions, 'DELEGATION_SCOPE_EXPANSION');
  }

  validateApproval(
    value: unknown,
    approverAuthenticationContextRef: string,
    now = this.now(),
    intendedUse?: AuthorizationApprovalUseRequest
  ): ApprovalValidationResult {
    if (!isApproval(value) || !isIdentifier(approverAuthenticationContextRef) || !Number.isFinite(now)) {
      return { valid: false, approved: false, reasonCode: 'APPROVAL_INVALID' };
    }
    if (Date.parse(value.createdAt) > now
      || (value.decisionTimestamp !== undefined
        && (Date.parse(value.decisionTimestamp) < Date.parse(value.createdAt)
          || Date.parse(value.decisionTimestamp) > now
          || Date.parse(value.decisionTimestamp) > Date.parse(value.expiresAt)))) {
      return { valid: false, approved: false, reasonCode: 'APPROVAL_INVALID' };
    }
    if (intendedUse && (!isApprovalUse(intendedUse)
      || value.requestedAction !== intendedUse.action
      || value.resource.resourceType !== intendedUse.resource.resourceType
      || value.resource.resourceId !== intendedUse.resource.resourceId
        || (intendedUse.taskId !== undefined && value.taskId !== intendedUse.taskId)
        || (intendedUse.requestedScope !== undefined && value.requestedScope !== intendedUse.requestedScope)
      || value.agentId !== intendedUse.agentId
      || !sameStringSet(value.requestedPermissions, intendedUse.requestedPermissions))) {
      return { valid: false, approved: false, reasonCode: 'APPROVAL_INVALID' };
    }
    if (Date.parse(value.expiresAt) <= now || value.status === 'EXPIRED') {
      return { valid: false, approved: false, reasonCode: 'APPROVAL_EXPIRED' };
    }
    if (value.status === 'PENDING' || value.status === 'CANCELLED') {
      return { valid: true, approved: false, reasonCode: 'APPROVAL_INVALID' };
    }
    if (!value.approverPrincipalRef || !value.decisionTimestamp
      || value.approverPrincipalRef === value.principalRef) {
      return { valid: false, approved: false, reasonCode: 'SELF_APPROVAL_DENIED' };
    }
    const approver = this.dependencies.principals.resolve(approverAuthenticationContextRef);
    if (!isPrincipal(approver) || approver.authenticationContextRef !== approverAuthenticationContextRef
      || approver.principalId !== value.approverPrincipalRef || approver.principalType === 'AGENT') {
      return { valid: false, approved: false, reasonCode: 'APPROVER_NOT_AUTHORIZED' };
    }
    const decision = this.evaluate({
      authenticationContextRef: approverAuthenticationContextRef,
      resource: { resourceType: 'APPROVAL', resourceId: value.approvalId },
      action: 'APPROVE',
      permissionId: 'approval.approve',
      correlationRef: value.approvalId
    });
    if (!decision.allowed) return { valid: false, approved: false, reasonCode: 'APPROVER_NOT_AUTHORIZED' };
    return value.status === 'APPROVED'
      ? { valid: true, approved: true, reasonCode: 'ALLOWED' }
      : { valid: true, approved: false, reasonCode: 'APPROVAL_INVALID' };
  }

  private invalidAgentDecision(authenticationContextRef?: string, correlationRef?: string): AuthorizationDecision {
    return this.evaluate({
      authenticationContextRef: isIdentifier(authenticationContextRef) ? authenticationContextRef : '',
      resource: { resourceType: 'AGENT', resourceId: '__invalid_agent_request__' },
      action: 'EXECUTE',
      permissionId: 'agent.execute',
      correlationRef: isIdentifier(correlationRef) ? correlationRef : 'agent-authorization'
    });
  }

  private exceeded(startedAt: number): boolean {
    return this.now() - startedAt > this.maxEvaluationMs;
  }

  private auditDecision(decision: AuthorizationDecision, correlationRef: string): AuthorizationDecision {
    const record: AuthorizationAuditRecord = {
      decisionId: decision.decisionId,
      principalRef: decision.principalRef,
      action: decision.action,
      resource: decision.resource,
      policyReferences: decision.policyReferences,
      outcome: decision.outcome,
      reasonCodes: decision.reasonCodes,
      timestamp: decision.evaluatedAt,
      correlationRef
    };
    try {
      this.dependencies.audit.record(record);
      return decision;
    } catch {
      if (decision.outcome !== 'ALLOW' && decision.outcome !== 'REQUIRES_APPROVAL') return decision;
      return {
        ...decision,
        allowed: false,
        outcome: 'INDETERMINATE',
        reasonCodes: ['AUDIT_UNAVAILABLE'],
        approvalRequired: false
      };
    }
  }
}

function isDecisionRequest(value: unknown): value is AuthorizationDecisionRequest {
  return isRecord(value)
    && hasOnlyKeys(value, [
      'authenticationContextRef', 'resource', 'action', 'permissionId', 'correlationRef', 'agentId'
    ])
    && isIdentifier(value.authenticationContextRef)
    && isRecord(value.resource)
    && hasOnlyKeys(value.resource, ['resourceType', 'resourceId'])
    && typeof value.resource.resourceType === 'string'
    && isIdentifier(value.resource.resourceId)
    && typeof value.action === 'string'
    && isIdentifier(value.permissionId)
    && isIdentifier(value.correlationRef)
    && (value.agentId === undefined || isIdentifier(value.agentId));
}

function isResourceReference(value: unknown): value is AuthorizationResourceReference {
  return isRecord(value) && hasOnlyKeys(value, ['resourceType', 'resourceId'])
    && isOneOf(value.resourceType, AUTHORIZATION_RESOURCE_TYPES)
    && isIdentifier(value.resourceId);
}

function isPrincipal(value: unknown): value is AuthorizationPrincipal {
  return isRecord(value)
    && hasOnlyKeys(value, [
      'contractVersion', 'principalId', 'principalType', 'authenticatedIdentityRef',
      'applicationScope', 'tenantRef', 'authenticationContextRef'
    ])
    && value.contractVersion === AUTHORIZATION_CONTRACT_VERSION
    && isIdentifier(value.principalId)
    && isOneOf(value.principalType, AUTHORIZATION_PRINCIPAL_TYPES)
    && isIdentifier(value.authenticatedIdentityRef)
    && isIdentifier(value.applicationScope)
    && (value.tenantRef === undefined || isIdentifier(value.tenantRef))
    && isIdentifier(value.authenticationContextRef);
}

function isResource(value: unknown): value is AuthorizationResource {
  return isRecord(value)
    && hasOnlyKeys(value, [
      'contractVersion', 'resourceType', 'resourceId', 'ownerPrincipalId',
      'applicationScope', 'tenantRef', 'sensitivity'
    ])
    && value.contractVersion === AUTHORIZATION_CONTRACT_VERSION
    && isOneOf(value.resourceType, AUTHORIZATION_RESOURCE_TYPES)
    && isIdentifier(value.resourceId)
    && (value.ownerPrincipalId === null || isIdentifier(value.ownerPrincipalId))
    && (value.applicationScope === null || isIdentifier(value.applicationScope))
    && (value.tenantRef === null || isIdentifier(value.tenantRef))
    && isOneOf(value.sensitivity, SENSITIVITY);
}

function isPolicy(value: unknown): value is AuthorizationPolicy {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'policyId', 'version', 'status', 'effect', 'principalTypes', 'resourceTypes',
    'actions', 'permissionIds', 'scope', 'resourceId', 'applicationScope',
    'tenantRef', 'conditions', 'priority', 'approvalRequired'
  ]) || !isIdentifier(value.policyId) || !isIdentifier(value.version)
    || !isOneOf(value.status, ['ACTIVE', 'DISABLED']) || !isOneOf(value.effect, ['ALLOW', 'DENY'])
    || !isUniqueNonEmptyArray(value.principalTypes, AUTHORIZATION_PRINCIPAL_TYPES)
    || !isUniqueNonEmptyArray(value.resourceTypes, AUTHORIZATION_RESOURCE_TYPES)
    || !isUniqueNonEmptyArray(value.actions, AUTHORIZATION_ACTIONS)
    || !Array.isArray(value.permissionIds) || value.permissionIds.length === 0
    || value.permissionIds.length > AUTHORIZATION_PERMISSION_DEFINITIONS.length
    || value.permissionIds.some((item) => !isIdentifier(item))
    || new Set(value.permissionIds).size !== value.permissionIds.length
    || !isOneOf(value.scope, AUTHORIZATION_SCOPES)
    || !Array.isArray(value.conditions) || value.conditions.length > 20
    || !value.conditions.every(isCondition)
    || !Number.isSafeInteger(value.priority)
    || (value.approvalRequired !== undefined && typeof value.approvalRequired !== 'boolean')
    || (value.approvalRequired === true && value.effect !== 'ALLOW')) return false;
  if (!isValidScopeTarget(value)) return false;
  return value.permissionIds.every((permissionId) => {
    const definition = AUTHORIZATION_PERMISSION_DEFINITIONS.find((item) => item.permissionId === permissionId);
    return definition !== undefined
      && definition.resourceType !== undefined
      && definition.applicableScopes.includes(value.scope as AuthorizationScope)
      && (value.resourceTypes as readonly string[]).includes(definition.resourceType)
      && (value.actions as readonly string[]).includes(definition.action);
  });
}

function isGrant(value: unknown): value is AuthorizationGrant {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'grantId', 'principalId', 'agentId', 'permissionId', 'resourceType',
    'action', 'scope', 'resourceId', 'applicationScope', 'tenantRef', 'expiresAt'
  ]) || !isIdentifier(value.grantId) || !isIdentifier(value.principalId)
    || (value.agentId !== undefined && !isIdentifier(value.agentId))
    || !isIdentifier(value.permissionId)
    || !isOneOf(value.resourceType, AUTHORIZATION_RESOURCE_TYPES)
    || !isOneOf(value.action, AUTHORIZATION_ACTIONS)
    || !isOneOf(value.scope, AUTHORIZATION_SCOPES)
    || !isIsoDate(value.expiresAt)) return false;
  if (!isValidScopeTarget(value)) return false;
  const definition = AUTHORIZATION_PERMISSION_DEFINITIONS.find((item) => item.permissionId === value.permissionId);
  return definition !== undefined && definition.resourceType === value.resourceType
    && definition.action === value.action && definition.applicableScopes.includes(value.scope as AuthorizationScope);
}

function permission(
  permissionId: string,
  resourceType: AuthorizationResourceType,
  action: AuthorizationAction,
  description: string,
  applicableScopes: readonly AuthorizationScope[] = ['SELF', 'RESOURCE', 'APPLICATION', 'TENANT']
): AuthorizationPermissionDefinition {
  return { permissionId, version: AUTHORIZATION_CONTRACT_VERSION, description, resourceType, action, applicableScopes };
}

function isCondition(value: unknown): value is AuthorizationPolicyCondition {
  if (!isRecord(value) || typeof value.type !== 'string') return false;
  if (value.type === 'OWNER_IS_PRINCIPAL' || value.type === 'TENANT_MATCHES_PRINCIPAL'
    || value.type === 'APPLICATION_MATCHES_PRINCIPAL') return Object.keys(value).length === 1;
  if (value.type === 'PRINCIPAL_TYPE_IS') {
    return Object.keys(value).length === 2 && isOneOf(value.principalType, AUTHORIZATION_PRINCIPAL_TYPES);
  }
  if (value.type === 'RESOURCE_SENSITIVITY_AT_MOST') {
    return Object.keys(value).length === 2 && isOneOf(value.sensitivity, SENSITIVITY);
  }
  return false;
}

function isValidScopeTarget(value: Record<string, unknown>): boolean {
  const keys = ['resourceId', 'applicationScope', 'tenantRef'];
  if (keys.some((key) => value[key] !== undefined && !isIdentifier(value[key]))) return false;
  if (value.scope === 'RESOURCE') return isIdentifier(value.resourceId)
    && value.applicationScope === undefined && value.tenantRef === undefined;
  if (value.scope === 'APPLICATION') return isIdentifier(value.applicationScope)
    && value.resourceId === undefined && value.tenantRef === undefined;
  if (value.scope === 'TENANT') return isIdentifier(value.tenantRef)
    && value.resourceId === undefined && value.applicationScope === undefined;
  return value.resourceId === undefined && value.applicationScope === undefined && value.tenantRef === undefined;
}

function policyMatchesScope(
  policy: AuthorizationPolicy,
  principal: AuthorizationPrincipal,
  resource: AuthorizationResource
): boolean {
  return scopeMatches(policy.scope, policy, principal, resource);
}

function grantMatchesScope(
  grant: AuthorizationGrant,
  principal: AuthorizationPrincipal,
  resource: AuthorizationResource
): boolean {
  return scopeMatches(grant.scope, grant, principal, resource);
}

function scopeMatches(
  scope: AuthorizationScope,
  target: AuthorizationScopeTarget,
  principal: AuthorizationPrincipal,
  resource: AuthorizationResource
): boolean {
  switch (scope) {
    case 'SELF':
      return resource.ownerPrincipalId !== null && resource.ownerPrincipalId === principal.principalId;
    case 'RESOURCE':
      return target.resourceId === resource.resourceId;
    case 'APPLICATION':
      return target.applicationScope === resource.applicationScope
        && resource.applicationScope !== null && resource.applicationScope === principal.applicationScope;
    case 'TENANT':
      return target.tenantRef === resource.tenantRef && resource.tenantRef !== null
        && resource.tenantRef === principal.tenantRef;
    case 'SYSTEM':
      return principal.principalType === 'SYSTEM';
  }
}

function conditionMatches(
  condition: AuthorizationPolicyCondition,
  principal: AuthorizationPrincipal,
  resource: AuthorizationResource
): boolean {
  switch (condition.type) {
    case 'OWNER_IS_PRINCIPAL':
      return resource.ownerPrincipalId !== null && resource.ownerPrincipalId === principal.principalId;
    case 'TENANT_MATCHES_PRINCIPAL':
      return resource.tenantRef !== null && resource.tenantRef === principal.tenantRef;
    case 'APPLICATION_MATCHES_PRINCIPAL':
      return resource.applicationScope !== null && resource.applicationScope === principal.applicationScope;
    case 'PRINCIPAL_TYPE_IS':
      return principal.principalType === condition.principalType;
    case 'RESOURCE_SENSITIVITY_AT_MOST':
      return SENSITIVITY.indexOf(resource.sensitivity) <= SENSITIVITY.indexOf(condition.sensitivity);
  }
}

function isAgentEvaluationRequest(value: unknown): value is AgentAuthorizationEvaluationRequest {
  return isRecord(value) && hasOnlyKeys(value, [
    'agentId', 'requiredPermissions', 'authenticationContextRef', 'resourceReferences', 'correlationRef'
  ]) && isIdentifier(value.agentId)
    && isIdentifier(value.authenticationContextRef) && isIdentifier(value.correlationRef)
    && Array.isArray(value.requiredPermissions) && value.requiredPermissions.length <= MAX_AGENT_PERMISSIONS
    && value.requiredPermissions.every(isIdentifier)
    && Array.isArray(value.resourceReferences) && value.resourceReferences.length <= MAX_AGENT_RESOURCES
    && value.resourceReferences.every(isAgentResourceReference);
}

function isAgentResourceReference(value: unknown): value is AuthorizationAgentResourceReference {
  return isRecord(value) && hasOnlyKeys(value, ['type', 'referenceId'])
    && isOneOf(value.type, ['CONVERSATION', 'TASK', 'FILE', 'DOCUMENT', 'BROWSER', 'TERMINAL', 'WORKFLOW', 'AGENT', 'OTHER'])
    && isIdentifier(value.referenceId);
}

function toAuthorizationResourceReference(
  reference: AuthorizationAgentResourceReference
): AuthorizationResourceReference | null {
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
  return resourceType === null ? null : { resourceType, resourceId: reference.referenceId };
}

function isApproval(value: unknown): value is AuthorizationApproval {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'approvalId', 'principalRef', 'taskId', 'agentId', 'requestedAction', 'resource', 'requestedScope', 'reason',
    'requestedPermissions', 'createdAt', 'expiresAt', 'status', 'approverPrincipalRef', 'decisionTimestamp'
  ]) || !isIdentifier(value.approvalId) || !isIdentifier(value.principalRef)
    || (value.taskId !== undefined && !isIdentifier(value.taskId))
    || (value.agentId !== undefined && !isIdentifier(value.agentId))
    || (value.requestedScope !== undefined && !isOneOf(value.requestedScope, AUTHORIZATION_SCOPES))
    || !isOneOf(value.requestedAction, AUTHORIZATION_ACTIONS)
    || typeof value.reason !== 'string' || value.reason.trim().length < 1 || value.reason.length > 500
    || !Array.isArray(value.requestedPermissions) || value.requestedPermissions.length === 0
    || value.requestedPermissions.length > MAX_AGENT_PERMISSIONS
    || !value.requestedPermissions.every(isIdentifier)
    || new Set(value.requestedPermissions).size !== value.requestedPermissions.length
    || !isIsoDate(value.createdAt) || !isIsoDate(value.expiresAt)
    || Date.parse(value.expiresAt) <= Date.parse(value.createdAt)
    || !isOneOf(value.status, ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED'])) return false;
  const resourceRef = value.resource;
  if (!isResourceReference(resourceRef)) return false;
  const permissionsMatchRequest = value.requestedPermissions.every((permissionId) => {
    const definition = AUTHORIZATION_PERMISSION_DEFINITIONS.find((item) => item.permissionId === permissionId);
    return definition !== undefined
      && definition.resourceType === resourceRef.resourceType
      && definition.action === value.requestedAction;
  });
  if (!permissionsMatchRequest) return false;
  if (value.status === 'APPROVED' || value.status === 'REJECTED') {
    return isIdentifier(value.approverPrincipalRef) && isIsoDate(value.decisionTimestamp);
  }
  return value.approverPrincipalRef === undefined && value.decisionTimestamp === undefined;
}

function isApprovalUse(value: unknown): value is AuthorizationApprovalUseRequest {
  return isRecord(value)
    && isOneOf(value.action, AUTHORIZATION_ACTIONS)
    && isResourceReference(value.resource)
    && Array.isArray(value.requestedPermissions)
    && value.requestedPermissions.length > 0
    && value.requestedPermissions.length <= MAX_AGENT_PERMISSIONS
    && value.requestedPermissions.every(isIdentifier)
    && new Set(value.requestedPermissions).size === value.requestedPermissions.length
    && (value.taskId === undefined || isIdentifier(value.taskId))
    && (value.requestedScope === undefined || isOneOf(value.requestedScope, AUTHORIZATION_SCOPES))
    && (value.agentId === undefined || isIdentifier(value.agentId));
}

function sameStringSet(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value) => right.includes(value));
}

function combineDecisions(
  decisions: readonly AuthorizationDecision[],
  deniedReason: AuthorizationReasonCode
): AuthorizationDecision {
  const failed = (['INDETERMINATE', 'DENY', 'REQUIRES_APPROVAL'] as const)
    .map((outcome) => decisions.find((decision) => decision.outcome === outcome))
    .find((decision) => decision !== undefined);
  const outcome = failed?.outcome ?? 'ALLOW';
  const reasonCode = failed?.reasonCodes[0] ?? (decisions.length ? 'ALLOWED' : deniedReason);
  const expiryValues = decisions.map((decision) => decision.expiresAt).filter((value): value is string => value !== undefined);
  return {
    contractVersion: AUTHORIZATION_CONTRACT_VERSION,
    decisionId: randomUUID(),
    allowed: outcome === 'ALLOW',
    outcome,
    principalRef: decisions.find((decision) => decision.principalRef !== null)?.principalRef ?? null,
    action: decisions[0]?.action ?? 'UNKNOWN',
    resource: decisions[0]?.resource ?? null,
    policyReferences: [...new Set(decisions.flatMap((decision) => decision.policyReferences))].sort(),
    reasonCodes: [reasonCode],
    evaluatedAt: decisions[0]?.evaluatedAt ?? new Date().toISOString(),
    ...(expiryValues.length ? { expiresAt: expiryValues.sort()[0] } : {}),
    approvalRequired: outcome === 'REQUIRES_APPROVAL'
  };
}

function isNonEmptyArray<T extends string>(value: unknown, allowed: readonly T[]): value is T[] {
  return Array.isArray(value) && value.length > 0 && value.every((item) => isOneOf(item, allowed));
}

function isUniqueNonEmptyArray<T extends string>(value: unknown, allowed: readonly T[]): value is T[] {
  return isNonEmptyArray(value, allowed)
    && value.length <= allowed.length
    && new Set(value).size === value.length;
}

function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && IDENTIFIER.test(value);
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

export function parseAuthorizationPolicy(value: unknown): AuthorizationPolicy {
  if (!isPolicy(value)) throw new Error('Authorization policy is invalid.');
  return structuredClone(value);
}

export function parseAuthorizationGrant(value: unknown): AuthorizationGrant {
  if (!isGrant(value)) throw new Error('Authorization grant is invalid.');
  return structuredClone(value);
}
