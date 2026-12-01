# Repository Structure

## Overview

The repository follows a modular monorepo layout intended to separate the user experience, the application gateway, shared packages, and the AI/ML service while keeping the codebase easy to navigate.

## Root directories

### `apps/`

Contains application frontends and clients. The initial structure includes:

- `apps/web` for the Angular frontend shell and UI implementation.
- `apps/desktop` for future desktop client capabilities.

### `services/`

Contains the runtime service boundaries.

- `services/api` hosts the Node.js/TypeScript API gateway.
- `services/ai-engine` hosts the Python/FastAPI AI and ML service.

### `packages/`

Reusable shared TypeScript libraries with clear boundaries.

- `packages/shared-types` contains normalized contracts used across apps and services.
- `packages/config` contains typed configuration for the project.

### `database/`

Reserved for PostgreSQL Sequelize migrations, seeders, and database utilities.

### `docs/`

Project documentation for product, architecture, infrastructure, and decisions.

### `infrastructure/`

Deployment and environment bootstrap scripts, including Docker configuration.

### `tests/`

Shared smoke and integration test coverage.

## Why this structure

This structure keeps frontend, API, and AI workloads separate while allowing code sharing where it is genuinely reusable. It also creates room for future modular deployment without introducing premature microservice complexity.
