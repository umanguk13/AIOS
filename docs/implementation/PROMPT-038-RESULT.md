# PROMPT-038 — Bounded Internal Agent Execution Foundation

## Final status: PARTIAL — restricted-role verification remains outstanding

The bounded execution foundation, persistence, lifecycle handling, and
PostgreSQL integration verification are implemented. The API and root
typechecks, API build, repository build, lint/build check, unit suite, focused
authorization/agent tests, and full API integration selector passed.

The database-backed tests used the explicitly gated authorized `postgres`
administrator role against the isolated `aios_test` database. The restricted
`aios` role's privileges and ability to run these migrations/tests have not
been verified. No production authorization or agent execution is enabled.

## Implementation summary

- Added versioned request, budget, state-transition, and structured error
  contracts for bounded executions and steps.
- Added an internal `AgentExecutionEngine` that validates plans, resolves
  canonical resource ownership, evaluates trusted authorization per step and
  immediately before adapter invocation, tracks bounded resource use, and
  supports approval, cancellation, idempotency, and interrupted-execution
  reconciliation.
- Added only a deterministic in-memory adapter. It accepts explicitly
  configured inputs and outcomes; it does not run shell commands, access
  external applications, modify files, or perform irreversible actions.
- Added execution, step, event, and approval-link models and the reversible
  `20261116000001-agent-execution.ts` migration. Lifecycle events are
  transactionally appended and protected from update/deletion by a database
  trigger.
- Persisted plans omit objectives and step inputs; payloads are not written to
  the execution tables. Input/output references are opaque UUIDs. A SHA-256
  fingerprint binds an idempotency key to the complete validated request,
  rejecting changed input without storing its content.
- Retained request authentication contexts only while an execution needs them,
  subject to the existing five-minute context expiry. Approval resumption
  validates the exact intended use and re-evaluates authorization before
  continuing. Interrupted work is failed rather than replayed.
- The engine is not constructed by `createApp`, has no public API route, and
  is not enabled for normal application traffic. No agent execution runtime
  was enabled.

## Database identity and migration verification

The database identity was queried before creating the test schema and again
during the PostgreSQL integration test. No credential or connection string was
printed.

| Property | Verified result |
|---|---|
| Current database | `aios_test` |
| Connected role | `postgres` |
| PostgreSQL version | 18.6, x86_64 Windows, 64-bit |
| Role attributes | `SUPERUSER`, `CREATEDB`, and `CREATEROLE` |
| Test scope | Unique schema in the isolated test database |

`ALLOW_TEST_POSTGRES_ADMIN=true` was supplied only to the integration-test
process with `NODE_ENV=test` and `RUN_DB_INTEGRATION=true`. The existing
configuration guard restricts this override to `aios_test` and `DB_USER=postgres`;
normal test configuration still requires `aios`. No `.env` file or persistent
database configuration was changed.

The execution migration completed UP, DOWN, and RE-UP in the isolated schema.
DOWN verification confirmed that `agent_executions` was absent. RE-UP
verified the owner/idempotency and execution-step uniqueness indexes,
execution event index, and approval-link index. The test exercised the
composite step foreign keys, persisted lifecycle events, and verified that
event update and delete attempts are rejected. The schema was dropped after
the test. The trusted authorization migration was also applied and removed
within that schema.

## PostgreSQL integration coverage

The full API integration selector completed with **8 passed, 0 failed,
0 skipped**. Six cases used PostgreSQL; two prompt integration cases were
non-database tests.

The new agent-execution PostgreSQL case verified:

- Execution creation, completion, retrieval, and same-request idempotent
  replay.
- Changed request content under the same owner/key is rejected as a
  conflict.
- Cross-owner conversation references are rejected.
- Approval-required execution, self-approval rejection, concurrent approval
  transitions, and authorized resumption.
- Pending approval cancellation and persisted `CANCELLED` state.
- Interrupted approval-required work is failed by startup reconciliation and
  is not re-executed.
- Event persistence, absence of input/output payload fields, and append-only
  event protection.
- Per-step output-size accounting and aggregate output-budget rejection.
- Migration UP/DOWN/RE-UP and expected rollback behavior.

The existing trusted-authorization PostgreSQL case also ran in the same full
selector, covering its policy/grant, approval, resource-ownership, audit, and
role-attribute checks. Those database-backed tests ran with the administrator
role; they do not establish that the restricted `aios` role has sufficient
but limited privileges.

The architecture documentation closure is complete:
[`docs/architecture/AGENT-EXECUTION-ENGINE.md`](../architecture/AGENT-EXECUTION-ENGINE.md)
describes the implemented boundaries, request and state contracts,
authorization, persistence, limits, and recovery behavior. The previous
PostgreSQL and regression results in this report were run under the
administrator identity described below; they are not restricted-role results.

