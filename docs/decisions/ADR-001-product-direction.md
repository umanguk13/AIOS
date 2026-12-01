# ADR-001: Product Direction

- Status: Accepted
- Date: 2026-09-28

## Context

The project must become a hybrid AI assistant platform rather than a simple chat application. The system must support LLMs, memory, retrieval, orchestration, ML, and future controlled tool execution.

## Decision

We will treat the product as a personal AI operating system foundation optimized for technical users. The initial scope is intentionally limited to core conversation, provider abstraction, memory foundations, and orchestrator architecture so future AI/agent capabilities can be added cleanly.

## Consequences

### Positive
- Clear architectural boundaries are preserved.
- Future providers and models can be added without broad rewrites.
- Security and permissions can be designed before heavy automation is introduced.

### Negative
- The initial version is not a feature-rich chatbot.
- Some team members may expect faster visible user-facing functionality.

## Alternatives considered
- Building a generic chatbot only: rejected because it would force rework when agent and ML layers are needed.
- Designing a fully autonomous tool layer immediately: rejected because it is premature and unsafe.
