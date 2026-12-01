# Database Architecture

## Summary

This project uses PostgreSQL as the system of record and Sequelize as the ORM and migration layer. The database schema will support core platform concepts such as users, projects, conversations, messages, memory, tasks, and audit logs.

## Design principles

- Use Sequelize migrations instead of auto-sync in production.
- Keep the schema explicit and auditable.
- Support relational identity for user/project/conversation/task flows.
- Use UUIDs where practical for distributed-safe identity.

## PostgreSQL + Sequelize foundation

The repository now uses PostgreSQL as the relational store and Sequelize as the runtime ORM in the API service. The database layer is centralized under `services/api/src/database` and exposes a single shared Sequelize instance, environment-aware configuration, migration support, and a reusable health check.

### Configuration

Database configuration is driven by environment variables:

- `DB_HOST`
- `DB_PORT`
- `DB_NAME`
- `DB_TEST_NAME`
- `DB_USER`
- `DB_PASSWORD`
- `DB_SSL`
- `DB_POOL_MIN`
- `DB_POOL_MAX`
- `DB_POOL_ACQUIRE`
- `DB_POOL_IDLE`
- `DB_LOGGING`

The shared config package also preserves the existing `DATABASE_URL` convention for compatibility. Local development values are defined in `.env.example` and remain outside version control.

### Initialization and lifecycle

The API initializes the database once at startup and reuses the same Sequelize instance for the process lifetime. Graceful shutdown binds to `SIGINT` and `SIGTERM` so the database connection is closed cleanly before exit.

### Migrations

Migrations live under `services/api/src/database/migrations` and are executed with the Sequelize CLI using the TypeScript config wrapper. This avoids `sequelize.sync()` in production and keeps schema evolution versioned and reviewable.

Typical commands:

```bash
npm run db:migrate
npm run db:migrate:status
npm run db:migrate:undo
npm run db:migrate:undo:all
npm run db:reset
```

The `20261115000001-trusted-authorization.ts` migration adds internal policy,
grant, approval, and privacy-limited authorization audit tables. Grant and
approval rows reference canonical users; approvals may reference tasks.
Authorization audit rows are immutable until their configured retention
expires. They are not exposed through public administration or query APIs.

The `20261116000001-agent-execution.ts` migration adds relational execution,
step, event, and approval-link tables. Owner/idempotency uniqueness,
state/limit checks, foreign keys, and lifecycle indexes constrain persisted
work. Plan snapshots exclude objectives and step inputs; payload references
are opaque UUIDs; only per-step output byte counts are persisted for aggregate
budget accounting. The request fingerprint is a SHA-256 digest rather than
stored content. Execution events contain fixed state/reason fields and are not
a payload or general-purpose audit log; a database trigger rejects event
updates and deletes. The internal execution engine is not wired into public
routes or enabled by application composition.

The `20261117000001-agent-catalog.ts` migration adds definitions, version
snapshots, capabilities, declared capability permissions, and append-only
lifecycle events. It enforces user-owner scope, unique agent/version and
version/capability keys, one active version per definition, bounded schema and
metadata values, and lifecycle/status checks. Triggers preserve definition
identity, published version/capability/permission content, and catalog event
immutability. The internal catalog service requires trusted authorization for
mutations; permission declarations do not create grants. The internal
invocation service binds an exact owner-scoped catalog snapshot to the
existing execution records and checks it transactionally against deactivation.
No separate invocation table or migration is needed. This path is test-only
and is not connected to public routes or a production execution runtime. See
[AGENT-CATALOG-ARCHITECTURE.md](../architecture/AGENT-CATALOG-ARCHITECTURE.md)
and
[AGENT-INVOCATION-ARCHITECTURE.md](../architecture/AGENT-INVOCATION-ARCHITECTURE.md).

The `20261118000001-multi-agent-execution.ts` migration adds owner-scoped
multi-agent run, ordered step, and immutable lifecycle-event tables. Unique
owner/idempotency and per-run step indexes, lifecycle and budget checks,
foreign keys, and an event immutability trigger constrain the parent-run
metadata. The records retain exact catalog bindings, dependency identifiers,
invocation and authorization references, byte counts, fixed lifecycle/error
codes, budgets, and timestamps; request fingerprints are SHA-256 digests.
Task payloads and specialist output values are not persisted. The migration
depends on the user, authorization, catalog, and single-agent execution
tables. Its `down` path removes only the multi-agent tables and event trigger
function. The internal sequential executor is not wired into public routes or
production application composition. See
[MULTI-AGENT-EXECUTION-ARCHITECTURE.md](../architecture/MULTI-AGENT-EXECUTION-ARCHITECTURE.md).

### Transactions

Application services can use the shared sequelize instance with the standard Sequelize transaction pattern:

