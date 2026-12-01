import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentActivationAuthorizer, createAgentAuthorizationAdapter } from './authorization.agent.js';
import {
  validateAgentPlan,
  validateAgentRequest,
  type AgentDefinition
} from '../agents/agent.contract.js';
import { InMemoryAgentRegistry } from '../agents/agent.registry.js';
import {
  AUTHORIZATION_PERMISSION_DEFINITIONS,
  AuthorizationService,
  type AuthorizationAuditRecord,
  type AuthorizationDecisionRequest,
  type AuthorizationGrant,
  type AuthorizationPolicy,
  type AuthorizationPrincipal,
  type AuthorizationResource,
  type AuthorizationServiceDependencies
} from './authorization.service.js';

const now = Date.parse('2026-11-15T00:00:00.000Z');
const principal: AuthorizationPrincipal = {
  contractVersion: '1.0',
  principalId: 'user-1',
  principalType: 'USER',
  authenticatedIdentityRef: 'identity-1',
  applicationScope: 'aios-personal',
  tenantRef: 'tenant-1',
  authenticationContextRef: 'trusted-context-1'
};
const resource: AuthorizationResource = {
  contractVersion: '1.0',
  resourceType: 'CONVERSATION',
  resourceId: 'conversation-1',
  ownerPrincipalId: 'user-1',
  applicationScope: 'aios-personal',
  tenantRef: 'tenant-1',
  sensitivity: 'PERSONAL'
};

function policy(
  permissionId: string,
  resourceType: AuthorizationPolicy['resourceTypes'][number],
  action: AuthorizationPolicy['actions'][number],
  overrides: Partial<AuthorizationPolicy> = {}
): AuthorizationPolicy {
  return {
    policyId: `policy-${permissionId.replaceAll('.', '-')}`,
    version: '1',
    status: 'ACTIVE',
    effect: 'ALLOW',
    principalTypes: ['USER'],
    resourceTypes: [resourceType],
    actions: [action],
    permissionIds: [permissionId],
    scope: 'SELF',
    conditions: [],
    priority: 10,
    ...overrides
  };
}

function grant(
  permissionId: string,
  resourceType: AuthorizationGrant['resourceType'],
  action: AuthorizationGrant['action'],
  overrides: Partial<AuthorizationGrant> = {}
): AuthorizationGrant {
  return {
    grantId: `grant-${permissionId.replaceAll('.', '-')}`,
    principalId: principal.principalId,
    permissionId,
    resourceType,
    action,
    scope: 'SELF',
    expiresAt: '2027-01-01T00:00:00.000Z',
    ...overrides
  };
}

function setup(options: {
  principals?: readonly AuthorizationPrincipal[];
  resources?: readonly AuthorizationResource[];
  policies?: readonly AuthorizationPolicy[];
  grants?: readonly AuthorizationGrant[];
  overrides?: Partial<AuthorizationServiceDependencies>;
  auditFailure?: boolean;
} = {}): { service: AuthorizationService; audit: AuthorizationAuditRecord[] } {
  const audit: AuthorizationAuditRecord[] = [];
  const principals = options.principals ?? [principal];
  const resources = options.resources ?? [resource];
  const dependencies: AuthorizationServiceDependencies = {
    principals: { resolve: (ref) => principals.find((item) => item.authenticationContextRef === ref) ?? null },
    resources: {
      resolve: (ref) => resources.find((item) => item.resourceType === ref.resourceType && item.resourceId === ref.resourceId) ?? null
    },
    policies: { getPolicies: () => options.policies ?? [policy('conversation.read', 'CONVERSATION', 'READ')] },
    grants: { getGrants: () => options.grants ?? [grant('conversation.read', 'CONVERSATION', 'READ')] },
    audit: {
      record: (record) => {
        if (options.auditFailure) throw new Error('audit secret');
        audit.push(record);
      }
    },
    now: () => now,
    ...options.overrides
  };
  return { service: new AuthorizationService(dependencies), audit };
}

function readRequest(overrides: Partial<{
  authenticationContextRef: string;
  resource: { resourceType: string; resourceId: string };
  action: string;
  permissionId: string;
  correlationRef: string;
  agentId: string;
}> = {}): AuthorizationDecisionRequest {
  return {
    authenticationContextRef: 'trusted-context-1',
    resource: { resourceType: 'CONVERSATION', resourceId: 'conversation-1' },
    action: 'READ',
    permissionId: 'conversation.read',
    correlationRef: 'request-1',
    ...overrides
  } as unknown as AuthorizationDecisionRequest;
}

