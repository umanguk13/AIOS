# Migrations

## Why migrations

The project uses Sequelize migrations for schema evolution. This is preferable to `sync()` because it makes schema changes explicit, versioned, and safer in production.

## Initial migration pattern

The repository contains a database folder ready for migration files and scripts. Future migration files should be named with a timestamp or sequence to preserve ordering.

## Example commands

```bash
npx sequelize-cli db:migrate
npx sequelize-cli db:migrate:undo
```

## Tactical guidance

- Keep migrations reversible where possible.
- Add indexes based on the dominant read/write patterns.
- Avoid broad schema rewrites in a single migration.

## Agent execution foundation

`20261116000001-agent-execution.ts` depends on the core `users` table and the
trusted authorization migration. It creates execution, step, event, and
approval-link tables with lifecycle checks, owner/idempotency uniqueness,
bounded-value constraints, foreign keys, and supporting indexes. Its `down`
path removes only those four tables in reverse dependency order; it does not
undo trusted authorization.

The PROMPT-038 PostgreSQL integration test verifies execution migration
UP/DOWN/RE-UP inside a uniquely named schema in the isolated test database.
Do not run destructive migration checks against production.

## Agent catalog foundation

`20261117000001-agent-catalog.ts` depends on the core `users` table. It adds
catalog definitions, immutable version snapshots, capability declarations,
capability permission declarations, and append-only lifecycle events. Its
`down` path removes only the catalog's triggers, functions, and five tables;
it does not undo the core or trusted-authorization migrations.

The catalog PostgreSQL integration test creates a unique temporary schema,
verifies migration UP, schema objects and protections, DOWN without removing
the trusted-authorization table, then RE-UP before exercising the catalog.
The test drops only that generated schema in its cleanup. Do not run
destructive migration checks against production.

## Multi-agent execution

`20261118000001-multi-agent-execution.ts` depends on the core users table,
trusted authorization, agent execution, and persistent catalog migrations. It
adds owner-scoped run and ordered step metadata plus append-only lifecycle
events, with idempotency uniqueness, state/budget checks, provenance foreign
keys, and immutable-event protection. It stores no task payload or specialist
output value. Its `down` path removes only its own event trigger/function and
three tables, in reverse dependency order.

The guarded PostgreSQL integration test applies, inspects, rolls back, and
reapplies this migration in its unique temporary schema before testing the
multi-agent lifecycle. It must target the isolated `aios_test` database; do
not run destructive migration checks against production.
