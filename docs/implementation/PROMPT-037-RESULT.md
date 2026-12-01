# PROMPT-037 — Trusted Authorization Composition and Persistence

## Status

Implementation is complete. The original restricted-role PostgreSQL
verification was blocked; a later V2 follow-up verified migrations and all
five database-backed integration cases on the isolated `aios_test` database
using the explicitly authorized `postgres` role. Current status is **PASS
WITH SECURITY FOLLOW-UP**: verification as the restricted `aios` role remains
outstanding. No production-readiness claim is made. Authentication still
rejects by default in production, no default policy or grant is installed,
authorization is not wired into existing API routes, and no agent execution
runtime is enabled.

## Implementation

- Added a server-generated, short-lived authentication context registry. The
  authentication middleware populates it only after the injected
  `AuthenticationService` returns an identity, and removes the reference when
  the response closes.
- Composed one `AuthorizationService` evaluator with asynchronous trusted
  principal/resource resolution and PostgreSQL policy/grant snapshots. The
  principal resolver requires an active canonical user row. Resource ownership
  is read from conversations, tasks, ready knowledge documents, and stored
  approvals. Unsupported resources fail closed; an agent catalog is optional
  and must be trusted.
- Added PostgreSQL models and the reversible
  `20261115000001-trusted-authorization.ts` migration for policies, grants,
  approvals, and audit events. Grants store actor, expiry, and revocation
  metadata; duplicate active grant bindings are constrained.
- Added bounded, internal policy/grant mutation methods, approval creation,
  validation, expiry, and row-locked state transitions. Approval operations
  re-evaluate the approver against current policy/grant state; self-approval is
  rejected.
- Audit stores only fixed references and reason codes. Database triggers
  reject updates and prevent deletion until configured expiry. Retention uses
  `AUTHORIZATION_AUDIT_RETENTION_DAYS` (default 365, maximum 3650), with bounded
  pruning operations.
- Added an asynchronous agent authorization adapter while preserving the
  existing synchronous PROMPT-035 contracts. The app exposes the composition
  internally but does not connect it to public routes or execution.
- Updated authorization/agent/database/configuration documentation and
  `.env.example`.

## Changed files

- `services/api/src/services/authorization/authentication-context.registry.ts`
- `services/api/src/services/authorization/trusted-authorization.composition.ts`
- `services/api/src/services/authorization/authorization.agent.ts`
- `services/api/src/services/authorization/authorization.service.ts`
- `services/api/src/middleware/authentication.middleware.ts`
- `services/api/src/types/request-context.ts`
- `services/api/src/config/env.ts`
- `services/api/src/app.ts`
- `services/api/src/database/models/authorization-{policy,grant,approval,audit}.model.ts`
- `services/api/src/database/models/index.ts`
- `services/api/src/database/migrations/20261115000001-trusted-authorization.ts`
- `services/api/src/services/authorization/{authentication-context.registry.test.ts,authorization.agent.async.test.ts,trusted-authorization.postgres.integration.test.ts}`
- `services/api/src/services/authorization/authorization.service.test.ts`
- `services/api/src/config/env.test.ts`
- `.env.example`
- `docs/architecture/AUTHORIZATION-AND-POLICY-ENGINE.md`
- `docs/architecture/AGENT-ARCHITECTURE.md`
- `docs/database/DATABASE-ARCHITECTURE.md`
- `docs/development/CONFIGURATION.md`
- `docs/implementation/PROMPT-037-RESULT.md`

## Initial V1 verification (restricted role)

- `npm --workspace @aios/api run typecheck` — passed.
- `npm run typecheck` — passed.
- `npm --workspace @aios/api run test:unit` — **232 total; 227 passed, 5 skipped, 0 failed**. Database integration tests were skipped in unit mode.
- `npm run lint` — passed; the repository lint script builds the Angular web app.
- `npm --workspace @aios/api run test:integration` — **blocked**. PostgreSQL authentication failed before test bodies ran (`client password must be a string`); 5 database-backed tests could not execute and 2 non-database tests passed.

At that point, the PostgreSQL integration checks had not run because valid
restricted-role credentials were unavailable. See the V2 follow-up below for
the subsequent isolated-database verification using the authorized
administrator-role exception.

## Remaining boundaries

- Configure and verify a production `AuthenticationService` before use.
- Verify database access and required privileges using the restricted `aios`
  role; the V2 administrator-role run does not establish restricted-role
  behavior.
- Install policies and grants only through a trusted internal process.
- Schedule expired-approval processing and audit retention pruning.
- Add canonical resource resolvers before using unsupported resource types.
- Wire authorization into a route or execution path only with trusted context
  propagation and immediate re-evaluation before side effects.

PROMPT-027R remains parked. No agent runtime, public authorization API, or
PROMPT-038 work was added.

## PROMPT-037R verification follow-up (2026-11-16)