```ts
await sequelize.transaction(async (transaction) => {
	// transactional work
});
```

### Health checking

Database health is provided through `checkDatabaseHealth()`. It classifies the connection state into healthy, unavailable, authentication failure, or configuration failure without returning secrets or raw credentials.

### Testing

The test database is isolated with the `test` environment and defaults to `aios_test`, independently of `DB_NAME`. Set `DB_TEST_NAME` explicitly when a different isolated database is required. Automated integration validation uses a real PostgreSQL instance instead of mocked database behavior.

## Core schema

The first application migration is `20260929000001-core-schema.ts`. It creates `users`, `projects`, `conversations`, `messages`, and `tasks` after the foundation smoke-test migration.

```mermaid
erDiagram
	USERS ||--o{ PROJECTS : owns
	USERS ||--o{ CONVERSATIONS : starts
	USERS ||--o{ MESSAGES : authors
	USERS ||--o{ TASKS : creates
	PROJECTS ||--o{ CONVERSATIONS : contains
	PROJECTS ||--o{ TASKS : contains
	CONVERSATIONS ||--o{ MESSAGES : contains
	CONVERSATIONS ||--o{ TASKS : relates
```

All five entities use UUID primary keys generated by Sequelize at the application boundary. The migration intentionally does not require a PostgreSQL UUID extension. Timestamps use PostgreSQL timestamp values through Sequelize `DATE` and are written as UTC instants by the Node runtime.

### Relationships and referential actions

- `projects.owner_id` references `users.id` with `RESTRICT` on delete.
- `conversations.user_id` references `users.id` with `RESTRICT`; `project_id` references `projects.id` with `SET NULL`.
- `messages.conversation_id` references `conversations.id` with `RESTRICT`; nullable `user_id` references `users.id` with `SET NULL` for system/assistant messages and history preservation.
- `tasks.user_id` references `users.id` with `RESTRICT`; nullable project and conversation references use `SET NULL`.
- Updates to referenced UUIDs use `CASCADE`.

Important records are therefore preserved rather than silently deleted through cascading business data.

### Status and flexible fields

Status and role values are stored as bounded strings with database `CHECK` constraints, avoiding PostgreSQL enum migration overhead while leaving room for future states. `messages.metadata`, `tasks.input`, and `tasks.output` use JSONB for provider/tool/execution payloads; routinely queried identity and relationship fields remain relational columns.

User email is normalized to lowercase and trimmed in the model hook. PostgreSQL enforces case-insensitive uniqueness with the `users_email_lower_unique` functional unique index.

### Core indexes

| Table | Index | Purpose |
| --- | --- | --- |
| users | `users_email_lower_unique` on `LOWER(email)` | Case-insensitive user lookup and duplicate prevention. |
| projects | `projects_owner_id_idx` | List projects owned by a user. |
| projects | `projects_status_idx` | Filter active or archived projects. |
| conversations | `conversations_user_id_idx` | List a user’s conversations. |
| conversations | `conversations_project_id_idx` | List conversations in a project. |
| conversations | `conversations_created_at_idx` | Sort or filter recent conversations. |
| messages | `messages_conversation_created_id_idx` on `(conversation_id, created_at, id)` | Deterministic chronological message history, including timestamp ties. |
| messages | `messages_user_id_idx` | Find messages authored by a user. |
| tasks | `tasks_user_id_idx` | List a user’s tasks. |
| tasks | `tasks_project_id_idx` | List project tasks. |
| tasks | `tasks_conversation_id_idx` | List conversation tasks. |
| tasks | `tasks_status_idx` | Filter work by execution status. |
| tasks | `tasks_created_at_idx` | Retrieve recent tasks. |

The migration `down` path removes these indexes and constraints before dropping tables in reverse dependency order.

### PROMPT-007R runtime verification

Static schema verification passes for model registration, associations, migration exports, typecheck, lint, and automated tests. Live PostgreSQL verification remains blocked on the current host: Docker, Docker Compose, `psql`, and `pg_isready` are unavailable, and the configured migration-status command cannot authenticate to a PostgreSQL endpoint. Migration UP/DOWN, catalog inspection, CRUD, referential-integrity, JSONB, timestamp, and transaction checks must be run against an authenticated isolated database before this schema is approved for the next prompt.

## Backend integration

The API backend uses the shared Sequelize instance during startup and exposes database readiness through `GET /health/ready`. It does not run migrations or synchronize models automatically. Database errors are translated at the HTTP boundary into stable application error codes without returning SQL or credentials.

## Initial data model focus

- users
- projects
- conversations
- messages
- tasks
- task_steps
- memories
- system_settings
- audit_logs

This creates the minimum foundation for AI assistant workflows without overbuilding the schema too early.
