# PROMPT-040 — Trusted Agent Invocation and Execution Integration

## Final status: PASS — scoped internal development milestone

The persistent agent catalog is connected to the bounded execution engine
through an internal invocation service. The test-only end-to-end composition
and its PostgreSQL coverage pass. This is not a production-readiness approval:
the invocation composition is not wired into `createApp`, no public route or
production runtime is enabled, and restricted-role verification remains
outstanding.

## Implementation

- Added `AgentInvocationService`, which reuses the validated
  `AgentExecutionRequest` contract, resolves an exact owner-scoped catalog
  version/capability using trusted context, and delegates lifecycle,
  authorization, approval, budget, cancellation, and recovery behavior to the
  existing execution engine.
- Invocation requests are bound to one agent, exact version, and one
  capability. The engine rechecks the resolved catalog snapshot under the
  execution-creation transaction, serializing new invocations with catalog
  deactivation.
- Invocation history and idempotency reuse existing execution and step
  records; no invocation table or migration was added. Results contain
  execution provenance and opaque output/authorization references, not raw
  adapter output.
- The test composition is guarded by `NODE_ENV=test`, is used only by the
  catalog PostgreSQL integration test, and registers only
  `DeterministicAgentExecutionAdapter`. The invocation and engine reject
  other adapter instances on this path.
- No invocation service or test composition is wired into the application
  app or public routes.

## Database identity and scope

A read-only identity query and the integration tests confirmed this test
connection:

| Property | Verified result |
|---|---|
| Database | `aios_test` |
| Connected role | `postgres` |
| Database owner | `aios` |
| PostgreSQL version | 18.7, x86_64 Windows, 64-bit |
| Role attributes | Superuser, CREATEDB, CREATEROLE, REPLICATION, BYPASSRLS |
| Scope | Unique temporary schemas within the isolated test database |

The integration selector used the existing test-only
`ALLOW_TEST_POSTGRES_ADMIN=true` override, restricted by the configuration
guard to `NODE_ENV=test`, `RUN_DB_INTEGRATION=true`, `aios_test`, and
`DB_USER=postgres`. The role is elevated; these results do not verify least
privilege and are not restricted-`aios` results. The restricted `aios` role
was not tested.

No production database was accessed. No database owner, grant, role, or
permission was changed.

## Migration and integration results

The execution PostgreSQL test completed migration UP, DOWN, and RE-UP in its
isolated schema, then verified the execution tables, indexes, constraints,
and lifecycle event protection. The catalog PostgreSQL test completed catalog
migration UP, DOWN, and RE-UP; DOWN removed the intended catalog objects while
the trusted-authorization table remained. Test schemas are removed by test
cleanup.

The full API PostgreSQL integration selector passed: **9 passed, 0 failed,
0 skipped**. Seven database-backed cases ran; the two prompt integration
cases are non-database tests. The catalog-to-execution case exercised:

- Successful execution, exact catalog version/capability binding, persisted
  provenance, and authorization-decision references.
- Identical idempotent replay and changed-request conflict.
- Cross-owner catalog, conversation, and task rejection.
- Unknown permission and missing trusted principal rejection.
- Disabled/deprecated version rejection and no automatic grant.
- Approval-required execution, self-approval rejection, revoked-grant
  behavior, and authorized resumption.
- Cancellation, adapter failure, concurrent duplicate invocation, and the
  catalog deactivation race.

The suite also ran the execution lifecycle, authorization, conversation,
knowledge, and memory PostgreSQL integrations. These results establish test
behavior under the `postgres` role only.

The first selector launch omitted the test-only override and stopped at the
database configuration guard before connecting: seven integration modules
failed initialization and the two non-database tests passed. The selector was
then rerun with the authorized, isolated-test override described above and
completed with 9 passed and 0 failed.

## Regression results

| Check | Result |
|---|---|
| API typecheck | Passed |
| Root typecheck | Passed |
| API build | Passed |
| Root build | Passed |
| Focused agent and authorization tests | 25 passed, 0 failed |
| API unit suite | 248 total: 241 passed, 7 skipped, 0 failed |
| Full API PostgreSQL integration selector | 9 passed, 0 failed, 0 skipped |
| Repository lint/build check | Passed; the configured web lint script runs its Angular development build |

The seven unit-suite skips are intentional database integration skips in unit
mode; the PostgreSQL integration selector was run separately.

## Documentation

- Added [AGENT-INVOCATION-ARCHITECTURE.md](../architecture/AGENT-INVOCATION-ARCHITECTURE.md).
- Updated [AGENT-CATALOG-ARCHITECTURE.md](../architecture/AGENT-CATALOG-ARCHITECTURE.md),
  [AGENT-EXECUTION-ENGINE.md](../architecture/AGENT-EXECUTION-ENGINE.md),
  [AGENT-ARCHITECTURE.md](../architecture/AGENT-ARCHITECTURE.md),
  [AUTHORIZATION-AND-POLICY-ENGINE.md](../architecture/AUTHORIZATION-AND-POLICY-ENGINE.md),
  and [DATABASE-ARCHITECTURE.md](../database/DATABASE-ARCHITECTURE.md) to
  describe the internal catalog-to-engine boundary accurately.

## Remaining limitations

- The restricted `aios` role's identity, privileges, and integration behavior
  remain unverified; no administrator-role test is counted as restricted-role
  acceptance.
- There is no production invocation composition, production authentication or
  catalog provisioning process, or production adapter.
- Durable approval resumption after process restart and distributed
  concurrency coordination remain unimplemented.
- No public invocation, catalog-management, or approval route/UI exists.

## Safety confirmation

No production configuration or database permissions were changed. No
credential was added to source or documentation. No public execution route,
production agent runtime, unrestricted tool adapter, or PROMPT-041 work was
introduced.
