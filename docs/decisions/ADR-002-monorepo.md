# ADR-002: Monorepo Structure

- Status: Accepted
- Date: 2026-09-28

## Context

The platform spans Angular, Node.js, Python AI services, and shared configuration. A single repository is required to keep orchestration and delivery manageable while still preserving service boundaries.

## Decision

We will use a workspace-based monorepo with clear root folders for app, service, package, and infrastructure concerns. The Node workspace is kept separate from the Python AI service in its own service folder.

## Consequences

### Positive
- Shared libraries and config are easier to manage.
- Frontend, API, and AI service boundaries remain visible.
- Early architecture still supports future deployment modularity.

### Negative
- Tooling can be slightly more complex than a single app repository.
- New contributors must understand the repo layout.
