# ADR-006: Sequelize + PostgreSQL

- Status: Accepted
- Date: 2026-09-28

## Context

The platform requires a relational store for users, projects, conversations, memory, and tasks. PostgreSQL is the selected production database and the project explicitly does not allow TypeORM.

## Decision

We will use PostgreSQL with Sequelize for model definition, migrations, and database access in the Node.js service. This keeps the database layer explicit, production-oriented, and consistent with the technical baseline.

## Consequences

### Positive
- Strong schema control and migration support
- Familiar Node.js ecosystem fit
- Clear separation from AI processing and frontend concerns

### Negative
- Additional migration discipline is required
- Database access needs explicit environment configuration
