# AIOS

AIOS is a hybrid AI assistant platform designed for technical users. It combines a modern web application, a Node.js API boundary, a Python AI service, and a product architecture intended to support future agentic execution, memory, and machine learning workflows.

## Repository layout

- `apps/web` — Angular frontend shell and UI workspace.
- `apps/desktop` — future desktop experience and automation clients.
- `services/api` — Node.js/TypeScript API gateway.
- `services/ai-engine` — Python/FastAPI AI and ML service.
- `packages/*` — shared TypeScript libraries and configuration.
- `database/` — Sequelize models, migrations, and scripts.
- `docs/` — product, architecture, database, and security documentation.
- `infrastructure/` — Docker and infrastructure bootstrapping.
- `tests/` — cross-cutting integration and end-to-end tests.

## Quick start

For the verified Windows development preview, see the
[Phase 1 execution report](docs/implementation/AIOS-PHASE-1-EXECUTION-RESULT.md).
It includes the three service commands, Chrome journey results, screenshots
and the distinction between guest-mode functionality and protected operations.
The local preview is not a production release.

1. Copy `.env.example` to `.env` and adjust values.
2. Start local infrastructure with Docker Compose.
3. Install workspace dependencies with npm install.
4. Run the API and Python service from their respective package scripts.

## Product principle

This project is not a simple chatbot. It is a foundation for a personal AI operating system that supports conversation, memory, orchestration, AI/ML, RAG, tools, and future controlled automation.