test('authorization requires a trusted principal, matching owner, policy and unexpired grant', () => {
  const { service, audit } = setup();
  const decision = service.evaluate(readRequest());
  assert.equal(decision.allowed, true);
  assert.equal(decision.outcome, 'ALLOW');
  assert.deepEqual(decision.policyReferences, ['policy-conversation-read']);
  assert.equal(decision.expiresAt, '2027-01-01T00:00:00.000Z');
  assert.equal(audit.length, 1);
  assert.deepEqual(Object.keys(audit[0]).sort(), [
    'action', 'correlationRef', 'decisionId', 'outcome', 'policyReferences', 'principalRef',
    'reasonCodes', 'resource', 'timestamp'
  ]);
  assert.equal(JSON.stringify(audit[0]).includes('private prompt'), false);

  const missingIdentity = service.evaluate(readRequest({ authenticationContextRef: 'caller-user-1' }));
  assert.equal(missingIdentity.outcome, 'INDETERMINATE');
  assert.equal(missingIdentity.allowed, false);
  const invalidPrincipal = setup({
    overrides: {
      principals: {
        resolve: () => ({ ...principal, principalType: 'HUMAN' as never })
      }
    }
  }).service.evaluate(readRequest());
  assert.equal(invalidPrincipal.outcome, 'INDETERMINATE');

  const agentPrincipal: AuthorizationPrincipal = {
    ...principal,
    principalId: 'agent-principal',
    principalType: 'AGENT',
    authenticationContextRef: 'trusted-agent-context'
  };
  const inheritedUserGrant = setup({
    principals: [agentPrincipal],
    resources: [{ ...resource, ownerPrincipalId: agentPrincipal.principalId }],
    policies: [policy('conversation.read', 'CONVERSATION', 'READ', { principalTypes: ['AGENT'] })],
    grants: [grant('conversation.read', 'CONVERSATION', 'READ')]
  }).service.evaluate(readRequest({ authenticationContextRef: 'trusted-agent-context' }));
  assert.equal(inheritedUserGrant.allowed, false);

  const wrongOwner = setup({
    resources: [{ ...resource, ownerPrincipalId: 'user-2' }]
  }).service.evaluate(readRequest());
  assert.equal(wrongOwner.allowed, false);
  assert.equal(wrongOwner.outcome, 'DENY');
  const callerClaimedOwner = setup().service.evaluate(readRequest({
    resource: {
      resourceType: 'CONVERSATION',
      resourceId: 'conversation-1',
      ownerPrincipalId: 'user-1'
    } as unknown as { resourceType: string; resourceId: string }
  }));
  assert.equal(callerClaimedOwner.allowed, false);
});

test('explicit deny overrides allow; unknown and missing permission inputs deny', () => {
  const deny = policy('conversation.read', 'CONVERSATION', 'READ', {
    policyId: 'policy-deny',
    effect: 'DENY',
    conditions: [{ type: 'OWNER_IS_PRINCIPAL' }]
  });
  const { service } = setup({
    policies: [policy('conversation.read', 'CONVERSATION', 'READ'), deny]
  });
  assert.equal(service.evaluate(readRequest()).reasonCodes[0], 'EXPLICIT_DENY');

  const noPolicy = setup({ policies: [] }).service.evaluate(readRequest());
  assert.equal(noPolicy.reasonCodes[0], 'MISSING_PERMISSION');
  const approvalRequired = setup({
    policies: [policy('conversation.read', 'CONVERSATION', 'READ', { approvalRequired: true })]
  }).service.evaluate(readRequest());
  assert.equal(approvalRequired.outcome, 'REQUIRES_APPROVAL');
  assert.equal(approvalRequired.allowed, false);
  assert.equal(approvalRequired.approvalRequired, true);
  const expiredGrant = setup({
    grants: [grant('conversation.read', 'CONVERSATION', 'READ', { expiresAt: '2026-11-14T00:00:00.000Z' })]
  }).service.evaluate(readRequest());
  assert.equal(expiredGrant.reasonCodes[0], 'GRANT_EXPIRED');
  const unknownPermission = setup().service.evaluate(readRequest({ permissionId: 'permission.unknown' }));
  assert.equal(unknownPermission.reasonCodes[0], 'UNKNOWN_PERMISSION');
  const unknownAction = setup().service.evaluate(readRequest({ action: 'IMPERSONATE' }));
  assert.equal(unknownAction.reasonCodes[0], 'UNKNOWN_ACTION');
  const unknownResource = setup().service.evaluate(readRequest({
    resource: { resourceType: 'NOT_A_RESOURCE', resourceId: 'conversation-1' }
  }));
  assert.equal(unknownResource.allowed, false);
  assert.equal(unknownResource.reasonCodes[0], 'UNKNOWN_RESOURCE');
});

