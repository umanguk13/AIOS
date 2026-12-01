# Engineering Principles

**Document ID:** AIOS-ENG-001  
**Status:** Proposed

- Preserve the established Angular + TypeScript web client, Node.js + TypeScript API, Python + FastAPI AI engine, Sequelize, PostgreSQL, REST, and Docker baseline unless a separately approved ADR changes it.
- Do not introduce NestJS, TypeORM, Prisma, provider-specific coupling in business logic, or JSONB-based vector similarity.
- Keep HTTP validation/serialization at route boundaries and orchestration/business rules in services. Keep database access behind repositories/services and migrations.
- Prefer typed, versioned contracts, explicit runtime guards, normalized errors, and deterministic tests. Reuse existing helpers and conventions.
- Use reversible Sequelize migrations; never make runtime auto-sync the schema source of truth.
- Bound payloads, fan-out, time, retries, cost/resource use, and concurrent execution. Define cancellation and uncertainty semantics.
- Keep external provider SDKs isolated in adapters. Business/domain interfaces use normalized contracts.
- No production route or enabled runtime for a feature merely because its internal foundation exists.
- Require focused unit tests for logic, database integration tests for persistence/constraints, and explicit test results in milestone reports. Historical reports are not proof of current source/test state.
- Preserve `docs/` as the established architecture, product, API, database, and milestone documentation home; `docs/sdd/` indexes and adds the missing traceability/process layer.

**Evidence:** root and workspace package manifests; `services/api/src/`; `services/ai-engine/`; `apps/web/`; `docs/architecture/`; `docs/database/`; Sequelize migrations.
