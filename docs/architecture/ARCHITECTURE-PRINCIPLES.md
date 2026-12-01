# Architecture Principles

## 1. UI-API separation

The Angular frontend must not directly connect to LLM providers or business-critical infrastructure. All user-facing requests flow through the Node.js API gateway.

## 2. Provider abstraction

AI providers are isolated behind interfaces. The application should depend on normalized contracts rather than OpenAI or Gemini SDK types.

## 3. Modular domain boundaries

The system is split into clear domains: conversation, memory, knowledge, orchestrator, models, tools, and security. This preserves extensibility and reduces rework.

## 4. AI engine independence

The Python AI service owns AI/ML processing, model loading, embeddings, inference, and orchestration support. It is not a thin shell around the Node API.

## 5. Security by default

No unrestricted automation, shell, browser, or filesystem access is granted to the AI at this stage. A future permission layer and sandbox will control that capability.

## 6. Observability first

Every major request must carry a correlation ID, and orchestration should emit structured logs and explicit lifecycle events.

## 7. Data ownership clarity

PostgreSQL owns the primary relational system of record. Redis supports temporary caches and coordination. The AI layer has its own processing boundaries and should avoid direct UI coupling.

## 8. Extensibility over cleverness

The architecture should favor explicit interfaces and modular boundaries so future models, agents, and tools can be introduced without full redesign.