test('scope constraints require exact resource, application, tenant or system authority', () => {
  const resourceScoped = setup({
    policies: [policy('conversation.read', 'CONVERSATION', 'READ', {
      scope: 'RESOURCE',
      resourceId: 'conversation-1'
    })],
    grants: [grant('conversation.read', 'CONVERSATION', 'READ', {
      scope: 'RESOURCE',
      resourceId: 'conversation-1'
    })]
  });
  assert.equal(resourceScoped.service.evaluate(readRequest()).allowed, true);
  assert.equal(resourceScoped.service.evaluate(readRequest({
    resource: { resourceType: 'CONVERSATION', resourceId: 'conversation-2' }
  })).allowed, false);

  const tenantPolicy = policy('conversation.read', 'CONVERSATION', 'READ', {
    scope: 'TENANT',
    tenantRef: 'tenant-1'
  });
  const tenantGrant = grant('conversation.read', 'CONVERSATION', 'READ', {
    scope: 'TENANT',
    tenantRef: 'tenant-1'
  });
  assert.equal(setup({ policies: [tenantPolicy], grants: [tenantGrant] }).service.evaluate(readRequest()).allowed, true);
  const wrongTenant = setup({
    principals: [{ ...principal, tenantRef: 'tenant-2' }],
    policies: [tenantPolicy],
    grants: [tenantGrant]
  }).service.evaluate(readRequest());
  assert.equal(wrongTenant.allowed, false);

  const applicationPolicy = policy('conversation.read', 'CONVERSATION', 'READ', {
    scope: 'APPLICATION',
    applicationScope: 'aios-personal'
  });
  const applicationGrant = grant('conversation.read', 'CONVERSATION', 'READ', {
    scope: 'APPLICATION',
    applicationScope: 'aios-personal'
  });
  assert.equal(setup({
    policies: [applicationPolicy],
    grants: [applicationGrant]
  }).service.evaluate(readRequest()).allowed, true);

  const systemPolicy = policy('conversation.read', 'CONVERSATION', 'READ', {
    scope: 'SYSTEM',
    principalTypes: ['SYSTEM']
  });
  const systemGrant = grant('conversation.read', 'CONVERSATION', 'READ', { scope: 'SYSTEM' });
  assert.equal(setup({ policies: [systemPolicy], grants: [systemGrant] }).service.evaluate(readRequest()).allowed, false);
});

test('invalid policy, missing dependencies, failures and time budget fail closed', () => {
  const invalid = {
    ...policy('conversation.read', 'CONVERSATION', 'READ'),
    conditions: [{ type: 'RUN_USER_CODE', code: 'return true' }]
  } as unknown as AuthorizationPolicy;
  const invalidPolicy = setup({ policies: [invalid] }).service.evaluate(readRequest());
  assert.equal(invalidPolicy.reasonCodes[0], 'INVALID_POLICY');
  const invalidScope = setup({
    policies: [policy('conversation.read', 'CONVERSATION', 'READ', { scope: 'GLOBAL' as never })]
  }).service.evaluate(readRequest());
  assert.equal(invalidScope.reasonCodes[0], 'INVALID_POLICY');

  const failingPolicies = setup({
    overrides: { policies: { getPolicies: () => { throw new Error('private policy detail'); } } }
  }).service.evaluate(readRequest());
  assert.equal(failingPolicies.outcome, 'INDETERMINATE');
  assert.equal(failingPolicies.reasonCodes[0], 'POLICY_EVALUATION_FAILED');

  let time = 0;
  const timedOut = setup({
    overrides: { maxEvaluationMs: 1, now: () => { time += 2; return time; } }
  }).service.evaluate(readRequest());
  assert.equal(timedOut.reasonCodes[0], 'POLICY_TIMEOUT');

  assert.throws(() => new AuthorizationService({
    principals: undefined,
    resources: { resolve: () => null },
    policies: { getPolicies: () => [] },
    grants: { getGrants: () => [] },
    audit: { record: () => undefined }
  } as unknown as AuthorizationServiceDependencies), /Authorization dependencies are required/);
});