## PROMPT-038R verification addendum

The normal test configuration currently resolves `DB_USER=postgres` from the
repository's local environment. The restricted-role test configuration
requires `DB_USER=aios`; no authorized restricted-role credential was supplied
through the active normal configuration. For PROMPT-038R, no database
connection or privilege query was made, and neither the administrator account
nor the test-only administrator override was used.

The restricted `aios` role's identity, attributes, ownership, schema/table/
sequence privileges, migration privileges, and application-operation
permissions remain **unverified**. The execution migration and full API
database integration selector were **not run under `aios`**. The historical
administrator-role migration and integration results above must not be used as
evidence of restricted-role acceptance.

The exact prerequisite to unblock this verification is an already-authorized
`aios` credential made available to the test process through an approved
runtime secret/environment mechanism, with the normal test target set to
`aios_test`. Do not place the credential in source control or use an
administrator-role fallback.

## Regression results

| Check | Passed | Failed | Skipped | Blocked |
|---|---:|---:|---:|---:|
| API typecheck | 1 | 0 | 0 | 0 |
| Root typecheck | 1 | 0 | 0 | 0 |
| API build | 1 | 0 | 0 | 0 |
| Root build | 1 | 0 | 0 | 0 |
| API unit suite | 237 | 0 | 6 | 0 |
| Focused authorization and agent tests | 25 | 0 | 0 | 0 |
| Full API integration selector | 8 | 0 | 0 | 0 |
| Repository lint/build check | 1 | 0 | 0 | 0 |

The six API unit-suite skips are database integration tests skipped
intentionally in unit mode. They were run separately in the full integration
selector; none is counted as a unit pass.

## Security findings and safeguards

- No production database was accessed and no production configuration,
  PostgreSQL authentication method, password, or database privilege was
  changed.
- The administrator-role exception is explicit, test-only, and not present in
  persistent package scripts or environment files.
- The database identity test confirmed that the connected role was a
  superuser. This is an acknowledged verification limitation, not evidence of
  restricted-role enforcement.
- No request payloads, secrets, or credentials are persisted in execution
  tables or lifecycle events. No credential values were printed or committed.
- Agent authorization remains fail-closed when a trusted agent catalog or
  required policy/grant is unavailable.
- No public authorization API, agent-management UI, agent-to-agent execution,
  external tool adapter, production agent runtime, PROMPT-038+ feature, or
  production authorization enablement was added.

## Files changed

- `services/api/src/services/agents/agent.contract.ts`
- `services/api/src/services/agents/agent.contract.test.ts`
- `services/api/src/services/authorization/authentication-context.registry.ts`
- `services/api/src/services/authorization/authentication-context.registry.test.ts`
- `services/api/src/services/authorization/trusted-authorization.composition.ts`
- `services/api/src/services/agent-execution/agent-execution.contract.ts`
- `services/api/src/services/agent-execution/agent-execution.contract.test.ts`
- `services/api/src/services/agent-execution/agent-execution.adapter.ts`
- `services/api/src/services/agent-execution/agent-execution.adapter.test.ts`
- `services/api/src/services/agent-execution/agent-execution.engine.ts`
- `services/api/src/services/agent-execution/agent-execution.postgres.integration.test.ts`
- `services/api/src/database/models/agent-execution.model.ts`
- `services/api/src/database/models/agent-execution-step.model.ts`
- `services/api/src/database/models/agent-execution-event.model.ts`
- `services/api/src/database/models/agent-execution-approval.model.ts`
- `services/api/src/database/models/index.ts`
- `services/api/src/database/migrations/20261116000001-agent-execution.ts`
- `docs/architecture/AGENT-EXECUTION-ENGINE.md`
- `docs/architecture/AGENT-ARCHITECTURE.md`
- `docs/architecture/AUTHORIZATION-AND-POLICY-ENGINE.md`
- `docs/database/DATABASE-ARCHITECTURE.md`
- `docs/database/MIGRATIONS.md`
- `docs/development/CONFIGURATION.md`
- `docs/implementation/PROMPT-038-RESULT.md`

## Remaining work

1. Verify the isolated test database using authorized restricted `aios`
   credentials and confirm the role has only the required privileges.
2. Re-run the migration lifecycle and full database integration suite under
   `aios`; do not infer restricted-role acceptance from this administrator
   run.
3. Keep the engine unwired and disabled until production identity, trusted
   agent-catalog provisioning, approved adapters, and deployment controls are
   separately reviewed.

No PROMPT-038 follow-on milestone was started. Stop gate reached; awaiting
explicit review.
