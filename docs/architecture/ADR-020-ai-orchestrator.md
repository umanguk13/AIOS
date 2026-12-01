# ADR-020: AI Orchestrator Foundation

- Status: Accepted
- Date: 2026-09-28

## Context

The platform needs a single coordination layer that integrates the user request, memory, retrieval, and model routing without coupling the frontend or API to any one provider or model family.

## Decision

We will introduce a foundational orchestrator that validates requests, prepares context, loads memory, decides when retrieval is relevant, routes to a provider, validates output, and evaluates memory candidates. It will not yet perform unrestricted tool execution or autonomous destructive actions.

## Consequences

### Positive
- A single place exists for request flow and observability.
- The architecture remains extensible for memory, retrieval, and future neural/tool layers.
- Provider independence is preserved.

### Negative
- The orchestrator initially remains intentionally constrained.
- More advanced intelligence and agent execution are deferred.