test('authorization audit contains only fixed references and audit failure cannot allow', () => {
  const { service } = setup({ auditFailure: true });
  const result = service.evaluate(readRequest());
  assert.equal(result.outcome, 'INDETERMINATE');
  assert.equal(result.allowed, false);
  assert.deepEqual(result.reasonCodes, ['AUDIT_UNAVAILABLE']);
  assert.equal(JSON.stringify(result).includes('audit secret'), false);
});

test('agent checks use trusted context, explicit agent grants, and independent plan-step decisions', () => {
  const agent = {
    contractVersion: '1.0' as const,
    resourceType: 'AGENT' as const,
    resourceId: 'specialist-1',
    ownerPrincipalId: 'user-1',
    applicationScope: 'aios-personal',
    tenantRef: 'tenant-1',
    sensitivity: 'PERSONAL' as const
  };
  const file = {
    contractVersion: '1.0' as const,
    resourceType: 'FILE' as const,
    resourceId: 'file-1',
    ownerPrincipalId: 'user-1',
    applicationScope: 'aios-personal',
    tenantRef: 'tenant-1',
    sensitivity: 'PERSONAL' as const
  };
  const policies = [
    policy('agent.execute', 'AGENT', 'EXECUTE'),
    policy('files.read', 'FILE', 'READ')
  ];
  const grants = [
    grant('agent.execute', 'AGENT', 'EXECUTE', { agentId: 'specialist-1' }),
    grant('files.read', 'FILE', 'READ', { agentId: 'specialist-1' })
  ];
  const { service } = setup({ resources: [agent, file], policies, grants });
  const adapter = createAgentAuthorizationAdapter(service, () => 'trusted-context-1');
  assert.equal(adapter.authorize('specialist-1', ['files.read'], 'caller-controlled-context', [
    { type: 'FILE', referenceId: 'file-1' }
  ]), true);

  const supervisorOnlyGrant = setup({
    resources: [agent, { ...agent, resourceId: 'specialist-2' }, file],
    policies,
    grants: [
      ...grants,
      grant('agent.execute', 'AGENT', 'EXECUTE', { grantId: 'supervisor-exec', agentId: 'supervisor-1' })
    ]
  }).service.evaluateAgentPlan({
    authenticationContextRef: 'trusted-context-1',
    correlationRef: 'plan-1',
    steps: [
      {
        agentId: 'specialist-1', requiredPermissions: [], resourceReferences: [],
        authenticationContextRef: 'caller-context', correlationRef: 'caller-correlation'
      },
      {
        agentId: 'specialist-2', requiredPermissions: [], resourceReferences: [],
        authenticationContextRef: 'caller-context', correlationRef: 'caller-correlation'
      }
    ]
  });
  assert.equal(supervisorOnlyGrant.allowed, false);
  assert.equal(supervisorOnlyGrant.reasonCodes[0], 'MISSING_PERMISSION');
  assert.equal(AUTHORIZATION_PERMISSION_DEFINITIONS.some((item) => item.permissionId === 'agent.execute'), true);

  const activationDenied = service.evaluateAgentActivation('specialist-1', 'trusted-context-1');
  assert.equal(activationDenied.allowed, false);
});