The original PostgreSQL blocker was reported as `client password must be a
string`. The API workspace scripts ran with `services/api` as their working
directory, while the repository `.env` is at the workspace root. Without an
explicit dotenv path, the root file was not loaded. The database config also
silently replaced an absent `DB_PASSWORD` with an empty string instead of
rejecting incomplete credentials. The root file's `DB_PASSWORD` was present,
but that variable was absent from the process environment during the check. A
direct pre-fix configuration check also confirmed that required database
settings were unavailable to the test process.

The missing dotenv path explains why credentials were unavailable to the test
process, but it does not reproduce the exact driver wording: the inspected
configuration's empty-string fallback is still a string, and the PostgreSQL
driver distinguishes an empty password from a non-string password. The exact
source of that original runtime value therefore remains unverified.

The configuration repair:

- Sets `DOTENV_CONFIG_PATH` to the root `.env` in API runtime and test
  commands, including the test-only `db:test` migration command. Existing
  process environment values retain precedence over dotenv. Development
  migration/reset commands were not changed or run.
- Requires non-empty `DB_NAME`, `DB_USER`, and `DB_PASSWORD`, and an explicit
  test database name distinct from `DB_NAME`. Test configuration rejects a
  role other than `aios`; there is no password or `postgres` fallback.
- Keeps TLS certificate verification enabled when `DB_SSL=true`.
- Updates `.env.example` and configuration documentation to use the restricted
  `aios` role and describe the actual `DB_*` Sequelize configuration.

The root environment contains a password and distinct database names, but its
configured `DB_USER` does not match `aios`. No connection was attempted: the
authorized restricted test-role credential is unavailable. Accordingly, the
database identity, live role privileges, migration behavior, and PostgreSQL
authorization scenarios remain unverified. No migration was run.

Regression checks after this configuration repair:

- API typecheck and root typecheck/build passed.
- API unit suite: 233 total, 228 passed, 0 failed, 5 skipped. The five skipped
  tests are the database integration cases; the unit suite ran with database
  integration explicitly disabled and inert test-only Sequelize construction
  settings.
- Focused authorization unit tests: 8 passed, 0 failed, 0 skipped.
- Non-database prompt integration tests: 2 passed, 0 failed, 0 skipped.
- Repository lint/build check passed.

See [PROMPT-037R-RESULT.md](./PROMPT-037R-RESULT.md) for the full blocked
V1 verification record. See
[PROMPT-037R-V2-RESULT.md](./PROMPT-037R-V2-RESULT.md) for the current
administrator-role verification results and remaining security follow-up.

## PROMPT-037R-V2 verification follow-up (2026-11-16)

The root `.env` was loaded through the explicit API-workspace
`DOTENV_CONFIG_PATH`. The existing test database target was verified as
`aios_test`; the connected role was `postgres`. The server reported PostgreSQL
18.6 on 64-bit Windows. The database owner was `aios`; the connected role had
`SUPERUSER`, `CREATEDB`, and `CREATEROLE` attributes. No credentials were
printed or recorded.

The administrator-role exception was enabled only for commands with
`NODE_ENV=test`, `RUN_DB_INTEGRATION=true`,
`ALLOW_TEST_POSTGRES_ADMIN=true`, `DB_USER=postgres`, and
`DB_TEST_NAME=aios_test`. The exception is disabled by default, rejects
production, and does not change the normal test-mode requirement for `aios`.
No production database was accessed and no database privileges were changed.

The authorization migration completed UP, DOWN, and RE-UP on `aios_test`.
UP/RE-UP produced four authorization tables and eleven indexes; DOWN removed
the authorization objects while leaving the core schema intact. Final
read-only verification confirmed the migration record and authorization
tables are present, with no leftover temporary authorization schemas. The
audit timestamp default was corrected to `CURRENT_TIMESTAMP` after the first
integration run exposed a missing database default.

All five PostgreSQL-backed cases passed: database identity/readiness, trusted
authorization, conversations, knowledge, and memories. The complete API
integration selector passed **7/7** (five database-backed and two
non-database prompt cases). Final regressions passed: API typecheck, root
typecheck/build, repository lint/build, and the focused authorization unit
tests (**8/8**). The API unit suite reported **234 total; 229 passed, 0 failed,
5 skipped**; those skips were the database-backed tests in unit mode, which
ran with `RUN_DB_INTEGRATION=false`.

This is **PASS WITH SECURITY FOLLOW-UP**, not restricted-role acceptance. The
tests ran as a superuser, so the `aios` role's actual privileges and ability to
perform the required operations remain unverified. See
[PROMPT-037R-V2-RESULT.md](./PROMPT-037R-V2-RESULT.md) for per-case results,
safeguards, changed files, and remaining requirements. No agent execution was
enabled, and no PROMPT-038 work was started.
