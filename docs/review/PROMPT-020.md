# PROMPT-020: AI Orchestrator Foundation

- Status: Completed
- Review date: 2026-10-06

## Summary

Implemented the authenticated orchestration route and service, bounded active-memory context, and deterministic PostgreSQL end-to-end coverage using the existing conversation, prompt, LLM routing, and Sequelize boundaries.

## Evidence

The orchestration service is implemented under `services/api/src/services/orchestrator`; its API route is `POST /api/v1/ai/orchestrate`. The service reuses `ConversationService.sendMessage` for prompt, routing, response validation, idempotency, and persistence.

## Checklist

- [x] Orchestrator architecture docs updated
- [x] Flow docs updated
- [x] Authenticated API and bounded orchestration implementation complete
- [x] PostgreSQL-backed orchestrator integration test added and passed against `aios_test`