test('agent registry and validators use trusted authorization context and resource ownership', () => {
  const agentResource: AuthorizationResource = {
    contractVersion: '1.0',
    resourceType: 'AGENT',
    resourceId: 'file-specialist',
    ownerPrincipalId: 'user-1',
    applicationScope: 'aios-personal',
    tenantRef: 'tenant-1',
    sensitivity: 'PERSONAL'
  };
  const fileResource: AuthorizationResource = {
    contractVersion: '1.0',
    resourceType: 'FILE',
    resourceId: 'file-1',
    ownerPrincipalId: 'user-1',
    applicationScope: 'aios-personal',
    tenantRef: 'tenant-1',
    sensitivity: 'PERSONAL'
  };
  const policies = [
    policy('agent.activate', 'AGENT', 'ADMINISTER', {
      scope: 'RESOURCE',
      resourceId: 'file-specialist'
    }),
    policy('agent.execute', 'AGENT', 'EXECUTE'),
    policy('files.read', 'FILE', 'READ')
  ];
  const grants = [
    grant('agent.activate', 'AGENT', 'ADMINISTER', {
      scope: 'RESOURCE',
      resourceId: 'file-specialist'
    }),
    grant('agent.execute', 'AGENT', 'EXECUTE', { agentId: 'file-specialist' }),
    grant('files.read', 'FILE', 'READ', { agentId: 'file-specialist' })
  ];
  const { service } = setup({ resources: [agentResource, fileResource], policies, grants });
  const registry = new InMemoryAgentRegistry(
    createAgentActivationAuthorizer(service, () => 'trusted-context-1')
  );
  const definition: AgentDefinition = {
    agentId: 'file-specialist',
    name: 'File specialist',
    description: 'Reads a requested file.',
    version: '1.0.0',
    category: 'SPECIALIST',
    status: 'ACTIVE',
    owner: { scope: 'PLATFORM' },
    supportedTaskTypes: ['TEXT_ANALYSIS'],
    supportedIntents: ['KNOWLEDGE'],
    capabilities: [{
      capabilityId: 'task.text.analysis',
      operation: 'TEXT_ANALYSIS',
      inputSchema: {
        type: 'object',
        properties: { prompt: { type: 'string', maxLength: 100 } },
        required: ['prompt'],
        additionalProperties: false
      },
      outputSchema: { type: 'object', additionalProperties: false },
      requiredPermissions: ['files.read'],
      limits: { maxInputBytes: 1_024, maxOutputBytes: 1_024, timeoutMs: 30_000 },
      contractVersion: '1.0'
    }],
    requestedPermissions: ['files.read'],
    dependencies: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  };
  registry.register(definition);

  const request = {
    requestId: 'request-1',
    agentId: 'file-specialist',
    capabilityId: 'task.text.analysis',
    contractVersion: '1.0',
    taskId: 'task-1',
    taskDescription: 'Read this file.',
    input: { prompt: 'Read file-1.' },
    contextReferences: [{ type: 'FILE', referenceId: 'file-1' }],
    deadline: new Date(Date.now() + 10_000).toISOString(),
    resourceBudgetRef: 'budget-1',
    authorizationContextRef: 'caller-claimed-context'
  };
  const authorization = createAgentAuthorizationAdapter(service, () => 'trusted-context-1');
  assert.equal(validateAgentRequest(request, registry, authorization).requestId, 'request-1');

  const plan = {
    planId: 'plan-1',
    taskId: 'task-1',
    contractVersion: '1.0',
    objective: 'Read the requested file.',
    selectedAgents: [{ agentId: 'file-specialist', version: '1.0.0' }],
    steps: [{
      stepId: 'read-file',
      agentId: 'file-specialist',
      capabilityId: 'task.text.analysis',
      dependsOn: [],
      input: { prompt: 'Read file-1.' },
      requiredPermissions: ['files.read'],
      resourceReferences: [{ type: 'FILE', referenceId: 'file-1' }]
    }],
    requiredCapabilities: ['task.text.analysis'],
    requiredPermissions: ['files.read'],
    expectedOutputs: ['File analysis.'],
    validationRequirements: ['Result matches the capability schema.'],
    status: 'VALIDATING'
  };
  assert.equal(validateAgentPlan(plan, registry, authorization, 'caller-claimed-context').status, 'READY');

  const noFileGrant = setup({
    resources: [agentResource, fileResource],
    policies,
    grants: grants.filter((item) => item.permissionId !== 'files.read')
  }).service;
  assert.throws(() => validateAgentRequest(request, registry,
    createAgentAuthorizationAdapter(noFileGrant, () => 'trusted-context-1')));
  assert.throws(() => validateAgentPlan(plan, registry,
    createAgentAuthorizationAdapter(noFileGrant, () => 'trusted-context-1'), 'caller-claimed-context'));
});

