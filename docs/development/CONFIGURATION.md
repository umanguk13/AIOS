# Configuration

## Shared backend config

The Node.js API and the Python AI engine depend on environment variables. Configuration is centralized and validated during startup.

### Required variables

- `NODE_ENV`
- `PORT`
- `DATABASE_URL`
- `REDIS_URL`
- `AI_ENGINE_URL`
- `LOG_LEVEL`
- `JWT_SECRET`

### AI engine variables

- `PYTHON_ENV`
- `AI_ENGINE_PORT`
- `MODEL_DIRECTORY`
- `LOG_LEVEL`
- `LLM_PROVIDER`
- `EMBEDDING_PROVIDER`

## Validation behavior

The project fails fast when required variables are absent or invalid, which prevents runtime surprises.

## PostgreSQL credentials

Sequelize uses `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and `DB_SSL`; `DATABASE_URL` is not used by the API Sequelize configuration. `DB_NAME`, `DB_USER`, and a non-empty `DB_PASSWORD` must be explicitly configured. API workspace scripts load the repository-root `.env` through `DOTENV_CONFIG_PATH`; variables already present in the process environment take precedence. No PostgreSQL password is supplied by application defaults or `.env.example`. Docker Compose uses the same `DB_*` variables and refuses to start PostgreSQL when `DB_PASSWORD` is unset.

When `NODE_ENV=test`, Sequelize requires an explicit `DB_TEST_NAME` distinct from `DB_NAME` and requires `DB_USER=aios`. This prevents integration tests from falling back to another role or database. The test connection is rejected before connecting if those requirements or `DB_PASSWORD` are missing. TLS certificate verification remains enabled when `DB_SSL=true`.

`AUTHORIZATION_AUDIT_RETENTION_DAYS` bounds authorization audit retention (default `365`, maximum `3650`). Audit events are immutable during retention and may be pruned only after their stored expiry.

The internal PROMPT-038 execution foundation has no environment-variable
switch and is not wired into application routes. Its code-level hard ceilings
are 20 steps, 120 seconds, one retry per step, 32 KiB input/output, 32
execution units, and two concurrent executions per principal. A request may
select lower budgets only. Changing these limits requires a reviewed code
change; no configuration value can enable agent execution or raise the caps.

The PROMPT-039 persistent agent catalog has no enablement setting and exposes
no public API. Its only resolvable adapter is `DETERMINISTIC_TEST`; catalog
records do not provision authorization grants or enable production agent
execution. PostgreSQL migration and integration tests must use an isolated
test database. The test-only PostgreSQL administrator override is restricted
by database configuration checks to explicit integration runs against
`aios_test`; it is not a production or restricted-role verification.

## Memory limits

Memory retrieval is deterministic and PostgreSQL-backed. `MEMORY_MAX_ITEMS` bounds list and context retrieval (default `50`, hard maximum `200`). `MEMORY_MAX_VALUE_SIZE` and `MEMORY_MAX_METADATA_SIZE` bound UTF-8 JSON payload sizes (defaults `10000` bytes; hard maximum `100000` and `50000` respectively). `MEMORY_MAX_DESCRIPTION_SIZE` bounds descriptions (default `2000`, hard maximum `10000` characters). Memory CRUD does not depend on Redis, Python, or an LLM provider.
