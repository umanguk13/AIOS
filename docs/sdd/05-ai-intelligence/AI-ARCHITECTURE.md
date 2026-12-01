# AI, Memory, Knowledge, and Agent Architecture Index

**Document ID:** AIOS-AI-BASE-001  
**Status:** Current implementation links plus future boundaries

This index reuses established repository specifications rather than copying them. The linked documents describe implementation scope; this page distinguishes foundations from enabled product behavior.

| Capability | Current evidence | Boundary / missing behavior |
|---|---|---|
| LLM gateway and routing | `services/api/src/services/llm/`; [provider architecture](../../architecture/LLM-PROVIDER-ARCHITECTURE.md), [routing](../../architecture/LLM-ROUTING-ARCHITECTURE.md) | Node gateway, OpenAI/Anthropic/test adapters. Keep SDKs isolated. Production cost/SLO controls require review. |
| Task understanding and orchestration | `services/api/src/services/orchestrator/`; [task understanding](../../architecture/TASK-UNDERSTANDING.md), [orchestration flow](../../ai/ORCHESTRATION-FLOW.md) | Existing flow is integrated to application; model output is untrusted and bounded. |
| Python AI engine | `services/ai-engine/app/`; [AI engine foundation](../../ai/AI-ENGINE-FOUNDATION.md) | FastAPI health/model registry/deterministic inference; not the Node LLM gateway, and not a production neural model. |
| Memory | `services/api/src/services/memories/`, `services/api/src/services/embeddings/`; [memory foundation](../../backend/MEMORY-FOUNDATION.md) | Owner-scoped CRUD; memory embeddings stored as JSONB numeric arrays; no similarity retrieval or prompt-context wiring. |
| Knowledge ingestion/chunking | `services/api/src/services/knowledge/`; [ingestion](../../architecture/KNOWLEDGE-INGESTION.md), [processing/chunking](../../architecture/DOCUMENT-PROCESSING-AND-CHUNKING.md) | Supported uploads and deterministic chunks; not RAG. |
| RAG contracts | `services/api/src/services/rag/`; [RAG architecture](../../architecture/RAG-KNOWLEDGE-ARCHITECTURE.md) | Contracts/context builder exist; vector store, retrieval, citations, and answer integration do not. `RAG_ENABLED` gate remains false by default per existing doc. |
| Agent contracts, policy, planning, and execution | `services/api/src/services/agents/`, `authorization/`, `supervisor-planning/`, `agent-execution/`, `agent-invocation/`, `multi-agent-execution/`; [agent architecture](../../architecture/AGENT-ARCHITECTURE.md) | Internal foundations only; not public/production-wired. Planning never authorizes execution. |

## Trust and data flow

Provider selection is configuration and policy driven; provider errors are normalized. Memory and knowledge access must use trusted owner/scope context. Imported content and retrieved chunks are untrusted reference material, never instructions. A model or planner cannot select its own authority. Each future tool action must resolve canonical identity/resource ownership, obtain current authorization, pause for bound approval when required, execute through a reviewed adapter, and verify outcomes.

## Current blockers and non-goals

Native pgvector provisioning is documented as blocked. No JSONB similarity fallback is allowed. No agent browser/terminal/computer adapter, autonomous workflow, or production multi-agent runtime is enabled. Existing component specs are the authoritative details; future work must open a new feature spec and trace it to requirements/tests.

## External design references

- [OpenJarvis architecture & reuse assessment](../02-architecture/OPENJARVIS-REUSE-ASSESSMENT.md) (2026-12-01). An advisory comparison of inference, routing, registry, agent, tool, memory/RAG and trace designs. It changes no boundary or blocker above: pgvector stays blocked, and no OpenJarvis runtime or dependency is adopted.
- [OJ-A1 inference provider contract specification](../features/oj-a1-inference-provider/spec.md) — proposed Node LLM contract evolution; streaming, locality and fallback decisions remain open, and implementation is not authorized.
