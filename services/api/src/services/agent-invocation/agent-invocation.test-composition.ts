import type { ModelRegistry } from '../../database/models/index.js';
import type { Logger } from '../../logging/logger.js';
import { AgentExecutionEngine } from '../agent-execution/agent-execution.engine.js';
import {
  DeterministicAgentExecutionAdapter,
  type DeterministicAdapterScenario
} from '../agent-execution/agent-execution.adapter.js';
import type { AgentRegistryLookup } from '../agents/agent.contract.js';
import { AgentCatalogService, type AgentCatalogServiceDependencies } from '../agents/agent-catalog.service.js';
import { TrustedAuthenticationContextRegistry } from '../authorization/authentication-context.registry.js';
import { createTrustedAuthorizationComposition } from '../authorization/trusted-authorization.composition.js';
import {
  AgentInvocationService,
  type AgentInvocationAdapterRegistry
} from './agent-invocation.service.js';

export interface AgentInvocationTestComposition {
  catalog: AgentCatalogService;
  authorization: ReturnType<typeof createTrustedAuthorizationComposition>;
  execution: AgentExecutionEngine;
  invocation: AgentInvocationService;
}

export function createAgentInvocationTestComposition(input: {
  models: ModelRegistry;
  authenticationContexts: TrustedAuthenticationContextRegistry;
  auditRetentionDays: number;
  logger: Logger;
  scenarios: readonly DeterministicAdapterScenario[];
}): AgentInvocationTestComposition {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('The deterministic invocation composition is test-only.');
  }
  const catalogDependencies: AgentCatalogServiceDependencies = { models: input.models };
  const catalog = new AgentCatalogService(catalogDependencies);
  const authorization = createTrustedAuthorizationComposition(
    input.models,
    input.authenticationContexts,
    input.auditRetentionDays,
    input.logger,
    catalog
  );
  catalogDependencies.authorization = authorization;

  const adapter = new DeterministicAgentExecutionAdapter(input.scenarios);
  const adapters: AgentInvocationAdapterRegistry = {
    get: (adapterType) => adapterType === 'DETERMINISTIC_TEST' ? adapter : undefined
  };
  const unavailableRegistry: AgentRegistryLookup = { get: () => undefined };
  const execution = new AgentExecutionEngine({
    models: input.models,
    agents: unavailableRegistry,
    authorization,
    authenticationContexts: input.authenticationContexts,
    logger: input.logger
  });
  return {
    catalog,
    authorization,
    execution,
    invocation: new AgentInvocationService({
      models: input.models,
      catalog,
      authorization,
      engine: execution,
      adapters
    })
  };
}
