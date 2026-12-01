import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AgentCatalogError,
  assertAgentCatalogVersionTransition
} from './agent-catalog.contract.js';

test('agent catalog lifecycle permits only explicit forward and disable/reactivate transitions', () => {
  assert.doesNotThrow(() => assertAgentCatalogVersionTransition('DRAFT', 'VALIDATING'));
  assert.doesNotThrow(() => assertAgentCatalogVersionTransition('DISABLED', 'ACTIVE'));
  assert.doesNotThrow(() => assertAgentCatalogVersionTransition('DEPRECATED', 'ARCHIVED'));
  assert.throws(() => assertAgentCatalogVersionTransition('PUBLISHED', 'DRAFT'), {
    code: 'CATALOG_INVALID_TRANSITION'
  });
  assert.throws(() => assertAgentCatalogVersionTransition('ARCHIVED', 'ACTIVE'), {
    code: 'CATALOG_INVALID_TRANSITION'
  });
  assert.throws(() => assertAgentCatalogVersionTransition('ACTIVE', 'PUBLISHED'), AgentCatalogError);
});