test('approval is bounded, non-self-approved, scoped, and never grants authorization', () => {
  const approvalResource: AuthorizationResource = {
    contractVersion: '1.0',
    resourceType: 'APPROVAL',
    resourceId: 'approval-1',
    ownerPrincipalId: 'user-1',
    applicationScope: 'aios-personal',
    tenantRef: 'tenant-1',
    sensitivity: 'PERSONAL'
  };
  const approver: AuthorizationPrincipal = {
    ...principal,
    principalId: 'approver-1',
    authenticatedIdentityRef: 'identity-approver',
    authenticationContextRef: 'trusted-approver-context'
  };
  const approvalPolicy = policy('approval.approve', 'APPROVAL', 'APPROVE', {
    policyId: 'approval-policy',
    scope: 'RESOURCE',
    resourceId: 'approval-1'
  });
  const approvalGrant = grant('approval.approve', 'APPROVAL', 'APPROVE', {
    grantId: 'approval-grant',
    principalId: 'approver-1',
    scope: 'RESOURCE',
    resourceId: 'approval-1'
  });
  const { service } = setup({
    principals: [principal, approver],
    resources: [resource, approvalResource],
    policies: [approvalPolicy],
    grants: [approvalGrant]
  });
  const base = {
    approvalId: 'approval-1',
    principalRef: 'user-1',
    requestedAction: 'UPDATE' as const,
    resource: { resourceType: 'FILE' as const, resourceId: 'file-1' },
    reason: 'Edit file',
    requestedPermissions: ['files.write'],
    createdAt: '2026-11-14T00:00:00.000Z',
    expiresAt: '2026-11-16T00:00:00.000Z',
    status: 'PENDING' as const
  };
  assert.deepEqual(service.validateApproval(base, 'trusted-approver-context'), {
    valid: true,
    approved: false,
    reasonCode: 'APPROVAL_INVALID'
  });
  assert.equal(service.validateApproval({
    ...base,
    status: 'APPROVED',
    approverPrincipalRef: 'approver-1',
    decisionTimestamp: '2026-11-15T00:00:00.000Z'
  }, 'trusted-approver-context').approved, true);
  const rejected = service.validateApproval({
    ...base,
    status: 'REJECTED',
    approverPrincipalRef: 'approver-1',
    decisionTimestamp: '2026-11-15T00:00:00.000Z'
  }, 'trusted-approver-context');
  assert.equal(rejected.valid, true);
  assert.equal(rejected.approved, false);
  assert.equal(service.validateApproval({
    ...base,
    status: 'APPROVED',
    approverPrincipalRef: 'another-user',
    decisionTimestamp: '2026-11-15T00:00:00.000Z'
  }, 'trusted-approver-context').reasonCode, 'APPROVER_NOT_AUTHORIZED');
  assert.equal(service.validateApproval({
    ...base,
    status: 'APPROVED',
    approverPrincipalRef: 'user-1',
    decisionTimestamp: '2026-11-15T00:00:00.000Z'
  }, 'trusted-context-1').reasonCode, 'SELF_APPROVAL_DENIED');
  assert.equal(service.validateApproval({
    ...base,
    createdAt: '2026-11-13T00:00:00.000Z',
    expiresAt: '2026-11-14T00:00:00.000Z',
    status: 'EXPIRED'
  }, 'trusted-approver-context').reasonCode, 'APPROVAL_EXPIRED');
  assert.equal(service.validateApproval({
    ...base,
    status: 'APPROVED',
    approverPrincipalRef: 'approver-1',
    decisionTimestamp: '2026-11-15T00:00:00.000Z'
  }, 'trusted-approver-context', now, {
    action: 'DELETE',
    resource: { resourceType: 'FILE', resourceId: 'file-1' },
    requestedPermissions: ['files.write']
  }).valid, false);
  assert.equal(service.validateApproval({
    ...base,
    taskId: 'task-1',
    requestedScope: 'RESOURCE'
  }, 'trusted-approver-context', now, {
    action: 'UPDATE',
    resource: { resourceType: 'FILE', resourceId: 'file-1' },
    requestedPermissions: ['files.write'],
    taskId: 'task-2',
    requestedScope: 'RESOURCE'
  }).valid, false);
});
