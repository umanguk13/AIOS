# Module Traceability

**Document ID:** AIOS-TRACE-MODULE-001  
**Status:** Initial baseline

| Requirement prefix | Module | Specification | Primary existing implementation boundary |
|---|---|---|---|
| AIOS-PA | Personal Assistant | `03-modules/personal-assistant/SPEC.md` | conversation routes/service, orchestrator, Angular conversations |
| AIOS-MEM | Memory & Context | `03-modules/memory-context-engine/SPEC.md` | memory services/repositories/models and embedding foundation |
| AIOS-INT | AI Intelligence | `03-modules/ai-intelligence-engine/SPEC.md` | Node LLM gateway/orchestrator and Python inference service |
| AIOS-KNOW | Knowledge Studio | `03-modules/knowledge-studio/SPEC.md` | ingestion, processing, chunking, RAG contracts |
| AIOS-AGENT | Agent Workforce | `03-modules/agent-workforce/SPEC.md` | agent contracts, catalog, supervisor planning |
| AIOS-SKILL | Skills & Tool Registry | `03-modules/skills-tool-registry/SPEC.md` | agent capability catalog only |
| AIOS-EXEC | Task Execution Engine | `03-modules/task-execution-engine/SPEC.md` | single/multi-agent execution services |
| AIOS-COMP | Computer & Browser | `03-modules/computer-browser-use/SPEC.md` | none identified |
| AIOS-AUTO | Workflow Automation | `03-modules/workflow-automation/SPEC.md` | none identified |
| AIOS-UX | Desktop & Web | `03-modules/desktop-web-experience/SPEC.md` | Angular web app; desktop future |
| AIOS-SEC | Security & Privacy | `03-modules/security-privacy/SPEC.md` | auth middleware, authorization composition, data scoping |
| AIOS-PLAT | Integration & Platform | `03-modules/integration-platform-management/SPEC.md` | validated config, providers, health, Docker Compose |

Architecture, data/API, test, and milestone mappings are maintained in [Requirement Traceability](REQUIREMENT-TRACEABILITY.md). Update this file only when ownership or module boundaries change.
