# ADR-003: Service Boundaries

- Status: Accepted
- Date: 2026-09-28

## Context

The platform needs clear ownership across UI, backend, AI engine, memory, and data stores. Without this separation, provider and AI logic would quickly leak into the frontend and API layers.

## Decision

We will keep Angular as the UI boundary, Node.js API as the primary gateway, and Python as the AI/ML service boundary. PostgreSQL is used for relational persistence; Redis is used for cache and coordination; future tools and permissions stay behind a sandboxed permission layer.

## Consequences

### Positive
- Clear service ownership and scaling paths
- Easier testing and contract validation
- Stronger security posture for secrets and provider access

### Negative
- Cross-service calls require explicit contracts and request IDs
- More infrastructure to run locally during development
