# Test Coverage Matrix

**Document ID:** AIOS-TRACE-TEST-001  
**Status:** Source test inventory; not a test execution report

| Module | Existing test locations | Important uncovered acceptance |
|---|---|---|
| Personal Assistant | API conversation/orchestrator tests; Angular conversation specs | Voice/personality/multimodal UX, complete flow and accessibility targets |
| Memory | memory service and PostgreSQL tests; embedding tests | Semantic retrieval, context prompt integration, user export/deletion/retention |
| AI Intelligence | LLM registry/router/provider/security/service tests; orchestrator evaluation; Python test suite | Approved quality/cost SLOs; production provider operations |
| Knowledge | processing/chunker/processor and PostgreSQL tests; RAG validation tests | pgvector integration/retrieval, citations, grounded-answer quality; infrastructure is blocked |
| Agent Workforce | agent contract/registry, authorization, catalog, supervisor-planning, invocation tests | Production composition, production identity, least-privilege role; current public enablement absent |
| Skills & Tool Registry | agent catalog contract/PostgreSQL tests | General tools/skills lifecycle and adapter security |
| Task Execution | agent-execution contracts/adapters/engine and multi-agent contracts; milestone reports | Current restricted-role verification, production adapter, background worker/recovery, approval resumption |
| Computer & Browser | None identified | All behavior/security acceptance |
| Workflow Automation | None identified | Scheduler, worker, trigger, approval, retry, cancellation, recovery |
| Desktop & Web | Angular app/component/feature tests | Desktop runtime, cross-client continuity, voice, notification/approval UX |
| Security & Privacy | authentication/authorization unit and PostgreSQL tests, middleware tests | production IdP, comprehensive route authorization audit, least-privilege role, backup/deletion controls |
| Integration & Platform | env/config, health, provider tests | backup/restore, S3 adapter, connector lifecycle, update operations |

Tests and reports are located under `services/api/src/`, `services/ai-engine/tests/`, `apps/web/src/`, and `docs/implementation/`. A path in this matrix is evidence that test source exists, not proof that it was run during this milestone. Historical skipped tests are not counted as passed.
