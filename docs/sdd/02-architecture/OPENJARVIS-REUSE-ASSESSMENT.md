# AIOS — OpenJarvis Architecture & Reuse Assessment

| Field | Value |
|---|---|
| Document ID | AIOS-ARCH-OJ-001 |
| Type | Architecture and code-reuse assessment — **documentation only** |
| Assessment date | 2026-12-01 |
| Reference repository | [open-jarvis/OpenJarvis][oj-repo] pinned at commit `3b143af865cdc6db7af914c2a70b00229e2a9bd1` |
| Reference license | Apache-2.0 ([LICENSE][oj-license], [`pyproject.toml`][oj-pyproject] line 15) |
| AIOS baseline | [Implementation inventory](IMPLEMENTATION-INVENTORY.md), [Master roadmap](../08-roadmap/MASTER-ROADMAP.md), [P1-C03 execution result](../../implementation/AIOS-P1-C03-EXECUTION-RESULT.md) (PARTIAL) |
| Authority | Advisory. This document does **not** change any module status, roadmap track classification, blocked item, milestone disposition or acceptance result. Proposed milestones are proposals until separately authorized. |

## How to read this document

### Evidence and disposition statuses

| Status | Meaning in this assessment |
|---|---|
| **VERIFIED IN REPOSITORY** | The OpenJarvis source file was read at the pinned commit and the described behaviour is visible in the code. It means *statically read*, not executed: OpenJarvis was not installed, built or run. |
| **DOCUMENTED ONLY** | The feature is described in OpenJarvis documentation or README, but its source was not read for this assessment, or the source does not implement it as documented. |
| **NEEDS LOCAL VALIDATION** | Source exists, but the behaviour depends on runtime wiring, hardware, OS or configuration. It can only be confirmed by executing it in an isolated environment, which this assessment did not do and was not allowed to do. |
| **DEFERRED** | Relevant to AIOS but belongs to a later roadmap track or milestone. No work is authorized by this document. |
| **NOT ADOPTED** | AIOS will not adopt this component or pattern. Reasons are recorded. |

### Reuse types

| Reuse type | Meaning |
|---|---|
| Adopt concept | Use the idea as a design reference, re-expressed in AIOS's own contracts and language. No code is copied. |
| Adapt interface | Map the OpenJarvis interface shape onto an existing AIOS contract, adding AIOS owner scope, authorization, audit and limits. No code is copied. |
| Evaluate dependency | A third-party library used by OpenJarvis might later be assessed as an AIOS dependency, with its own licence, security and supply-chain review. Nothing is installed now. |
| Do not adopt | Recorded as **NOT ADOPTED**. |

### Constraints honoured by this assessment

- OpenJarvis was only read, through GitHub web and raw-file access at the pinned commit. It was not cloned, installed, executed or added as a dependency.
- No OpenJarvis code, configuration or dependency was copied into AIOS.
- No PostgreSQL connection, schema change, migration or pgvector installation was made.
- No Docker, Keycloak, identity, BFF or authentication change was made.
- No live LLM, embedding, agent, tool, browser or host-execution call was made.
- AIOS architecture is unchanged:
  - Angular + TypeScript frontend.
  - Node.js + Express + TypeScript API.
  - Sequelize + PostgreSQL persistence.
  - Python AI engine boundary.
  - No NestJS, Prisma or TypeORM.

---

## 1. Executive summary

**Verdict.** OpenJarvis is a well-structured **local-first, single-user** personal AI framework. Its value for AIOS is as a **design reference**, not as a runtime, backend or codebase to import:

- Python 3.11–3.13, Alpha.
- Optional Rust extensions.
- FastAPI server.
- React + Tauri desktop.

Its trust model conflicts with AIOS requirements in five ways:

- **Process-global mutable registries.** AIOS registries are owner-scoped.
- **Capability policy that is allow-by-default and off by default.** AIOS capability authorization is mandatory and deny-by-default.
- **SQLite stores under `~/.openjarvis`.** AIOS uses a multi-user PostgreSQL source of truth.
- **Full-content trace capture with no retention.** AIOS requires redaction, access control and retention.
- **Plaintext credential file.**

Because of these conflicts, OpenJarvis must not become a second AIOS backend, persistence layer or product.

**What AIOS should take (concepts and interface shapes only):**

1. **Inference engine shape:** `health`, `list_models`, streaming chunks, `can_serve`, `is_cloud`, and a typed context-length error. Use it to extend the AIOS `LLMProvider` contract and to design an optional, pluggable local-inference adapter behind the Python AI engine boundary.
2. **Data-egress-aware fallback.** OpenJarvis may fall back from a local engine to a cloud engine with only a log warning. AIOS must instead classify each provider as local or cloud and require an explicit policy before any local→cloud crossing.
3. **Typed registry discipline:** per-type registries and rejection of duplicate keys. AIOS adapts this to its versioned, owner-scoped, authorization-gated catalogues.
4. **Tool metadata and ordered execution gate.** `ToolSpec` carries confirmation, timeout, required capabilities and cost. OpenJarvis gates tool calls in this order: rate limit, then boundary, then RBAC, then taint, then confirmation, then bounded runner, then output scan. AIOS maps these onto `AgentCapability`, `AgentExecutionLimits` and its approval models.
5. **Loop guard heuristics:** limits on identical calls, ping-pong patterns and context size, for future agent execution.
6. **Reciprocal Rank Fusion (RRF)** as a pure ranking function for future PostgreSQL full-text + native pgvector hybrid retrieval. This is blocked on roadmap Track 4.
7. **Trace step taxonomy and telemetry metrics:** TTFT, ITL, token and cost fields. These feed AIOS telemetry **without** raw prompt or response content by default.

**What AIOS should not take (NOT ADOPTED):**

- OpenJarvis as an embedded runtime, product backend or persistence layer.
- SQLite, FAISS or in-memory vector stores as durable knowledge storage.
- Shell, code-interpreter and CodeAct execution tools.
- Claude Code and OpenHands subprocess agents.
- Community skill import and auto-installers.
- Mining features.
- PostHog analytics.
- Messaging channels.
- Plaintext credential storage.
- The Tauri desktop shell configuration.
- Warn-only local→cloud fallback.
- The full-content trace store.

**Licensing.**

- Root licence is Apache-2.0. No source file carries a per-file licence or SPDX header, and there is no `NOTICE` file.
- Several files declare provenance from other projects ("Adapted from IPW", "Port of NanoClaw's mount-security.ts") whose licences were not verified.
- The desktop crate declares `license = "MIT"`, which conflicts with the root licence.

Any future code reuse therefore requires a dedicated licence and provenance review. This assessment recommends concept reuse only.

**AIOS status impact: none.**

- All module statuses in the [implementation inventory](IMPLEMENTATION-INVENTORY.md) and all [master roadmap](../08-roadmap/MASTER-ROADMAP.md) track classifications are unchanged.
- Proposed milestones OJ-A1 to OJ-A7 (section 10) are unauthorized proposals.
- P1-C04 has not been started.

### P1-C03 status preservation

The [P1-C03 execution result](../../implementation/AIOS-P1-C03-EXECUTION-RESULT.md) keeps its **PARTIAL** disposition. Nothing in OpenJarvis resolves, replaces or reclassifies any of its limitations, which remain in force:

- Supported formats are limited to four: TXT, Markdown, JSON and CSV.
- No first-class Collection entity.
- No native pgvector vector persistence.
- No semantic retrieval.
- No real knowledge citations.
- No Knowledge-to-Assistant retrieval integration.
- Authenticated database persistence and cross-owner browser verification remain unverified.

OpenJarvis memory backends (SQLite FTS5, FAISS, ColBERT, BM25, hybrid RRF) and its context injection with `[Source: …]` attribution are **not** AIOS features. They must not be cited as evidence that any of these gaps is closed.

---

## 2. OpenJarvis architecture overview

### 2.1 Repository facts

| Aspect | Finding | Status |
|---|---|---|
| Language / runtime | Python `>=3.11,<3.14`. Development status Alpha. Built with hatch-vcs ([`pyproject.toml`][oj-pyproject]). | VERIFIED IN REPOSITORY |
| Native code | Rust workspace with 17 crates under `rust/crates/`. Some memory backends **require** the `openjarvis_rust` extension; for example, `SQLiteMemory` raises `MemoryBackendUnavailable` without it ([`tools/storage/sqlite.py`][oj-sqlite-mem]). | VERIFIED IN REPOSITORY |
| Licence | Apache-2.0, "Copyright 2025 The OpenJarvis Authors". No NOTICE, SECURITY.md or third-party licence inventory. No per-file headers. | VERIFIED IN REPOSITORY |
| Server | FastAPI/uvicorn, default bind `127.0.0.1:8000`. Optional API key `OPENJARVIS_API_KEY`. A bind-safety check refuses a non-loopback bind without a key. | VERIFIED IN REPOSITORY (source read; not executed) |
| Frontend / desktop | React 19 + Vite + Zustand PWA (`frontend/`). Tauri 2 desktop shell (`frontend/src-tauri/`). | VERIFIED IN REPOSITORY |
| Local data root | `$OPENJARVIS_HOME`, otherwise `~/.openjarvis`. Holds `config.toml`, `memory.db`, `scheduler.db`, `agents.db`, `audit.db`, `telemetry.db`, the traces store, `credentials.toml` and `.vault_key`. | VERIFIED IN REPOSITORY |
| Deployment | `deploy/docker/` (non-root, digest-pinned image, compose requires an API key), `render.yaml`, plus systemd, launchd and Windows service files. | VERIFIED IN REPOSITORY (files present; not executed) |
| Architecture docs | [`docs/architecture/overview.md`][oj-overview], [`docs/architecture/security.md`][oj-security-doc] | DOCUMENTED ONLY (cross-checked against source where noted) |

### 2.2 Layered structure

```mermaid
flowchart TB
  UI["React PWA / Tauri desktop / CLI / channels"] --> SRV["FastAPI server (loopback by default)"]
  SRV --> SYS["SystemBuilder / JarvisSystem"]
  SYS --> AG["Agents (BaseAgent, ToolUsingAgent, ...)"]
  AG --> TL["Tools (ToolSpec, ToolExecutor gate)"]
  AG --> MEM["Memory (MemoryBackend, context injection, FactStore)"]
  AG --> ENG["Engines (InferenceEngine: local + cloud)"]
  ENG --> INT["Intelligence (model catalog, router policies)"]
  SYS --> BUS["In-process EventBus"]
  BUS --> TR["TraceCollector -> TraceStore (SQLite)"]
  BUS --> TE["Telemetry (SQLite) / analytics (PostHog, off by default)"]
  SYS --> SCH["Scheduler / operators (disabled by default)"]
  SYS --> SEC["Security: capabilities, SSRF, taint, audit chain"]
```

### 2.3 Primitives and core abstractions

| Primitive | Main abstractions (pinned source) | Status |
|---|---|---|
| Registries | `RegistryBase[T]` ([`core/registry.py`][oj-registry] L20) plus 16 typed subclasses (L101–L161): Model, Engine, Memory, FactStore, Agent, Tool, RouterPolicy, Benchmark, Channel, Learning, Skill, Speech, Compression, TTS, Connector, Miner. | VERIFIED IN REPOSITORY |
| Core types | `Message`, `ToolCall`, `ToolResult`, `ModelSpec` (L108), `TelemetryRecord` (L148), `StepType` (L37), `TraceStep` (L238), `Trace` (L254), `RoutingContext` (L288) ([`core/types.py`][oj-types]) | VERIFIED IN REPOSITORY |
| Events | `EventType` (L24), `EventBus` (L105), a synchronous in-process singleton ([`core/events.py`][oj-events]) | VERIFIED IN REPOSITORY |
| Intelligence | Model catalogue `BUILTIN_MODELS` and `merge_discovered_models` (L1214) ([`intelligence/model_catalog.py`][oj-model-catalog]). Router policies ([`learning/_stubs.py`][oj-learning-stubs], [`learning/routing/heuristic_policy.py`][oj-heuristic]). | VERIFIED IN REPOSITORY (heuristic); learned/SFT/GRPO routers DOCUMENTED ONLY |
| Engines | `StreamChunk` (L18), `ResponseFormat` (L39), `InferenceEngine` (L54) ([`engine/_stubs.py`][oj-engine-stubs]). `discover_engines` (L122), `get_engine` (L176) ([`engine/_discovery.py`][oj-engine-discovery]). `MultiEngine` (L16) ([`engine/multi.py`][oj-engine-multi]). | VERIFIED IN REPOSITORY |
| Agents | `AgentContext` (L25), `AgentResult` (L35), `BaseAgent` (L44), `ToolUsingAgent` (L404) ([`agents/_stubs.py`][oj-agent-stubs]). `LoopGuard` ([`agents/loop_guard.py`][oj-loop-guard]). | VERIFIED IN REPOSITORY |
| Tools | `_BoundedToolRunner` (L31), `ToolSpec` (L120), `BaseTool` (L140), `ToolExecutor` (L182) ([`tools/_stubs.py`][oj-tool-stubs]) | VERIFIED IN REPOSITORY |
| Memory / RAG | `RetrievalResult` (L41) and `MemoryBackend` (L50) ([`tools/storage/_stubs.py`][oj-mem-stubs]). `reciprocal_rank_fusion` (L12) and `HybridMemory` (L71) ([`hybrid.py`][oj-hybrid]). `ChunkConfig`/`chunk_text` ([`chunking.py`][oj-chunking]). `ContextConfig`/`inject_context` ([`context.py`][oj-context]). | VERIFIED IN REPOSITORY. FAISS, ColBERT, BM25 and dense backend internals: DOCUMENTED ONLY (files present, not read) |
| Security | `Capability` (L33) and `CapabilityPolicy` (L65) ([`security/capabilities.py`][oj-capabilities]). [`security/ssrf.py`][oj-ssrf], [`security/audit.py`][oj-audit], [`tools/approval_store.py`][oj-approval-store] | VERIFIED IN REPOSITORY |
| Traces | `TraceStore` (L130) ([`traces/store.py`][oj-trace-store]), `TraceCollector` (L14) ([`traces/collector.py`][oj-trace-collector]) | VERIFIED IN REPOSITORY |
| Telemetry / evals | [`telemetry/`][oj-telemetry] (TTFT, ITL, throughput, energy monitors, MFU/MBU), [`evals/`][oj-evals] (runner, scorers, datasets, trackers) | VERIFIED IN REPOSITORY (structure and defaults). Energy readings: NEEDS LOCAL VALIDATION |
| Scheduler / operators | `TaskScheduler` (L77) ([`scheduler/scheduler.py`][oj-scheduler]), `OperatorManager` (L18) ([`operators/manager.py`][oj-operators-manager]), TOML operator manifests | VERIFIED IN REPOSITORY (static). End-to-end execution: NEEDS LOCAL VALIDATION (see 2.4) |

### 2.4 Documented claims versus verified source

These differences matter for reuse decisions. Do not rely on OpenJarvis documentation where it diverges from the code.

| Topic | Documentation says | Source at pinned commit shows | Status |
|---|---|---|---|
| Engine fallback | Automatically falls back to any available engine. | `get_engine` never substitutes an explicitly requested engine key. The default path prefers the same `is_cloud` class but **may cross local→cloud with only a log warning** ([`engine/_discovery.py`][oj-engine-discovery]). `MultiEngine` raises for unknown non-cloud models instead of falling back silently. | VERIFIED IN REPOSITORY |
| Intelligence fallback chain | `IntelligenceConfig` documents a fallback chain. | No fallback-chain field exists in `IntelligenceConfig` ([`core/config.py`][oj-config]). | VERIFIED IN REPOSITORY (documentation drift) |
| SQLite memory | "Zero-dependency default". | Requires the native `openjarvis_rust` extension. No Python fallback ([`sqlite.py`][oj-sqlite-mem]). | VERIFIED IN REPOSITORY |
| Memory ABC docstring | "Phase 2 will provide concrete implementations". | Implementations exist. The docstring is stale ([`_stubs.py`][oj-mem-stubs]). | VERIFIED IN REPOSITORY |
| RRF result selection | Comment: "Keep the result with the highest original score". | Keeps the **first-seen** result per content key. Documents are deduplicated by exact `content` string, not by document ID ([`hybrid.py`][oj-hybrid] L42–L52). | VERIFIED IN REPOSITORY |
| Continuous operators | Operators run on a schedule. | `SystemBuilder._setup_scheduler` constructs `TaskScheduler(store, poll_interval=…, bus=bus)` with **no `system`** ([`system/builder.py`][oj-system-builder] L603–L607). `TaskScheduler` then emits `"[dry-run] Would execute: …"` (`scheduler.py` ~L243). The CLI `scheduler start` also constructs it without a system ([`cli/scheduler_cmd.py`][oj-scheduler-cmd] L312–L313). No post-build injection was found in 98 files across the system, server, CLI, operators and SDK packages. | VERIFIED IN REPOSITORY (static). Actual runtime behaviour: NEEDS LOCAL VALIDATION |
| Trace retention | Traces support learning and analysis. | No retention. The store comments say operators prune by hand ([`traces/store.py`][oj-trace-store]). | VERIFIED IN REPOSITORY |
| Gateway daemon | Background gateway. | `daemon/gateway.py` is a stub. | VERIFIED IN REPOSITORY |

---

## 3. AIOS module-by-module capability mapping

### How to read the mapping tables

- **AIOS module statuses** are quoted unchanged from the [implementation inventory](IMPLEMENTATION-INVENTORY.md).
- **Milestone column:**
  - "OJ-A*n*" refers to the proposed, unauthorized milestones in section 10.
  - "Track *n*" refers to [master roadmap](../08-roadmap/MASTER-ROADMAP.md) tracks.
- **Approval / prerequisite column:**
  - **SA** = specialist approval (Security, Privacy, Architecture, DBA or Operations, as named).
  - **PO** = Product Owner decision.
  - **INFRA** = infrastructure prerequisite.
  - Phase 1 blocked items use their existing IDs: P1-RAG, P1-DBROLE, P1-PRODAUTH, P1-INFRA, P1-LIVEAI, P1-AGENT-PUBLIC.

### 3.1 Personal Assistant (inventory: PARTIALLY_IMPLEMENTED)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Streaming responses | `InferenceEngine.stream` / `stream_full` → `StreamChunk` ([`engine/_stubs.py`][oj-engine-stubs] L18, L54) | [`LLMProvider.generate`][a-llm-provider] (no stream method). `LLMProviderCapabilities.streaming` flag ([`llm.types.ts`][a-llm-types] L55). Conversation routes. | Adapt interface · VERIFIED IN REPOSITORY | Incremental answer rendering. Typed final chunk carrying usage and finish reason. Cancellation. | Express streaming through the BFF cookie session. Angular incremental rendering. Partial output when the provider fails mid-stream. | Partial output needs the same redaction and audit as final output. The stream must stop if authorization is revoked. Raw chunks must not be logged. | OJ-A1, then Track 2 | P1-LIVEAI (live calls blocked). PO decision on UX. SA (Security) for the streaming audit model. |
| Knowledge/memory context injection | `inject_context` ([`context.py`][oj-context] L141). Merges trusted facts and retrieved documents into the **system** message with `[Source: …]` tags. Budget `max_context_tokens=2048` (whitespace tokens), facts capped at half. Unknown trust tiers fail closed; documents with no trust key stay recallable. | [`ContextCompositionService`][a-context-composition] (L41). [`KnowledgeContextItem`][a-knowledge-contracts] (L167, trust `UNTRUSTED_REFERENCE`). [`RagLimits`][a-knowledge-contracts] (L181). | Adopt concept (budget split, fail-closed trust tiers) · VERIFIED IN REPOSITORY. **NOT ADOPTED:** putting retrieved content in the system role. | Bounded, explainable context assembly. Retrieved documents cannot starve facts, and facts cannot starve documents. | AIOS budgets are character-based (`maxContextChars`). There is no Knowledge→Assistant integration (P1-C03 limitation stands). | Retrieved text is untrusted input. Raising it to system-prompt authority enables prompt injection. AIOS keeps it delimited as an untrusted reference, owner-scoped, with citations. | Track 3 (memory), then Track 4 (knowledge), DEFERRED | Tracks 0–1. P1-RAG / pgvector for knowledge. SA (Security, Privacy). |
| Multi-channel chat (Slack, Telegram, WhatsApp, …) | Channel registry and 20+ `channel-*` extras. The WhatsApp Baileys bridge depends on `^7.0.0-rc.9` and has no licence field. | None | Do not adopt · NOT ADOPTED | — | New attack surface and dependency weight. | Third-party message egress. Unvetted licences. | Track 8 (future) if ever re-scoped | PO. SA (Security, Privacy, Legal). |

### 3.2 Memory & Context Engine (inventory: PARTIALLY_IMPLEMENTED)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Memory backend contract | `MemoryBackend` (`store` / `retrieve` / `delete` / `clear`) and `RetrievalResult {content, score, source, metadata}` ([`_stubs.py`][oj-mem-stubs] L41, L50) | Memory services. [`VectorStore`][a-knowledge-contracts] (L160). [`RetrievalResult`][a-knowledge-contracts] (L82) with owner, scope, rank and provenance. `memory-embedding` model. | Do not adopt · NOT ADOPTED | None. The AIOS contracts are already richer. | OpenJarvis has no owner, tenant, version or provenance fields, and `clear()` wipes everything. | Adopting it would remove owner scoping and risk cross-user leakage. | — | — |
| Automatic fact memory and trust tiers | `memory/` (`store.py`, `extractor.py`, `service.py`). `RECALLABLE_TRUST_TIERS` is consumed by `context.py`. | Explicit user-memory review, correction and archive (no automatic extraction) | Adopt concept (trust-tier quarantine for derived memory) · tier use VERIFIED IN REPOSITORY. Extractor internals DOCUMENTED ONLY. Automatic extraction **DEFERRED**. | Derived memories cannot be recalled until they are trusted. | Conflicts with the explicit-consent memory UX until Track 3 decisions. | Automatic extraction of personal facts needs consent, retention, export and deletion rules. | Track 3, DEFERRED | PO decisions (Track 0/3). SA (Privacy). |
| Context budget configuration | `ContextConfig {enabled=True, top_k=5, min_score=0.0, max_context_tokens=2048}` ([`context.py`][oj-context] L19) | [`RagLimits`][a-knowledge-contracts] (`defaultTopK`, `scoreThreshold`, `maxContextChars`, …) | Adopt concept · VERIFIED IN REPOSITORY | Confirms the AIOS limit set. Adds the idea of a reserved fact/document split. | OpenJarvis defaults to `enabled=True` and `min_score=0.0`. AIOS keeps RAG disabled by default. | Default-on injection is not acceptable for AIOS. | Track 3 | — |

### 3.3 AI Intelligence Engine (inventory: IMPLEMENTED_WITH_LIMITATIONS)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Inference engine interface | `InferenceEngine`: `engine_id` and `is_cloud`; synchronous abstract `generate`, `list_models` and `health`; async abstract `stream`; concrete defaults `stream_full`, `can_serve` (returns `True`), `prepare` and `close`. Errors: `EngineConnectionError`, `EngineContextLengthError` ([`_stubs.py`][oj-engine-stubs] L54, [`_base.py`][oj-engine-base]). | [`LLMProvider`][a-llm-provider] (L8: `generate` L12, optional `healthCheck` L13). [`LLMProviderCapabilities`][a-llm-types] (L55). Python [`BaseModel`][a-py-base] (L43) and [`InferenceService`][a-py-inference] (L30). | Adapt interface · VERIFIED IN REPOSITORY | Uniform provider lifecycle (prepare, health, list models, close). Explicit local/cloud classification. Typed context-overflow error. | OpenJarvis `generate` is synchronous and dict-returning. AIOS is typed TypeScript in the API and Python in the engine. The service boundary must stay the existing Node→Python integration. | `is_cloud` becomes a **data-egress classification** that policy must consult. Model listing must not leak provider credentials. | OJ-A1 | SA (Architecture). No live calls until P1-LIVEAI. |
| Engine discovery and health probing | `discover_engines` (L122) probes engines concurrently. `get_engine` (L176) ([`_discovery.py`][oj-engine-discovery]). Also auto-registers a `vllm-pearl-mining` engine. | [`LLMProviderRegistry`][a-llm-registry] (L4). Provider metadata endpoint with health `not_checked`. | Adapt interface (explicit, operator-triggered health) · VERIFIED IN REPOSITORY. **NOT ADOPTED:** implicit port probing and mining engine. | Accurate readiness for configured providers only. | Automatic probing of localhost ports is unexpected network activity. | Probe only configured endpoints. Never auto-enable newly discovered engines. | OJ-A1 | SA (Security). |
| Model catalogue | `ModelSpec` ([`core/types.py`][oj-types] L108) and `BUILTIN_MODELS`: params, `context_length`, quantization, `min_vram_gb`, `supported_engines`, provider, `requires_api_key`, pricing metadata ([`model_catalog.py`][oj-model-catalog]). `merge_discovered_models` (L1214). | [`LLMModelProfile`][a-llm-routing-types] (L6) | Adopt concept · VERIFIED IN REPOSITORY | Hardware-fit checks (VRAM, quantization) for optional local models. Explicit API-key requirement. | OpenJarvis pricing is a static table in code ([`cloud.py`][oj-engine-cloud] `PRICING`). `estimate_cost` returns `0.0` for unknown models. | Unknown cost must be "unknown", never zero, or budgets are silently bypassed. | OJ-A2 | SA (Architecture). PO for the cost policy. |
| Routing and fallback | `RouterPolicy.select_model(RoutingContext)` ([`learning/_stubs.py`][oj-learning-stubs] L17). Heuristic policy ([`heuristic_policy.py`][oj-heuristic]). `MultiEngine` model→engine map ([`multi.py`][oj-engine-multi]). Discovery default may cross local→cloud with a warning only. | [`LLMRoutingPolicy`][a-llm-routing-policy] (L12). [`LLMProviderRouter`][a-llm-router] (L12): at most 2 attempts, fallback only on unavailable, timeout or rate-limited, with fallback metadata. [`LLMRouteDecision`][a-llm-routing-types] (L54). | Adopt concept (pluggable policy, query features) · VERIFIED IN REPOSITORY. **NOT ADOPTED:** warn-only egress crossing. | Clear policy seam for future cost, latency and privacy routing. | AIOS fallback is already narrower and safer. Keep it. | Any local→cloud fallback must be an explicit owner/admin policy, recorded in the route decision and audit. | OJ-A1 | SA (Security, Privacy). PO on the egress policy. |
| Local inference runtimes | Ollama, vLLM, llama.cpp, SGLang, MLX, LM Studio, Exo, NIM, gemma.cpp, Apple FM engines | Python AI engine (deterministic only). [`detect_device`][a-py-device] (L13) defaults to CPU with GPU disabled. | Evaluate dependency: an external OpenAI-compatible server reached through an adapter, never embedded · NEEDS LOCAL VALIDATION | Optional offline, private inference. | Hardware variance. Model licences. Windows support varies by runtime. | Local models still need output handling and audit. Model files are supply-chain artefacts. | OJ-A7 (spike) | P1-LIVEAI or an explicit local-inference authorization. SA (Security, Operations). INFRA (GPU or host capacity). |
| Learned routing and training | `LearningPolicy.update(trace_store)`, SFT/GRPO routers, DSPy and orchestrator-training extras | None | Do not adopt now · DOCUMENTED ONLY. NOT ADOPTED. Revisit as DEFERRED only with consent. | Possible quality and cost gains. | Requires trace corpora and a training infrastructure. | Training on user traces is a secondary use of personal data. | — | PO. SA (Privacy). |
| Evaluation harness | [`evals/`][oj-evals]: runner, about 41 scorers, about 45 datasets, W&B and Sheets trackers. `LLMJudgeScorer` defaults to a cloud judge model. | LLM, provider and router tests. Intent and task-understanding evaluation docs. | Adopt concept (metric schema, offline datasets) · VERIFIED IN REPOSITORY (structure). **NOT ADOPTED:** cloud judge defaults, external trackers. | Repeatable quality, latency and cost comparisons across providers. | Datasets and scorers bring their own licences. | Evaluation JSONL stores model answers. A cloud judge sends data off-host. | OJ-A6 | P1-LIVEAI for any judge or live runs. SA (Privacy). |

### 3.4 Knowledge Studio (inventory: PARTIALLY_IMPLEMENTED — P1-C03 PARTIAL)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Chunking | `ChunkConfig {chunk_size=512, chunk_overlap=64, min_chunk_size=50}` in whitespace tokens. Paragraph-aware with a guard against non-progress loops ([`chunking.py`][oj-chunking] L15, L57). | [`DeterministicKnowledgeChunker`][a-chunker] (L17: `maxChunkChars`, `chunkOverlapChars`, `maxChunks`) | Adopt concept (paragraph boundaries, minimum-chunk floor, re-validation) · VERIFIED IN REPOSITORY | Better chunk coherence for future embeddings. | Changing the strategy changes chunk identity. It requires a versioned chunking strategy and re-processing rules. | No new exposure. Chunk previews remain owner-scoped. | Track 4 (with embedding identity/versioning), DEFERRED | P1-RAG. SA (Architecture, DBA). |
| Hybrid retrieval (RRF) | `reciprocal_rank_fusion(ranked_lists, k=60, weights)`. `HybridMemory` over-fetches `top_k×3` from sparse and dense backends ([`hybrid.py`][oj-hybrid] L12, L71). | [`RetrievalStrategy`][a-knowledge-contracts] (L144). [`RetrievalReranker`][a-pipeline-contracts] (L29). [`VectorSearchRequest`][a-knowledge-contracts] (L148). | Adopt concept · VERIFIED IN REPOSITORY | Robust ranking when combining PostgreSQL full-text and native pgvector results. | OpenJarvis fuses by **content string** and keeps its ID map in memory. AIOS must fuse by chunk ID plus document version and keep state in PostgreSQL. | Owner and scope filters must run **before** fusion. Scores must not leak the existence of other owners' documents. | OJ-A5, then Track 4 | P1-RAG (pgvector), P1-DBROLE. SA (DBA, Security). |
| Retrieval backends | SQLite FTS5 (needs the Rust extension), FAISS, ColBERT (torch), BM25, dense ([`tools/storage/`][oj-storage-dir]) | PostgreSQL + native pgvector (intended; not yet provisioned) | Do not adopt as durable storage · NOT ADOPTED. Internals DOCUMENTED ONLY (only SQLite and hybrid were read). | — | Per-user local files cannot support multi-user owner scoping, backups or restricted roles. | A second store would duplicate personal data outside PostgreSQL governance. | — | — |
| Source attribution / citations | `format_context` prefixes `[Source: …]` ([`context.py`][oj-context]) | No real citations (P1-C03 limitation) | Do not adopt as a citation mechanism · NOT ADOPTED | — | A free-text tag is not a verifiable citation. | AIOS citations need document version, chunk ID and offset, and must be owner-authorized. | Track 4 | P1-RAG |
| Document ingestion and knowledge graph | `tools/storage/ingest.py`, `knowledge_graph.py`, connectors | Upload and processing for TXT/MD/JSON/CSV | Not assessed in depth · DOCUMENTED ONLY. DEFERRED. | Possible future format and parser ideas. | Every new parser needs a security review. | Parser exploits. Metadata leakage. | Separate future spec | PO scope. SA (Security). |

### 3.5 Agent Workforce (inventory: IMPLEMENTED_WITH_LIMITATIONS)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Agent contracts | `AgentContext {conversation, tools, memory_results, metadata}` (L25). `AgentResult {content, tool_results, turns, metadata}` (L35). `BaseAgent(engine, model, bus, capability_policy=None, …)` with abstract `run()` (L44) ([`agents/_stubs.py`][oj-agent-stubs]). | [`AgentDefinition`][a-agent-contract] (L123, versioned, owner scope PLATFORM/USER/TENANT). [`AgentRequest`][a-agent-contract] (L150). [`AgentResponse`][a-agent-contract] (L173). [`AgentAuthorizationService`][a-agent-contract] (L186). | Adapt interface (turn count, tool-result summary) · VERIFIED IN REPOSITORY | Richer execution results (turns, tool outcomes) for audit and UX. | OpenJarvis agents hold an engine directly and the capability policy is optional. AIOS agents must go through the router and authorization services. | OpenJarvis `capability_policy=None` means no RBAC. AIOS authorization is mandatory for every request. | OJ-A2, OJ-A3, then Track 5 | P1-AGENT-PUBLIC. SA (Security). |
| Agent registry and agent types | `AgentRegistry` ([`core/registry.py`][oj-registry] L117). Orchestrator, ReAct, CodeAct, Claude Code, OpenHands, proactive and SkillOrchestra agents. | [`InMemoryAgentRegistry`][a-agent-registry] (L22). DB-backed versioned agent catalogue. | Adopt concept (typed registry) · VERIFIED IN REPOSITORY. **NOT ADOPTED:** CodeAct, Claude Code subprocess, OpenHands, autonomous proactive agents. | Consistent pluggability for AIOS agent implementations. | The `claude_code_runner` depends on `@anthropic-ai/claude-agent-sdk` (licence unverified). OpenHands is a heavy dependency. | Subprocess agents execute code on the host. | Track 5 | SA (Security, Legal). |
| Loop guard | `LoopGuard`: `max_identical_calls=3`, `ping_pong_window=6`, `poll_tool_budget=5`, `max_context_messages=100`, on by default for `ToolUsingAgent` (`max_turns=10`) ([`loop_guard.py`][oj-loop-guard] L14, L35). | [`AgentExecutionLimits`][a-agent-exec] (L60). [`DEFAULT_AGENT_EXECUTION_LIMITS`][a-agent-exec] (L70): `maxSteps` 20, 120 000 ms, 1 retry, 32 KiB in and out, 32 units, 2 concurrent per principal. | Adopt concept · VERIFIED IN REPOSITORY | Detects repetitive or oscillating tool use before step or budget exhaustion. | Needs deterministic call fingerprints, computed over canonicalized arguments. | Fingerprints must be hashes, not raw arguments, in logs. | OJ-A3 | SA (Architecture). |
| Agent manager, budgets and retries | `AgentManager` / `AgentScheduler` / `AgentExecutor` with `max_cost` and `max_total_tokens` budgets and stall reconcile. `_MAX_RETRIES=3` ([`executor.py`][oj-agent-executor]). Wired in `cli/serve.py`. | [`AgentExecutionBudget`][a-agent-exec] (L36). The state machine CREATED → VALIDATING → AUTHORIZATION_PENDING → APPROVAL_REQUIRED/READY → RUNNING. No durable approval resumption or background worker. | Adopt concept (cost and token budget enforcement, stall detection) · VERIFIED IN REPOSITORY. Background worker DEFERRED. | Bounded spend and recovery semantics. | AIOS allows 1 retry and OpenJarvis 3. Keep the AIOS limit unless re-approved. | Background execution needs durable approval and revocation. | Track 5, DEFERRED | P1-AGENT-PUBLIC, P1-PRODAUTH. SA (Security, Operations). |

### 3.6 Skills & Tool Registry (inventory: PARTIALLY_IMPLEMENTED)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Tool specification | `ToolSpec {name, description, parameters (JSON Schema), category, cost_estimate, latency_estimate, requires_confirmation=False, timeout_seconds=30, required_capabilities, metadata}` ([`tools/_stubs.py`][oj-tool-stubs] L120) | [`AgentCapability`][a-agent-contract] (L101: input and output schema, `requiredPermissions`, limits, `contractVersion`). [`AgentCapabilityLimits`][a-agent-contract] (L95). | Adapt interface · VERIFIED IN REPOSITORY | Adds the confirmation requirement, category and cost/latency estimates to AIOS capability metadata. | OpenJarvis confirmation defaults to `False`. AIOS must derive it from a risk classification, not author choice. | Only 4 OpenJarvis tools set `requires_confirmation`; `file_write` and `http_request` do not. AIOS must default high-impact tools to confirmation. | OJ-A3 | SA (Security). PO for the confirmation UX. |
| Provider function schema | `BaseTool.to_openai_function` (L140) | `LLMProviderCapabilities.toolCalling` ([`llm.types.ts`][a-llm-types] L55) | Adopt concept (single schema with per-provider rendering in adapters) · VERIFIED IN REPOSITORY | Provider-neutral tool declarations. | Provider schema dialects differ. | Tool descriptions are prompt content. They must be reviewed, not user-supplied. | Track 5 | P1-LIVEAI, P1-AGENT-PUBLIC |
| Tool and skill registries | `ToolRegistry`, `SkillRegistry` ([`core/registry.py`][oj-registry] L121, L141). `skills/` including community skill import. | No independent tool/skill registry (agent capability catalogue only) | Adopt concept (typed registry) · VERIFIED IN REPOSITORY. **NOT ADOPTED:** community skill import and auto-installers. | A future AIOS tool registry with versioned, reviewed entries. | Process-global mutable registry versus AIOS DB-backed, versioned catalogue. | Importing third-party skills is a code-supply-chain risk. | OJ-A2, then Track 5 | SA (Security, Architecture) |

### 3.7 Task Execution Engine (inventory: IMPLEMENTED_WITH_LIMITATIONS)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Ordered tool execution gate | `ToolExecutor` ([`tools/_stubs.py`][oj-tool-stubs] L182), in this order: rate limit → boundary guard (non-local tools) → RBAC (only if a policy is set) → taint sink → confirmation (denied when non-interactive or no callback) → bounded runner → PII/secret taint tagging → injection-scanner fencing of non-local output | Agent execution state machine and authorization/approval models ([`agent-execution.contract.ts`][a-agent-exec]) | Adopt concept · VERIFIED IN REPOSITORY | A documented, testable gate order for every AIOS tool call. | Must be reconciled with the AIOS states. In AIOS, authorization is never optional. | OpenJarvis fails closed on non-interactive confirmation, which is good. Optional RBAC is not acceptable for AIOS. | OJ-A3, then Track 5 | SA (Security). P1-AGENT-PUBLIC. |
| Bounded execution | `_BoundedToolRunner`: 8 workers, 8 pending (L31). `timeout_seconds` cannot kill a running thread. | 2 concurrent executions per principal. `timeoutMs`. | Adopt concept (bounded queue and rejection) · VERIFIED IN REPOSITORY. Timeout semantics: NEEDS LOCAL VALIDATION. | Back-pressure instead of unbounded queues. | A timeout that cannot cancel leaves work running. AIOS adapters must support real cancellation. | Unkillable work may still produce side effects after a reported timeout. | OJ-A3 | SA (Security, Operations) |
| Approval store | `ApprovalStore` (L147) with SQLite `pending_actions`, a 24-hour TTL and `PermissionRule` (L107) ([`tools/approval_store.py`][oj-approval-store]). Used by the proactive agent only. | `authorization-approval` and `agent-execution-approval` models in PostgreSQL ([models][a-models-dir]) | Adopt concept (TTL expiry, reusable permission rules) · VERIFIED IN REPOSITORY. Store NOT ADOPTED. | Clear expiry for stale approvals. | Durable approval resumption is not yet built in AIOS. | Standing permission rules need owner scope, revocation and audit. | Track 5, DEFERRED | P1-PRODAUTH. SA (Security). |

### 3.8 Computer & Browser Use (inventory: NOT_IMPLEMENTED)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Browser automation | [`tools/browser.py`][oj-browser]: headless Playwright, shared session, SSRF check on navigation only, no domain allowlist, 5 000-character extract, capability `network:fetch` (optional `browser` extra) | None | Evaluate dependency (Playwright) · DEFERRED. The OpenJarvis tool design is NOT ADOPTED. | A future reviewed browser adapter. | A shared session leaks state between tasks. | AIOS requires a per-run isolated context, a domain allowlist, SSRF checks on every request and redirect, download blocking and confirmation before form submission. | Track 6 | Tracks 1 and 5. PO and desktop decisions. SA (Security, Privacy). |
| Host execution and sandboxes | `shell_exec` (`shell=True`, unsandboxed, env passthrough). `code_interpreter` (AST filter, not a jail; no rlimits on Windows). Container runner (no memory, CPU or pids limits). WASM runner (limits unused). | None | Do not adopt · NOT ADOPTED | — | — | Arbitrary host execution with weak isolation. | — | — |
| Mount allowlisting | [`sandbox/mount_security.py`][oj-mount-security] ("Port of NanoClaw's mount-security.ts") | None | Adopt concept (explicit mount allowlist) · DEFERRED. Provenance licence unverified. | Reference for future file-scope policy. | — | Least-privilege file access. | Track 6 | SA (Security, Legal) |
| SSRF guard | [`security/ssrf.py`][oj-ssrf]: thorough private-range and redirect checks. `http_request` still has a time-of-check/time-of-use window. | Outbound adapters (provider HTTP only today) | Adopt concept · VERIFIED IN REPOSITORY | A checklist for AIOS outbound HTTP (connectors, browser). | DNS rebinding requires resolve-and-pin in Node. | Prevents internal-network access by tools. | Track 6 and Track 8 | SA (Security) |

### 3.9 Workflow Automation (inventory: PARTIALLY_IMPLEMENTED — tab-local only)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Scheduler | `TaskScheduler` ([`scheduler/scheduler.py`][oj-scheduler] L77). SQLite store with once, interval and cron schedules (croniter). Daemon poll thread. No per-task timeout, concurrency guard, approval or missed-run catch-up. | Angular tab-local workflows. No scheduler, backend definitions or worker. | Adopt concept (schedule types, next-run computation) · DEFERRED. Node cron-parser: evaluate dependency later. **NOT ADOPTED:** in-process daemon thread. | A clear schedule model for future backend workflows. | AIOS needs a durable queue or worker, retry and recovery semantics. | Scheduled runs act without the user present. They need pre-approved scopes, budgets and notifications. | Track 6 | Tracks 1 and 5. SA (Security, Operations). PO. |
| Agent-created schedules | `schedule_task` tool lets agents create recurring tasks with no approval (`scheduler/tools.py`) | None | Do not adopt · NOT ADOPTED | — | — | Self-perpetuating autonomous activity. AIOS requires explicit user confirmation for creating a schedule. | — | — |
| Continuous operators | `OperatorManager` ([`operators/manager.py`][oj-operators-manager] L18). TOML manifests (`max_turns=20`, interval 300 s). Built-ins `knowledge_curator`, `news_digest`, `researcher`, `system_monitor`. Disabled by default. | None | Adopt concept (declarative manifest with explicit owner, capability grants and budget) · DEFERRED. End-to-end wiring: NEEDS LOCAL VALIDATION (the static read shows the dry-run path, see 2.4). | A declarative format for future AIOS workflow definitions. | OpenJarvis operators are single-user and file-based. | Operators that browse or summarize external content need egress and injection controls. | Track 6 | Tracks 1 and 5. PO. SA. |
| Workflow engine | `src/openjarvis/workflow/` (present; not read) | Tab-local sequential text workflows | Not assessed · DOCUMENTED ONLY | — | — | — | Track 6 | — |

### 3.10 Desktop & Web Experience (inventory: PARTIALLY_IMPLEMENTED)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Desktop shell | Tauri 2 app at [`frontend/src-tauri/`][oj-tauri]. Crate `license = "MIT"`. Shell, updater and autostart plugins. Keyring. Unscoped shell execute/spawn capability. macOS `app-sandbox=false`. `lib.rs` git-clones the repository and runs `uv sync` and `uv run jarvis serve`. About 77 MB Ollama binary committed under `desktop/`. Updater artifacts disabled. | No desktop runtime. Desktop framework and BFF boundary pending ([desktop BFF decision](../../implementation/AIOS-DESKTOP-BFF-DECISION-RESULT.md)). | Evaluate (Tauri as one candidate framework) · DEFERRED. The OpenJarvis desktop configuration is NOT ADOPTED. | Small native footprint if Tauri is ever chosen. | Must host the Angular app and the local Node.js BFF, not a Python server bootstrapped from git. | Unscoped shell capability and runtime git/uv bootstrap are unacceptable. Code signing and updater integrity are required. | Track 7 | PO (framework). SA (Security, Operations). |
| Web UI | React 19 / Vite / Tailwind / Zustand PWA with `posthog-js`, served as FastAPI static files | Angular + TypeScript | Do not adopt · NOT ADOPTED (Angular preserved) | — | — | — | — | — |
| Local-first serving | Loopback default `127.0.0.1:8000`. `check_bind_safety` refuses a non-loopback bind without an API key. CORS for dev and Tauri origins with credentials. CSP allows `unsafe-inline` and `unsafe-eval`. | Desktop clients authenticate through a local Node.js BFF (PO decision). The BFF is not implemented. | Adopt concept (refuse an unauthenticated non-loopback bind) · VERIFIED IN REPOSITORY. CSP and CORS pattern NOT ADOPTED. | A safe-default bind rule for a future local BFF. | — | A loopback API without authentication is still reachable by local processes and malicious web pages (DNS rebinding, CORS). AIOS requires BFF session, CSRF and origin checks. | Track 7 | P1-PRODAUTH. SA (Security). |
| Energy and savings dashboards | `EnergyDashboard.tsx`, [`server/savings.py`][oj-savings] (modelled constants) | None | Adopt concept (show local-versus-cloud cost) · DEFERRED | User-visible cost transparency. | Figures are modelled, not measured. | — | Track 8 | — |

### 3.11 Security & Privacy (inventory: IMPLEMENTED_WITH_LIMITATIONS)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Capability taxonomy and policy | `Capability` enum: `file:read`, `file:write`, `network:fetch`, `code:execute`, `memory:read`, `memory:write`, `channel:send`, `tool:invoke`, `schedule:create`, `system:admin` (L33). `CapabilityPolicy` (L65) is allow by default. Unknown built-in tools fail closed to `system:admin`. `CapabilitiesConfig.enabled=False`. ([`capabilities.py`][oj-capabilities]) | [`AgentAuthorizationService`][a-agent-contract] (L186). Authorization services (deny by default). `requiredPermissions`. | Adopt concept (vocabulary input for AIOS permissions) · VERIFIED IN REPOSITORY. **NOT ADOPTED:** allow-by-default and disabled-by-default. | A well-scoped permission vocabulary for tools. | Map to AIOS permission naming and grants. | AIOS keeps mandatory, deny-by-default authorization with owner scope. | OJ-A3 | SA (Security) |
| Taint and injection controls | PII/secret taint tagging, taint sinks, `InjectionScanner` fencing of non-local tool output (`ToolExecutor`) | `KnowledgeContextItem.trust = 'UNTRUSTED_REFERENCE'` | Adopt concept · VERIFIED IN REPOSITORY (code path). Effectiveness: NEEDS LOCAL VALIDATION. | Defence in depth for tool output and retrieved content. | Pattern-based scanners produce false positives and negatives. | Must not log the scanned content itself. | OJ-A3, OJ-A4 | SA (Security, Privacy) |
| Security audit | [`security/audit.py`][oj-audit]: SQLite `security_events` with a SHA-256 hash chain (tamper-evident, not tamper-proof). Records no tool arguments. Logger init failure is swallowed (fails open). | `authorization-audit` model (PostgreSQL) | Evaluate concept (hash chaining) · VERIFIED IN REPOSITORY. **NOT ADOPTED:** fail-open audit. | Tamper evidence for audit rows. | Chain maintenance under concurrent PostgreSQL writers. | AIOS audit must fail closed for high-impact actions. | Track 1 | SA (Security, DBA) |
| Credentials | `~/.openjarvis/credentials.toml` (plaintext, mode 0600), exported into `os.environ` ([`core/credentials.py`][oj-credentials]). `http_request` expands environment variables in headers. | Server-side secrets. Track 8 secret lifecycle. | Do not adopt · NOT ADOPTED | — | — | Plaintext secrets. Environment-variable exfiltration through tool headers. | — | — |
| Product analytics | [`analytics/`][oj-analytics]: PostHog with a hard-coded host and project key, about 20 PII redaction regexes. `enabled=False` by default, but `posthog` is a core dependency. | None | Do not adopt · NOT ADOPTED | — | — | Third-party telemetry egress. | — | — |

### 3.12 Integration & Platform Management (inventory: PARTIALLY_IMPLEMENTED)

| Capability | OpenJarvis component (source) | AIOS equivalent | Reuse type · status | Expected benefit | Compatibility risks | Security & privacy | Milestone | Approval / prerequisite |
|---|---|---|---|---|---|---|---|---|
| Connector registry | `ConnectorRegistry` ([`core/registry.py`][oj-registry] L157). Connectors package. | No connector UI or API | Adopt concept (typed registry) · DEFERRED | A seam for future connectors. | Must be DB-backed, versioned and owner-scoped. | Each connector needs a threat model and least-privilege scopes. | Track 8 | Tracks 0–1. SA (Security). |
| Runtime telemetry | `TelemetryStore` (SQLite `telemetry.db`, metrics only, on by default). `InstrumentedEngine`: TTFT, ITL, throughput, energy. `efficiency.py`: MFU, MBU, IPJ. ([`telemetry/`][oj-telemetry]) | [`RagTelemetryEvent`][a-pipeline-contracts] (L51, no content). Health endpoint. Provider metadata. | Adopt concept (metric fields) · VERIFIED IN REPOSITORY. Energy: NEEDS LOCAL VALIDATION. | Comparable latency, throughput and cost metrics per provider. | Metrics must follow the AIOS telemetry schema, not a local SQLite file. | Metric labels must not carry user content. | OJ-A4, OJ-A6 | SA (Privacy, Operations) |
| Supply-chain gates | `.github/security/`: OSV, cargo-deny, Semgrep; time-boxed advisory exceptions (expire 2026-12-16). Ruleset activation recorded a 404, so merge enforcement is not guaranteed. | Repository CI (not assessed here) | Adopt concept (expiring advisory exceptions) · VERIFIED IN REPOSITORY (config). Enforcement: NEEDS LOCAL VALIDATION. | Keeps dependency exceptions reviewable. | — | — | Track 0 or 1 governance | SA (Security) |
| Deployment packaging | `deploy/docker/` (non-root, digest-pinned base, binds 0.0.0.0 inside the container, compose requires an API key, no state volume). `render.yaml`. systemd, launchd and Windows units. | Root Compose (PostgreSQL + Redis) | Adopt concept (digest pinning, non-root) · DEFERRED. No Docker change made. | Hardened image guidance. | — | An ephemeral free-tier deployment loses data. | Track 1 operations | SA (Operations) |

---

## 4. Reuse / adapt / do-not-adopt decision matrix

"Gate" lists what must be true before any implementation work, beyond this documentation.

| # | OpenJarvis item | Decision | Evidence status | AIOS target | Milestone | Gate |
|---|---|---|---|---|---|---|
| D1 | `InferenceEngine` lifecycle and streaming shape | Adapt interface | VERIFIED IN REPOSITORY | `LLMProvider`, `LLMProviderCapabilities`, Python `InferenceService` | OJ-A1 | SA (Architecture). P1-LIVEAI for live calls. |
| D2 | `is_cloud` classification | Adapt interface, as a data-egress locality class | VERIFIED IN REPOSITORY | `LLMModelProfile`, `LLMRouteDecision` | OJ-A1 | SA (Privacy) |
| D3 | Warn-only local→cloud fallback | Do not adopt | VERIFIED IN REPOSITORY | — (AIOS keeps explicit fallback) | — | NOT ADOPTED |
| D4 | Engine auto-discovery and port probing | Adapt (explicit, configured endpoints only) | VERIFIED IN REPOSITORY | `LLMProviderRegistry` health | OJ-A1 | SA (Security) |
| D5 | `ModelSpec` / model catalogue | Adopt concept | VERIFIED IN REPOSITORY | Versioned model catalogue configuration | OJ-A2 | SA (Architecture) |
| D6 | Static pricing table; unknown cost reported as `0.0` | Do not adopt (cost stays "unknown", never zero) | VERIFIED IN REPOSITORY | Versioned pricing configuration | OJ-A2 / OJ-A6 | PO cost policy |
| D7 | `RouterPolicy` / heuristic router | Adopt concept | VERIFIED IN REPOSITORY | `LLMRoutingPolicy` | OJ-A1 | — |
| D8 | Learned, SFT and GRPO routers; trace-based learning | Do not adopt now | DOCUMENTED ONLY | — | DEFERRED | PO. SA (Privacy). |
| D9 | Local runtimes (Ollama, vLLM, llama.cpp, MLX, …) | Evaluate dependency (external server, optional) | NEEDS LOCAL VALIDATION | Optional local provider adapter | OJ-A7 | Local-inference authorization. INFRA. SA. |
| D10 | `RegistryBase[T]` typed registries with duplicate rejection | Adopt concept | VERIFIED IN REPOSITORY | Provider, agent, tool and connector registries | OJ-A2 | SA (Architecture) |
| D11 | Process-global mutable registry | Do not adopt | VERIFIED IN REPOSITORY | — | — | NOT ADOPTED |
| D12 | `AgentContext` / `AgentResult` | Adapt interface (turns, tool results) | VERIFIED IN REPOSITORY | `AgentRequest` / `AgentResponse` | OJ-A2 | P1-AGENT-PUBLIC for exposure |
| D13 | `LoopGuard` | Adopt concept | VERIFIED IN REPOSITORY | `AgentExecutionLimits` | OJ-A3 | SA (Architecture) |
| D14 | `ToolSpec` metadata | Adapt interface | VERIFIED IN REPOSITORY | `AgentCapability`, `AgentCapabilityLimits` | OJ-A3 | SA (Security) |
| D15 | `ToolExecutor` gate order | Adopt concept (authorization mandatory) | VERIFIED IN REPOSITORY | Agent execution state machine | OJ-A3 | SA (Security) |
| D16 | Capability enum | Adopt concept (vocabulary) | VERIFIED IN REPOSITORY | AIOS permission catalogue | OJ-A3 | SA (Security) |
| D17 | Allow-by-default and disabled-by-default capability policy | Do not adopt | VERIFIED IN REPOSITORY | — | — | NOT ADOPTED |
| D18 | Taint tagging and injection-scanner fencing | Adopt concept | VERIFIED IN REPOSITORY (code). Efficacy NEEDS LOCAL VALIDATION. | Tool and retrieval output handling | OJ-A3 / OJ-A4 | SA (Security) |
| D19 | SSRF guard | Adopt concept | VERIFIED IN REPOSITORY | Future outbound adapters | Track 6 / Track 8 | SA (Security) |
| D20 | Chunking strategy | Adopt concept | VERIFIED IN REPOSITORY | `DeterministicKnowledgeChunker` (future version) | Track 4 | P1-RAG |
| D21 | Reciprocal Rank Fusion | Adopt concept (fuse by chunk ID and version) | VERIFIED IN REPOSITORY | `RetrievalStrategy` / `RetrievalReranker` | OJ-A5 | P1-RAG, P1-DBROLE |
| D22 | SQLite, FAISS, ColBERT, BM25 and in-memory backends as durable stores | Do not adopt | VERIFIED IN REPOSITORY (SQLite, hybrid). Others DOCUMENTED ONLY. | — (PostgreSQL + native pgvector) | — | NOT ADOPTED |
| D23 | Context injection into the system role | Do not adopt (budget and trust-tier concepts adopted, see 3.1) | VERIFIED IN REPOSITORY | `ContextCompositionService` | Track 3/4 | NOT ADOPTED (system-role injection) |
| D24 | `TraceStep` / `StepType` taxonomy and event types | Adopt concept | VERIFIED IN REPOSITORY | AIOS telemetry and audit events | OJ-A4 | SA (Privacy) |
| D25 | Full-content `TraceStore` / `TraceCollector` | Do not adopt | VERIFIED IN REPOSITORY | — | — | NOT ADOPTED |
| D26 | Telemetry metrics (TTFT, ITL, tokens, cost) | Adopt concept | VERIFIED IN REPOSITORY | Telemetry and evaluation schema | OJ-A4 / OJ-A6 | SA (Operations) |
| D27 | Energy monitoring (NVML, amdsmi, zeus, RAPL) | Evaluate later | NEEDS LOCAL VALIDATION | — | DEFERRED | INFRA (hardware) |
| D28 | Evaluation harness structure | Adopt concept | VERIFIED IN REPOSITORY (structure) | Offline evaluation harness | OJ-A6 | P1-LIVEAI for live or judge runs |
| D29 | Scheduler and operators | Adopt concept | VERIFIED IN REPOSITORY (static). Runtime NEEDS LOCAL VALIDATION. | Workflow Automation backend | DEFERRED (Track 6) | Tracks 1 and 5. PO. SA. |
| D30 | Approval store with TTL and permission rules | Adopt concept | VERIFIED IN REPOSITORY | AIOS approval models | DEFERRED (Track 5) | P1-PRODAUTH |
| D31 | Browser tool (Playwright) | Evaluate dependency; tool design not adopted | VERIFIED IN REPOSITORY | Computer & Browser Use | DEFERRED (Track 6) | SA (Security, Privacy) |
| D32 | Shell, code interpreter, CodeAct, Claude Code, OpenHands | Do not adopt | VERIFIED IN REPOSITORY | — | — | NOT ADOPTED |
| D33 | Tauri desktop configuration | Do not adopt (Tauri itself is a framework candidate only) | VERIFIED IN REPOSITORY | Desktop & Web | DEFERRED (Track 7) | PO framework decision |
| D34 | React frontend | Do not adopt | VERIFIED IN REPOSITORY | — (Angular preserved) | — | NOT ADOPTED |
| D35 | PostHog analytics, channels, mining, community skills, auto-installers | Do not adopt | VERIFIED IN REPOSITORY | — | — | NOT ADOPTED |
| D36 | Plaintext credential file | Do not adopt | VERIFIED IN REPOSITORY | — | — | NOT ADOPTED |
| D37 | Hash-chained security audit | Evaluate concept | VERIFIED IN REPOSITORY | `authorization-audit` | Track 1 | SA (Security, DBA) |
| D38 | Expiring advisory exceptions in CI | Adopt concept | VERIFIED IN REPOSITORY (config) | AIOS CI governance | Track 0/1 | SA (Security) |
| D39 | OpenJarvis as an embedded runtime or second backend | Do not adopt | — | — (AIOS remains the source of truth) | — | NOT ADOPTED |

---

## 5. Detailed inference-engine comparison

### 5.1 Contract comparison

| Dimension | OpenJarvis (pinned source) | AIOS today (source) | Gap / recommendation |
|---|---|---|---|
| Core call | Synchronous `generate(messages, *, model, temperature=0.7, max_tokens=1024, **kwargs) -> Dict` returning `content` and `usage` ([`engine/_stubs.py`][oj-engine-stubs] L65–L74) | Async `generate(request)` with a typed request and response ([`llm.provider.ts`][a-llm-provider] L12) | AIOS is already stronger (typed, async). Keep it. |
| Streaming | Abstract async `stream()` yields strings (L77). `StreamChunk {content, tool_calls, finish_reason, usage, content_blocks, tool_results}` (L18). The default `stream_full()` wraps `stream()` and ends with `finish_reason="stop"` and no usage (L90–L112). | No stream method. `streaming` is a capability flag only ([`llm.types.ts`][a-llm-types] L55). | Add an optional streaming method whose final chunk carries usage and finish reason (OJ-A1). Enable only after P1-LIVEAI. |
| Health | Abstract synchronous `health() -> bool` (L119) | Optional `healthCheck?()` (L13). Provider endpoint reports `not_checked`. | Define health semantics: configured, reachable, authenticated, model available. Operator-triggered only. |
| Model listing | Abstract `list_models()`. `merge_discovered_models` adds discovered IDs to the catalogue. | Model profiles are configuration-driven ([`llm-routing.types.ts`][a-llm-routing-types] L6) | Allow listing for display and validation only. Never auto-enable discovered models. |
| Capability flags | `can_serve(model)` (defaults to `True`). `ResponseFormat` for structured output. | `LLMProviderCapabilities {chat, streaming, vision, toolCalling, structuredOutput, embeddings}` | AIOS flags are richer. Add per-model `canServe` validation without a default `True`. |
| Locality | `is_cloud: bool` | Not modelled explicitly | Add a locality class: LOCAL_DEVICE, SELF_HOSTED, or THIRD_PARTY_CLOUD. Routing and fallback policies must use it. |
| Errors | `EngineConnectionError`, `EngineContextLengthError` ([`_base.py`][oj-engine-base]) | Typed codes `LLM_PROVIDER_UNAVAILABLE`, `LLM_TIMEOUT`, `LLM_RATE_LIMITED`, … ([`llm.router.ts`][a-llm-router]) | Add a context-length-exceeded code that is **not** fallback-eligible by default. Retrying to a larger-context model is allowed only within the same locality class and only if the policy permits it. |
| Token estimate | `estimate_prompt_tokens` at about 4 characters per token | Character-based limits | Use estimates only for pre-checks. Record provider-reported usage as the source of truth. |
| Lifecycle | `prepare()`, `close()` | None | Add optional warm-up and close methods for local runtimes (model load and unload). |
| Discovery | `discover_engines` probes all engines concurrently (L122) | Registry of configured providers ([`llm.registry.ts`][a-llm-registry]) | Keep configured-only. Probing is NOT ADOPTED. |
| Multi-engine | `MultiEngine` maps models to engines and raises for unknown non-cloud models ([`multi.py`][oj-engine-multi]) | `LLMProviderRouter` plus routing policy | AIOS is equivalent. The fail-on-unknown behaviour matches AIOS expectations. |
| Instrumentation | `InstrumentedEngine` wrapper: TTFT, ITL, throughput, energy | Router fallback metadata. No TTFT or ITL. | Add TTFT, total latency, token usage and cost fields to telemetry (OJ-A4 and OJ-A6). Energy is DEFERRED. |
| Cost | Static `PRICING` per 1M tokens. `estimate_cost` returns `0.0` for unknown models ([`cloud.py`][oj-engine-cloud]). | Cost and SLO "need review" (inventory) | Versioned pricing configuration. Unknown cost recorded as `null`. Budgets fail closed on unknown cost when a budget is set. |

### 5.2 Fallback policy comparison

| Situation | OpenJarvis behaviour | AIOS current behaviour | AIOS recommendation |
|---|---|---|---|
| Explicitly requested engine or provider unavailable | Not substituted | Primary → fallback only for unavailable, timeout or rate-limited errors, at most 2 attempts, metadata recorded | Keep |
| Default engine unavailable | Prefers the same `is_cloud` class, **may cross local→cloud with a log warning** | Fallback provider is configured explicitly | Crossing locality classes requires an explicit `allowEgressCrossing` policy (default **false**), a route-decision record and an audit event |
| Context length exceeded | Raises `EngineContextLengthError` | Not distinguished | Not fallback-eligible by default |
| Authentication or configuration error | Engine-specific | Not fallback-eligible | Keep |
| Unknown model on a local engine | `MultiEngine` raises | Policy rejects | Keep |

### 5.3 Local inference placement options (decision deferred to OJ-A1)

| Option | Description | Fit with AIOS boundaries | Recommendation |
|---|---|---|---|
| A. Node provider → local OpenAI-compatible server | A new `LLMProvider` adapter targets an operator-run local runtime (Ollama, llama.cpp server, vLLM, LM Studio) over HTTP | Keeps the LLM gateway, routing, audit and authorization in the Node API. No change to the Python boundary. | **Preferred** for chat and generation. |
| B. Python AI engine hosts the local model | Extend `ModelRegistry` / `BaseModel` / `InferenceService` ([`registry.py`][a-py-registry] L9) with a local-LLM model type, exposed through the existing Node→Python integration ([architecture](../../architecture/NODE-PYTHON-INTEGRATION.md)) | Preserves the boundary, but the Python engine is deterministic today and `detect_device` defaults to CPU with GPU disabled | Reserve for embeddings or ML workloads that need in-process control. Requires architecture approval. |
| C. Embed OpenJarvis as a runtime | Run `jarvis serve` beside AIOS | Creates a duplicate backend, persistence and auth surface | **NOT ADOPTED** |

---

## 6. Memory and RAG comparison

### 6.1 Pipeline stage comparison

| Stage | OpenJarvis (pinned source) | AIOS current (P1-C03 PARTIAL) | AIOS intended (Track 4, blocked) | Recommendation |
|---|---|---|---|---|
| Ingestion formats | Ingest pipeline and connectors (`ingest.py`; not read: DOCUMENTED ONLY) | TXT, Markdown, JSON, CSV only | Further formats only through a separate spec | No change. Each new parser needs its own security review. |
| Chunking | Whitespace-token windows (512/64, minimum 50), paragraph-aware, re-validated ([`chunking.py`][oj-chunking]) | Deterministic character-based chunker ([`deterministic.chunker.ts`][a-chunker]) | Versioned chunking strategy linked to embedding identity | Adopt paragraph-boundary and minimum-floor concepts in a future, **versioned** chunker (D20). |
| Embedding | Dense backend and embedding helpers (`dense.py`, `embeddings.py`; not read) | [`EmbeddingProvider`][a-embedding-types] (L53), [`EmbeddingProviderRegistry`][a-embedding-registry] (L4). Memory vectors stored as JSONB arrays, no pgvector similarity. | Embedding identity and versioning spec. Native pgvector persistence. | No OpenJarvis reuse. Track 4 defines identity and versioning. |
| Durable storage | Per-user SQLite / FAISS / ColBERT / BM25 files under `~/.openjarvis` | PostgreSQL (Sequelize) for sources, documents, versions and chunks | PostgreSQL + native pgvector with a restricted role | **NOT ADOPTED** (D22). No in-memory-only or file-only vector backend. No JSONB similarity bypass. |
| Sparse retrieval | SQLite FTS5 with BM25 ranking via the Rust extension ([`sqlite.py`][oj-sqlite-mem]) | Metadata filters and title filtering only. No semantic retrieval. | PostgreSQL full-text search (candidate) | Design candidate for the sparse leg of hybrid retrieval. |
| Dense retrieval | FAISS / dense backends (DOCUMENTED ONLY) | None | pgvector ANN or exact search | Track 4. |
| Fusion | RRF, `k=60`, per-list weights, over-fetch `top_k×3`, deduplication by **content string**, in-memory ID map ([`hybrid.py`][oj-hybrid]) | None | `RetrievalStrategy` / `RetrievalReranker` ([`pipeline.contracts.ts`][a-pipeline-contracts]) | Adopt RRF with the adaptations in 6.2 (D21). |
| Authorization and scoping | None (single local user) | Owner-scoped routes and queries. `KnowledgeScopeAuthorization` ([`knowledge.contracts.ts`][a-knowledge-contracts] L137). | Authorized search with owner, scope and current version | AIOS model retained. Filters run inside each retrieval leg. |
| Context assembly | Facts and documents merged into the **system** message. Whitespace-token budget. Trust-tier filtering. ([`context.py`][oj-context]) | `ContextCompositionService`. `KnowledgeContextItem` with trust `UNTRUSTED_REFERENCE` and `citation`. Not prompt-wired. | Knowledge→Assistant integration after Track 4 | Adopt the budget split and fail-closed trust tiers. Keep retrieved text out of the system role (D23). |
| Citation | `[Source: <source>]` text prefix | No real citations | Citation records with document version, chunk ID and offset | OpenJarvis attribution NOT ADOPTED as a citation mechanism. |
| Telemetry | `MEMORY_STORE` / `MEMORY_RETRIEVE` events. `MEMORY_RETRIEVE` payloads include the **raw query**. | [`RagTelemetryEvent`][a-pipeline-contracts] (L51) carries no content | Same | Keep the AIOS content-free event. Never publish raw queries in events. |
| Deletion and versioning | `delete(doc_id)` and `clear()`. The hybrid ID map is lost on restart, so dense-side deletes can silently fail afterwards. | Document versions. Archive. | Version-aware vector lifecycle | Deletion must be transactional across all indexes in PostgreSQL. |

### 6.2 RRF adaptation for PostgreSQL full-text search + native pgvector (design note for OJ-A5)

RRF is a well-known, dependency-free ranking formula:

> RRF(d) = Σᵢ wᵢ / (k + rankᵢ(d)), commonly with k = 60.

OpenJarvis's implementation confirms the formula ([`hybrid.py`][oj-hybrid] L12–L68). Adopting the *concept* needs no OpenJarvis code. The AIOS adaptation must:

1. **Fuse by identity, not content.** Key results by `(chunkId, documentVersionId)`. OpenJarvis keys by the exact content string, which would merge identical chunks from different documents or owners and corrupt citations.
2. **Filter before ranking.** Apply owner, scope, `currentVersionOnly` and authorization predicates inside each SQL leg, as already required by [`RetrievalQuery`][a-knowledge-contracts] (L126), so fused ranks never reflect unauthorized rows.
3. **Bound over-fetch.** Derive each leg's candidate count from `RagLimits.maxTopK` and `retrievalTimeoutMs`, not an unbounded multiplier.
4. **Make output deterministic.** Break ties by `chunkId` so repeated queries return a stable order for tests and citations.
5. **Record provenance.** Store per-leg ranks and the fused score in `RetrievalResult.provenance` for explainability. Never store query text in telemetry.
6. **Persist state only in PostgreSQL.** No process-local ID maps.
7. **Evaluate before enabling.** Use a labelled retrieval set (Track 4 "retrieval evaluation") to compare sparse-only, dense-only and fused results before turning hybrid on.

Status: **DEFERRED**. Prerequisites:

- P1-RAG: compatible pgvector provisioned.
- P1-DBROLE: restricted role verified.
- Embedding identity and versioning spec.
- DBA and Security approval.

### 6.3 Memory versus knowledge separation

- OpenJarvis treats durable facts and retrieved documents as two inputs to a single injected system message.
- AIOS keeps **user memory** (Memory & Context Engine) and **knowledge documents** (Knowledge Studio) as separate owner-scoped stores with different lifecycles (review, correction and archive versus versioned documents).
- AIOS should adopt the idea of a *reserved budget share* between the two when both are eventually prompt-wired, without merging them.

### 6.4 Effect on P1-C03

None. Every P1-C03 limitation listed in section 1 remains open. The concepts above are inputs to Track 4 design work; they are not implementation.

---

## 7. Registry, agent and tool design comparison

### 7.1 Registries

| Dimension | OpenJarvis `RegistryBase[T]` ([`core/registry.py`][oj-registry]) | AIOS registries | Recommendation |
|---|---|---|---|
| Typing | Generic base with one subclass per kind. Storage is isolated per subclass. | Separate registries: [`LLMProviderRegistry`][a-llm-registry], [`EmbeddingProviderRegistry`][a-embedding-registry], [`PromptRegistry`][a-prompt-registry] (L52), [`InMemoryAgentRegistry`][a-agent-registry], [`CapabilityRouter`][a-capability-router] (L175), DB-backed agent catalogue | Adopt a shared convention (not a shared global object): one typed registry per kind. |
| Registration | Decorator at import time. Duplicate keys rejected. | Explicit registration at composition | Keep explicit registration at the composition root. Adopt duplicate rejection everywhere. |
| Lookup failure | `get()` raises `KeyError` | Typed errors | Use typed "not registered" errors. Never fall back to a default implementation silently. |
| Mutability and scope | Process-global, mutable. `clear()` available. | Instance-scoped services | Registries are immutable after bootstrap. Reset only in tests through dependency injection, never a global `clear()`. |
| Versioning | None | `AgentDefinition` is versioned. Capabilities carry `contractVersion`. | Keys are `(id, version)` for agents, tools and prompts. |
| Ownership and authorization | None | Owner scope PLATFORM / USER / TENANT. Authorization services. | User or tenant entries live in the PostgreSQL catalogue. Resolution for a user request passes through authorization. |
| Persistence | In memory | Platform registries in memory. Agent catalogue in PostgreSQL. | Platform-built-in adapters stay in code. User-visible catalogue entries stay in PostgreSQL. |

### 7.2 Agent contract mapping

| OpenJarvis | AIOS ([`agent.contract.ts`][a-agent-contract]) | Notes |
|---|---|---|
| `BaseAgent(engine, model, …)` | `AgentModelConfiguration` (L111: `providerPreference`, `modelPreference`, `routingPolicyRef`, `generation`, `timeoutMs`, `resourceBudgetRef`) | AIOS agents never hold a provider directly. Calls go through the LLM router. |
| `capability_policy=None` (RBAC off) | `AgentAuthorizationService` (L186). Mandatory. | NOT ADOPTED: optional policy. |
| `AgentContext.conversation` | `AgentRequest` (L150) input and conversation reference | — |
| `AgentContext.tools` | Capabilities resolved from `AgentDefinition` (L123) and authorized per request | Tools are never passed in by the caller unverified. |
| `AgentContext.memory_results` | Authorized context references (`KnowledgeContextItem`, memory items) | Untrusted reference handling (section 6). |
| `AgentContext.metadata` | `requestId`, `executionId`, deadline, `resourceBudgetRef`, `authorizationContextRef` | — |
| `AgentResult.content` | `AgentResponse` (L173) output | — |
| `AgentResult.tool_results` | Proposed: bounded step-outcome summary (status, capability ID, duration, error code), without raw payloads | OJ-A2 / OJ-A3 proposal |
| `AgentResult.turns` | Steps used, against `maxSteps` | — |
| `ToolUsingAgent.max_turns=10`, `LoopGuard` | `AgentExecutionLimits` (L60). Proposed loop-guard fields. | OJ-A3 proposal |

### 7.3 Tool specification mapping

| OpenJarvis `ToolSpec` ([`tools/_stubs.py`][oj-tool-stubs] L120) | AIOS `AgentCapability` / limits ([`agent.contract.ts`][a-agent-contract] L95, L101) | Adaptation |
|---|---|---|
| `name` | `capabilityId` | Versioned with `contractVersion` |
| `description` | Catalogue description | Reviewed text only. It is prompt content. |
| `parameters` (JSON Schema) | `inputSchema` | — |
| — | `outputSchema` | AIOS is stronger. Keep it. |
| `category` | Proposed risk class (read, write, external egress, host or high impact) | Drives confirmation and audit level |
| `cost_estimate` | Budget units (`AgentExecutionBudget`) | Unknown cost fails closed when a budget applies |
| `latency_estimate` | Advisory only | Must not replace `timeoutMs` |
| `requires_confirmation` (default `False`) | Approval policy derived from the risk class | Default to confirmation for write, egress and high-impact classes |
| `timeout_seconds` (default 30) | `limits.timeoutMs` | Adapters must honour real cancellation |
| `required_capabilities` | `requiredPermissions` | Map the OpenJarvis vocabulary (D16) onto AIOS permission names |
| `metadata` | Catalogue metadata | No secrets |

### 7.4 Proposed AIOS tool-invocation gate order (concept for OJ-A3)

This is a proposal derived from the OpenJarvis `ToolExecutor` order and reconciled with the existing AIOS execution states. It is not an implemented behaviour. Each step shows its AIOS state where one exists.

1. **Validate (VALIDATING).** Check the schema and `maxInputBytes`.
2. **Authorize (AUTHORIZATION_PENDING).** Check owner scope and capability authorization. Mandatory; there is no "policy is None" bypass.
3. **Check limits.** Apply rate, concurrency (2 per principal) and budget checks.
4. **Check data egress and taint.** Compare the data classification against the tool's locality.
5. **Confirm (APPROVAL_REQUIRED).** Ask for confirmation according to the risk class. Fail closed when no interactive approval channel exists.
6. **Persist pre-execution security audit (before READY → RUNNING).** Recheck current authorization and action-bound approval after any wait, then durably write an authorized invocation-intent record. Include the pseudonymous owner, execution/step/attempt identifiers, capability/version and authorization/approval references; no raw arguments or results. Require a positive persistence acknowledgement before invoking the tool. A missing sink, write failure, timeout or uncertain acknowledgement blocks execution; an asynchronous telemetry event or queued write is not sufficient. This record proves permission and intent, not that the action occurred.
7. **Execute (RUNNING).** Only after step 6 succeeds, run with bounded execution and real cancellation. Preserve failures, timeouts and cancellations for outcome recording.
8. **Handle output.** Apply the output size limit (`maxOutputBytes`), taint tagging and untrusted-content fencing.
9. **Persist outcome security audit.** Append a separate record linked to the pre-execution record and the same invocation attempt, including success, failure, output rejection, timeout, cancellation or an uncertain side-effect outcome as applicable. Record bounded status/error metadata and optional salted hashes, not raw payloads; do not overwrite the intent record. Finalization must attempt this write even when execution or output handling fails. If the outcome write fails, explicitly report the audit failure and any side-effect uncertainty, stop further tool dispatch and automatic action retries, and require reconciliation. A failed outcome write cannot undo an action that already occurred and must never be reported as a rollback.
10. **Check for loops.** Run the loop-guard evaluation before the next step; a subsequent invocation repeats all gates.

**Required acceptance evidence for the future OJ-A3 implementation (not run in this assessment):**

- Missing, failed, timed-out or unacknowledged pre-execution audit writes cause **zero tool invocations**, including for high-impact actions.
- Successful persistence of the intent record precedes entry to RUNNING and the first adapter call; enqueueing an event alone does not pass the gate.
- Success, execution failure, output rejection, timeout and cancellation each produce a distinct outcome record correlated to the original intent and invocation attempt.
- Failure to persist an outcome leaves the intent intact, surfaces an audit failure, blocks further dispatch/retry, and does not claim that a completed side effect was undone.

---

## 8. Trace and observability recommendations

### 8.1 OpenJarvis trace and event model (VERIFIED IN REPOSITORY)

- **Types.** `StepType` (`route`, `retrieve`, `generate`, `tool_call`, `respond`), `TraceStep` and `Trace` ([`core/types.py`][oj-types] L37, L238, L254). A `Trace` holds the full query, result and messages.
- **Event bus.** `EventBus` is a synchronous, in-process singleton ([`core/events.py`][oj-events] L105). Its event types cover inference, tool, memory, trace, security, scheduler, workflow, agent, operator and feedback. `INFERENCE_END` payloads carry full content and tool calls. `MEMORY_RETRIEVE` payloads carry the raw query ([`hybrid.py`][oj-hybrid], [`sqlite.py`][oj-sqlite-mem]).
- **Collector.** `TraceCollector` ([`traces/collector.py`][oj-trace-collector] L14) wraps an agent and subscribes to inference, tool-call and memory-retrieve events. It stores full content, tool calls, tool results and messages, with **no redaction, owner or user identifier**.
- **Store.** `TraceStore` ([`traces/store.py`][oj-trace-store] L130) uses SQLite tables `traces` (full query, result, messages, metadata) and `trace_steps` (input and output JSON), plus an FTS5 index over query, result and agent. It is append-only with **no retention**; the source comments say operators prune by hand.
- **Telemetry.** `TelemetryStore` (SQLite `telemetry.db`) holds metrics only (no prompt text) and is on by default. `TelemetryRecord` has about 45 fields ([`core/types.py`][oj-types] L148).

### 8.2 AIOS position

AIOS already has:

- A content-free [`RagTelemetryEvent`][a-pipeline-contracts] (L51) with `requestId`, `executionId`, optional `userReference`, scope, result count, latency, status and error code.
- Router fallback metadata.
- Authorization audit models.

The [security and privacy baseline](../06-security/SECURITY-AND-PRIVACY.md) governs redaction, access control and retention. The [master roadmap](../08-roadmap/MASTER-ROADMAP.md) notes that the configured 365-day audit-expiry default is **not** an approved retention policy.

### 8.3 Recommendations (OJ-A4: trace and telemetry privacy policy; documentation first)

1. **Adopt the step taxonomy (D24).** Use route, retrieve, generate, tool call and respond as AIOS trace step kinds, extending the existing `rag.*` event naming style. Event names are proposals for OJ-A4.
2. **Fields allowed by default:**
   - `requestId`, `executionId`, step kind.
   - Start and end times, duration, status, error code.
   - Provider ID, model ID, locality class.
   - Token counts, cost (or `null`), fallback metadata.
   - Policy and approval decision IDs, result counts.
   - Optional salted content hashes for correlation.
3. **Prohibited by default:**
   - Prompt or response text, retrieved chunk text and query text.
   - Tool arguments and results, file contents, credentials.
   - Free-form error messages that may echo user input.
4. **Optional content capture** is **DEFERRED**. It is allowed only as an explicit, time-boxed, owner-consented diagnostic mode with:
   - Redaction.
   - Encryption at rest.
   - Restricted operator access with audited reads.
   - Short approved retention.

   It needs Privacy and Security approval.
5. **Ownership and access.** Every record carries a pseudonymous owner reference, as `RagTelemetryEvent.userReference` already does. Access is limited to the owner and authorized operators, and trace reads are themselves audited.
6. **Retention.** An approved retention period with automated deletion. "Prune by hand" is NOT ADOPTED.
7. **Delivery semantics:**
   - Telemetry is asynchronous and non-blocking; a telemetry failure must not fail a user request.
   - **Security audit for high-impact actions fails closed before execution.** As specified in section 7.4, require a successful, durably acknowledged pre-execution invocation-intent write before dispatch. Audit initialization/write failure, timeout or uncertain acknowledgement means the tool is not invoked. Best-effort telemetry or an in-memory queue is not an audit substitute. OpenJarvis's fail-open audit initialization is NOT ADOPTED.
   - **Keep a separate outcome record.** Append the correlated result after execution, including failures and uncertain effects, without replacing the intent. If this write fails after an action, surface the audit failure, stop further dispatch and automatic action retries, and reconcile the outstanding intent. Do not claim that failing closed after the fact prevented or reversed the action. Both records follow the same privacy, access and retention policy.
8. **No full-text index over trace content** (D25).
9. **No training or learning from traces** (D8) without a separate consent and privacy decision.

### 8.4 Evaluation, cost and energy metrics (OJ-A6)

| Metric | OpenJarvis source | Status | AIOS use |
|---|---|---|---|
| TTFT, inter-token latency, throughput | `InstrumentedEngine` ([`telemetry/`][oj-telemetry]) | VERIFIED IN REPOSITORY | Streaming quality SLOs once streaming exists |
| Tokens in and out, cost | `TelemetryRecord`. `PRICING` / `estimate_cost` ([`cloud.py`][oj-engine-cloud]). | VERIFIED IN REPOSITORY | Budget and cost reporting. Unknown cost is `null`. |
| MFU, MBU, IPJ | `telemetry/efficiency.py`; FLOPs are modelled | VERIFIED IN REPOSITORY (formulas). Values modelled. | DEFERRED. Only relevant to local inference. |
| Energy | NVML, amdsmi, zeus (Apple), RAPL (returns 0 silently on `PermissionError`), opt-in TDP estimate. `gpu_metrics` and `allow_energy_estimates` default to `False`. Tests mock hardware. | NEEDS LOCAL VALIDATION | DEFERRED (D27) |
| Evaluation scores | `evals/`: about 41 scorers, about 45 datasets. `LLMJudgeScorer` defaults to a cloud judge. JSONL output includes model answers. A research pass flagged possibly-zero energy fields for one backend (unverified). | VERIFIED IN REPOSITORY (structure). Behaviour NEEDS LOCAL VALIDATION. | Offline harness schema. Live or judge runs need P1-LIVEAI. Datasets need licence review. |

---

## 9. Security, licensing and dependency risks

### 9.1 Licensing and provenance

| Item | Finding (pinned commit) | Risk | Required action before any code reuse |
|---|---|---|---|
| Root licence | Apache-2.0, "Copyright 2025 The OpenJarvis Authors" ([LICENSE][oj-license], [`pyproject.toml`][oj-pyproject] L15) | Permissive. Requires keeping licence and copyright notices and marking modified files. Includes a patent grant with a termination clause. | Legal review. Attribution and modification notices. Add to the AIOS third-party notices. |
| Per-file headers | No licence or SPDX headers. Files start with docstrings. No `NOTICE` file. | Per-file provenance rests on repository-level licensing and contributor history (not reviewed) | Provenance review of each file considered |
| Derived code | "Adapted from IPW" in `core/registry.py`, `engine/_stubs.py`, `agents/_stubs.py`, `core/events.py`. "Port of NanoClaw's mount-security.ts" in `sandbox/mount_security.py`. | Upstream licences **unverified**. These are exactly the most reusable interface files. | Do not copy until upstream licences are verified. Concept reuse only (this assessment). |
| Desktop crate | `frontend/src-tauri/Cargo.toml` declares `license = "MIT"` | Conflicts with the root Apache-2.0 | Not applicable (NOT ADOPTED) |
| Other manifests | `frontend/package.json` is private with no licence field. Some Rust crates (`openjarvis-security`, `openjarvis-python`) have no licence field. | Ambiguous licensing | Not applicable |
| Bundled Node components | WhatsApp Baileys bridge (`^7.0.0-rc.9`, no licence field, release candidate). `claude_code_runner` depends on `@anthropic-ai/claude-agent-sdk` 0.3.237 (licence terms unverified, likely proprietary). | Licence and supply-chain risk | NOT ADOPTED |
| Datasets and models | Evaluation datasets and local model weights carry their own licences | Unverified | Review per item if ever used |

### 9.2 Dependency risks

| Area | Finding | Risk to AIOS |
|---|---|---|
| Core requirements | `nvidia-ml-py`, `psutil`, `posthog`, `openai`, `httpx`, `datasets`, `aiohttp`, `python-telegram-bot`, `lxml`, `websockets`, `croniter>=2.0`. Mostly `>=` floors. | Heavy and loosely pinned. Importing OpenJarvis would pull analytics and messaging libraries into the AI engine. NOT ADOPTED as a dependency. |
| Extras | vLLM, LiteLLM (pinned `==1.109.1` after a supply-chain incident), FAISS, ColBERT (torch), Playwright, DSPy, OpenHands, 20+ channels, signing, WASM and Docker sandboxes, FastAPI server, energy and evaluation trackers | Each extra is a separate supply-chain surface. Only Playwright (Track 6) and a local runtime (OJ-A7) are candidates for evaluation. |
| Native extension | Memory backends require the `openjarvis_rust` extension (`rustc >= 1.88`) | Build-toolchain dependency. Windows build not validated. |
| Python range | `>=3.11,<3.14` | Must be checked against the AIOS AI-engine runtime before any evaluation (NEEDS LOCAL VALIDATION) |
| Maturity | Development status Alpha. Fast-moving default branch. | Any future reference must pin a commit, as this assessment does |
| Supply-chain gates | OSV, cargo-deny and Semgrep under `.github/security/`. Advisory exceptions expire 2026-12-16. Ruleset activation recorded a 404, so merge enforcement is not guaranteed. | Good pattern; enforcement unverified |

### 9.3 Security findings relevant to AIOS design

| # | Finding | Evidence status | AIOS control |
|---|---|---|---|
| S1 | Capability policy allows by default and RBAC is off by default (`CapabilitiesConfig.enabled=False`). Only the `shared` and `server` profiles deny by default. | VERIFIED IN REPOSITORY | Mandatory, deny-by-default authorization (unchanged) |
| S2 | `shell_exec` uses `shell=True`, runs on the host unsandboxed, and can pass environment variables through | VERIFIED IN REPOSITORY | NOT ADOPTED. No host execution without a Track 6 design and approval. |
| S3 | `http_request` expands environment variables in headers. SSRF check has a time-of-check/time-of-use window. | VERIFIED IN REPOSITORY | Never expand secrets into tool inputs. Resolve-and-pin DNS. |
| S4 | `code_interpreter` relies on an AST filter (not a jail) and has no rlimits on Windows. Container runner has no memory, CPU or pids limits. WASM limits are unused. | VERIFIED IN REPOSITORY. Windows behaviour NEEDS LOCAL VALIDATION. | NOT ADOPTED |
| S5 | Plaintext credential file exported into `os.environ` | VERIFIED IN REPOSITORY | NOT ADOPTED. Server-side secret lifecycle (Track 8). |
| S6 | Audit-logger initialization failure is swallowed. The audit chain is tamper-evident only. | VERIFIED IN REPOSITORY | Fail closed for high-impact audit (section 8.3) |
| S7 | Full-content traces with no retention. Raw queries in memory events. | VERIFIED IN REPOSITORY | Section 8.3 policy |
| S8 | Retrieved content injected into the system role | VERIFIED IN REPOSITORY | Keep untrusted reference handling (D23) |
| S9 | Agents can create recurring schedules without approval | VERIFIED IN REPOSITORY | Require confirmation for creating schedules (Track 6) |
| S10 | Desktop shell has an unscoped shell execute/spawn capability, macOS `app-sandbox=false`, runtime `git clone` and `uv sync`, a committed binary, and updater artifacts disabled | VERIFIED IN REPOSITORY (configuration). Runtime NEEDS LOCAL VALIDATION. | NOT ADOPTED. Track 7 desktop security review. |
| S11 | Server CSP allows `unsafe-inline` and `unsafe-eval`. CORS with credentials for dev and Tauri origins. The API key is optional on loopback. | VERIFIED IN REPOSITORY | BFF session, CSRF and origin controls (PO decision). Strict CSP. |
| S12 | Analytics client hard-codes a host and project key (disabled by default) | VERIFIED IN REPOSITORY | NOT ADOPTED |
| S13 | A `vllm-pearl-mining` engine is auto-registered during discovery | VERIFIED IN REPOSITORY | NOT ADOPTED |
| S14 | Good patterns: SSRF guard, fail-closed non-interactive confirmation, loop guard, trust-tier quarantine, bind-safety check, digest-pinned non-root image | VERIFIED IN REPOSITORY | Adopt as concepts (D13, D15, D19, D23, section 3.10) |

### 9.4 Privacy implications

- **"Local-first" in OpenJarvis does not mean data stays local.** Cloud engines, the default cloud LLM judge, the W&B and Sheets trackers, and the optional PostHog client all send data off-host.
- AIOS must treat every provider and tool as having a **data-egress classification**, with explicit owner or admin policy before any crossing (D2, D3).
- OpenJarvis has a single-user trust model: no owner IDs in traces, memory or registries. No OpenJarvis store may hold AIOS multi-user data.

### 9.5 Conditions for any future code reuse (not authorized by this document)

1. A Product Owner and Architecture decision naming the specific files and their purpose.
2. Legal review of Apache-2.0 obligations, plus **upstream licence verification** for IPW- and NanoClaw-derived files.
3. Security review and threat model of the copied code and any transitive dependencies.
4. A pinned commit, an SBOM entry and third-party notices in AIOS.
5. Re-expression in AIOS TypeScript or Python contracts with AIOS tests. No vendored runtime packages.

---

## 10. Proposed AIOS milestone sequence

All items are **PROPOSED, NOT AUTHORIZED**. They do not change roadmap track ordering, do not unblock any Phase 1 BLOCKED item, and do not define or start P1-C04. OJ-A1 to OJ-A4 and OJ-A6 are documentation and specification work. OJ-A5 is a design note whose implementation stays blocked. OJ-A7 is the only item that would execute anything, and it requires separate authorization.

| ID | Title | Output | Depends on | Roadmap track | Approval / prerequisite | Status |
|---|---|---|---|---|---|---|
| OJ-A1 | Inference provider contract extension | Spec covering optional streaming, health semantics, model listing, locality class, context-length error, egress-aware fallback policy, and the local-provider placement decision (5.3) | — | AI Intelligence Engine; supports Tracks 2 and 5 | SA (Architecture, Security, Privacy). Implementation needs P1-LIVEAI. | PROPOSED |
| OJ-A2 | Registry and catalogue convention | Spec covering the typed-registry convention, versioned keys, duplicate rejection, model catalogue and versioned pricing, and agent step-outcome summary | OJ-A1 (model catalogue fields) | Supports Track 5 | SA (Architecture) | PROPOSED |
| OJ-A3 | Tool gate and execution limits | Spec covering the `ToolSpec`→`AgentCapability` mapping, risk classes, confirmation defaults, gate order and pre-execution/outcome audit acceptance cases (7.4), loop guard, cancellation semantics and permission vocabulary | OJ-A2; OJ-A4 audit delivery policy | Track 5 | SA (Security). P1-AGENT-PUBLIC before any exposure. | PROPOSED |
| OJ-A4 | Trace and telemetry privacy policy | Policy covering allowed and prohibited fields, owner reference, access, retention and delivery semantics (8.3) | Track 0 retention decisions | Tracks 0–1 | SA (Privacy, Security). PO retention decision. | PROPOSED |
| OJ-A5 | Hybrid RRF retrieval design | Design note (6.2) for PostgreSQL full-text search plus native pgvector fusion with an evaluation plan | Track 4 embedding identity and versioning spec | Track 4 | P1-RAG (pgvector), P1-DBROLE. SA (DBA, Security). Implementation **blocked**. | PROPOSED; implementation DEFERRED |
| OJ-A6 | Evaluation metrics schema | Schema for latency, TTFT, tokens, cost and retrieval quality metrics. Offline-harness and dataset-licence rules. | OJ-A4 | AI Intelligence Engine; Track 4 retrieval evaluation | P1-LIVEAI for live or judge runs | PROPOSED |
| OJ-A7 | Local inference provider spike | Isolated experiment of option A (5.3) against an operator-run local runtime, using synthetic data only | OJ-A1 | AI Intelligence Engine | Explicit local-inference authorization. INFRA host capacity (the SR-005 host-memory constraint remains relevant). SA (Security, Operations). | PROPOSED; NEEDS LOCAL VALIDATION |

Deferred follow-ons, not proposed for scheduling now:

| ID | Item | Track | Status |
|---|---|---|---|
| OJ-D1 | Workflow scheduler and operator-manifest design | Track 6 | DEFERRED |
| OJ-D2 | Browser adapter design (Playwright evaluation, isolation, allowlists) | Track 6 | DEFERRED |
| OJ-D3 | Desktop framework evaluation including Tauri, with a desktop BFF boundary | Track 7 | DEFERRED |
| OJ-D4 | Connector registry and outbound SSRF policy | Track 8 | DEFERRED |
| OJ-D5 | Local energy and efficiency metrics | AI Intelligence Engine | DEFERRED; NEEDS LOCAL VALIDATION |

Suggested order, once authorized:

```text
OJ-A1 ──► OJ-A2 ──► OJ-A3
OJ-A4 ──► OJ-A3
OJ-A4 ──► OJ-A6
OJ-A1 + authorization + INFRA ──► OJ-A7
Track 4 (pgvector, restricted role, embedding identity) ──► OJ-A5 implementation
```

---

## 11. Deferred work and prerequisites

### 11.1 Deferred items

These items supplement, and do not modify, [DEFERRED-ITEMS](../08-roadmap/DEFERRED-ITEMS.md).

| Item | Status | Prerequisites | Approvals |
|---|---|---|---|
| Hybrid retrieval implementation | DEFERRED | P1-RAG (compatible pgvector), P1-DBROLE, embedding identity and versioning spec, retrieval evaluation set, OJ-A5 | DBA, Security |
| Knowledge→Assistant context integration | DEFERRED | Track 4 complete. Track 3 memory decisions. Citation model. | PO, Privacy, Security |
| Streaming assistant responses | DEFERRED | OJ-A1, P1-LIVEAI, BFF streaming design | Security |
| Local inference provider | DEFERRED; NEEDS LOCAL VALIDATION | OJ-A1, OJ-A7 authorization, host capacity, model licence review | Security, Operations, Legal |
| Background agent execution and durable approvals | DEFERRED | P1-PRODAUTH, P1-AGENT-PUBLIC, Track 5 adapter decisions | Security, Operations |
| Workflow scheduler and operators | DEFERRED | Tracks 1 and 5. Durable worker and queue design. Schedule-creation confirmation UX. | PO, Security, Operations |
| Computer and browser adapters | DEFERRED | Tracks 1 and 5. Desktop and product decisions. Threat model. | PO, Security, Privacy |
| Desktop framework | DEFERRED | Track 7 product decision. Desktop BFF boundary validation. | PO, Security, Operations |
| Connector registry | DEFERRED | Tracks 0–1. Connector threat models. Secret lifecycle. | Security |
| Optional trace content capture | DEFERRED | OJ-A4. Consent UX. Encryption and retention approval. | Privacy, Security |
| Learned or trained routing | NOT ADOPTED (revisit only with consent) | Privacy decision on secondary use of traces | PO, Privacy |

### 11.2 OpenJarvis claims that need local validation

These were not executed. Validating any of them would require a separately authorized, isolated environment outside AIOS, with no AIOS data, database, Docker resources or credentials.

1. Operator and scheduler end-to-end execution: whether anything injects a `system` at runtime, given the dry-run path shown in 2.4.
2. Energy readings on real NVIDIA, AMD, Apple and RAPL hardware, and the evaluation-runner energy fields.
3. Tool timeout behaviour of `_BoundedToolRunner`: whether work continues after a reported timeout.
4. Injection scanner and taint-tagging efficacy.
5. `code_interpreter` and sandbox behaviour on Windows.
6. Desktop runtime: shell capability scope, git and `uv` bootstrap, updater.
7. Supply-chain gate enforcement on the OpenJarvis repository.
8. Learned, SFT and GRPO router behaviour (DOCUMENTED ONLY).
9. FAISS, ColBERT, BM25 and dense backend internals, ingestion, and the knowledge graph (DOCUMENTED ONLY: files present, not read).

---

## 12. Source references and assessment date

### 12.1 Assessment metadata

| Field | Value |
|---|---|
| Assessment date | 2026-12-01 |
| OpenJarvis commit | `3b143af865cdc6db7af914c2a70b00229e2a9bd1` |
| Method | Static reading of source and documentation through GitHub web pages, raw files and the read-only tree API. Three focused research passes (evaluation and telemetry; security and licensing; operators and desktop) whose findings were cross-checked against source where cited. Nothing was cloned, installed, built or executed. |
| AIOS state | Unchanged. No source, schema, configuration, infrastructure or status change. |

### 12.2 OpenJarvis sources examined

| Area | Files |
|---|---|
| Repository metadata | [LICENSE][oj-license], [`pyproject.toml`][oj-pyproject], `.github/security/`, `frontend/src-tauri/Cargo.toml`, `frontend/package.json`, `rust/Cargo.toml`, `deploy/docker/` |
| Documentation | [`docs/architecture/overview.md`][oj-overview], [`docs/architecture/security.md`][oj-security-doc] |
| Core | [`core/registry.py`][oj-registry], [`core/types.py`][oj-types], [`core/events.py`][oj-events], [`core/config.py`][oj-config], [`core/credentials.py`][oj-credentials], [`system/builder.py`][oj-system-builder] |
| Engines and intelligence | [`engine/_stubs.py`][oj-engine-stubs], [`engine/_base.py`][oj-engine-base], [`engine/_discovery.py`][oj-engine-discovery], [`engine/multi.py`][oj-engine-multi], [`engine/cloud.py`][oj-engine-cloud], [`intelligence/model_catalog.py`][oj-model-catalog], [`learning/_stubs.py`][oj-learning-stubs], [`learning/routing/heuristic_policy.py`][oj-heuristic] |
| Agents and tools | [`agents/_stubs.py`][oj-agent-stubs], [`agents/executor.py`][oj-agent-executor], [`agents/loop_guard.py`][oj-loop-guard], [`tools/_stubs.py`][oj-tool-stubs], [`tools/approval_store.py`][oj-approval-store], [`tools/browser.py`][oj-browser] |
| Memory and RAG | [`tools/storage/_stubs.py`][oj-mem-stubs], [`hybrid.py`][oj-hybrid], [`chunking.py`][oj-chunking], [`context.py`][oj-context], [`sqlite.py`][oj-sqlite-mem]. Directory listing of [`tools/storage/`][oj-storage-dir]. |
| Security | [`security/capabilities.py`][oj-capabilities], [`security/ssrf.py`][oj-ssrf], [`security/audit.py`][oj-audit], [`sandbox/mount_security.py`][oj-mount-security] |
| Traces, telemetry and evaluation | [`traces/store.py`][oj-trace-store], [`traces/collector.py`][oj-trace-collector], [`telemetry/`][oj-telemetry], [`evals/`][oj-evals], [`analytics/`][oj-analytics], [`server/savings.py`][oj-savings] |
| Scheduler and operators | [`scheduler/scheduler.py`][oj-scheduler], [`cli/scheduler_cmd.py`][oj-scheduler-cmd], [`operators/manager.py`][oj-operators-manager] |
| Desktop | [`frontend/src-tauri/`][oj-tauri] |

### 12.3 AIOS sources examined

| Area | Files |
|---|---|
| SDD and roadmap | [Implementation inventory](IMPLEMENTATION-INVENTORY.md), [master roadmap](../08-roadmap/MASTER-ROADMAP.md), [deferred items](../08-roadmap/DEFERRED-ITEMS.md), [security and privacy](../06-security/SECURITY-AND-PRIVACY.md), [AI architecture](../05-ai-intelligence/AI-ARCHITECTURE.md), [Phase 1 tasks](../../implementation/AIOS-PHASE-1-TASKS.md), [P1-C03 result](../../implementation/AIOS-P1-C03-EXECUTION-RESULT.md) |
| Architecture | [LLM provider](../../architecture/LLM-PROVIDER-ARCHITECTURE.md), [LLM routing](../../architecture/LLM-ROUTING-ARCHITECTURE.md), [LLM fallback](../../architecture/LLM-FALLBACK-ARCHITECTURE.md), [RAG knowledge](../../architecture/RAG-KNOWLEDGE-ARCHITECTURE.md), [agent](../../architecture/AGENT-ARCHITECTURE.md), [system](../../architecture/SYSTEM-ARCHITECTURE.md), [Node–Python integration](../../architecture/NODE-PYTHON-INTEGRATION.md), [AI engine foundation](../../ai/AI-ENGINE-FOUNDATION.md) |
| LLM | [`llm.provider.ts`][a-llm-provider], [`llm.types.ts`][a-llm-types], [`llm.registry.ts`][a-llm-registry], [`llm.router.ts`][a-llm-router], [`llm-routing.types.ts`][a-llm-routing-types], [`llm-routing-policy.ts`][a-llm-routing-policy] |
| Agents and execution | [`agent.contract.ts`][a-agent-contract], [`agent.registry.ts`][a-agent-registry], [`agent-execution.contract.ts`][a-agent-exec], [`capability-router.ts`][a-capability-router] |
| Knowledge, RAG and memory | [`knowledge.contracts.ts`][a-knowledge-contracts], [`pipeline.contracts.ts`][a-pipeline-contracts], [`deterministic.chunker.ts`][a-chunker], [`embedding.types.ts`][a-embedding-types], [`embedding.registry.ts`][a-embedding-registry], [`context-composition.service.ts`][a-context-composition], [`prompt.registry.ts`][a-prompt-registry], [database models][a-models-dir] |
| Python AI engine | [`base.py`][a-py-base], [`registry.py`][a-py-registry], [`service.py`][a-py-inference], [`device.py`][a-py-device] |

### 12.4 Unverified assumptions

- The licences of the IPW and NanoClaw upstream projects, and of `@anthropic-ai/claude-agent-sdk`, were not verified.
- The OpenJarvis contributor history and per-file provenance beyond the declared notes were not reviewed.
- Every behaviour listed in 11.2 is unverified at runtime.
- Line numbers are accurate for the pinned commit only.
- Compatibility of the OpenJarvis Python range with the AIOS AI-engine runtime was not checked.
- Some findings attributed to research passes (for example evaluation energy fields, desktop configuration details, and the supply-chain ruleset 404) were not re-read line by line for this document. They are marked accordingly where they carry weight.
- The following were re-checked directly against the pinned source with read-only fetches:
  - `CapabilitiesConfig` defaults `enabled=False` and `default_deny=False` (`core/config.py` L1423–1429).
  - Hard-coded PostHog host and public project key (`core/config.py` L1226–1227). The key is deliberately not reproduced here.
  - CSP `unsafe-inline`/`unsafe-eval` (`server/middleware.py` L56, L73).
  - `check_bind_safety` (`server/auth_middleware.py` L104).
  - `shell=True` (`tools/shell_exec.py` L99).
  - Environment-variable expansion in headers (`tools/http_request.py` L113).
  - Agent-registered `schedule_task` tool (`scheduler/tools.py` L13).
  - IPW and NanoClaw provenance notes (`core/registry.py` L3, `sandbox/mount_security.py` L3).
  - Desktop crate `license = "MIT"` (`frontend/src-tauri/Cargo.toml` L6).

<!-- OpenJarvis references (pinned commit) -->
[oj-repo]: https://github.com/open-jarvis/OpenJarvis/tree/3b143af865cdc6db7af914c2a70b00229e2a9bd1
[oj-license]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/LICENSE
[oj-pyproject]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/pyproject.toml
[oj-overview]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/docs/architecture/overview.md
[oj-security-doc]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/docs/architecture/security.md
[oj-registry]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/core/registry.py
[oj-types]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/core/types.py
[oj-events]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/core/events.py
[oj-config]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/core/config.py
[oj-credentials]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/core/credentials.py
[oj-system-builder]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/system/builder.py
[oj-engine-stubs]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/engine/_stubs.py
[oj-engine-base]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/engine/_base.py
[oj-engine-discovery]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/engine/_discovery.py
[oj-engine-multi]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/engine/multi.py
[oj-engine-cloud]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/engine/cloud.py
[oj-model-catalog]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/intelligence/model_catalog.py
[oj-learning-stubs]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/learning/_stubs.py
[oj-heuristic]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/learning/routing/heuristic_policy.py
[oj-agent-stubs]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/agents/_stubs.py
[oj-agent-executor]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/agents/executor.py
[oj-loop-guard]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/agents/loop_guard.py
[oj-tool-stubs]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/tools/_stubs.py
[oj-approval-store]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/tools/approval_store.py
[oj-browser]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/tools/browser.py
[oj-storage-dir]: https://github.com/open-jarvis/OpenJarvis/tree/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/tools/storage
[oj-mem-stubs]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/tools/storage/_stubs.py
[oj-hybrid]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/tools/storage/hybrid.py
[oj-chunking]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/tools/storage/chunking.py
[oj-context]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/tools/storage/context.py
[oj-sqlite-mem]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/tools/storage/sqlite.py
[oj-capabilities]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/security/capabilities.py
[oj-ssrf]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/security/ssrf.py
[oj-audit]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/security/audit.py
[oj-mount-security]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/sandbox/mount_security.py
[oj-trace-store]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/traces/store.py
[oj-trace-collector]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/traces/collector.py
[oj-telemetry]: https://github.com/open-jarvis/OpenJarvis/tree/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/telemetry
[oj-evals]: https://github.com/open-jarvis/OpenJarvis/tree/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/evals
[oj-analytics]: https://github.com/open-jarvis/OpenJarvis/tree/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/analytics
[oj-savings]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/server/savings.py
[oj-scheduler]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/scheduler/scheduler.py
[oj-scheduler-cmd]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/cli/scheduler_cmd.py
[oj-operators-manager]: https://github.com/open-jarvis/OpenJarvis/blob/3b143af865cdc6db7af914c2a70b00229e2a9bd1/src/openjarvis/operators/manager.py
[oj-tauri]: https://github.com/open-jarvis/OpenJarvis/tree/3b143af865cdc6db7af914c2a70b00229e2a9bd1/frontend/src-tauri

<!-- AIOS references (relative to docs/sdd/02-architecture/) -->
[a-llm-provider]: ../../../services/api/src/services/llm/llm.provider.ts
[a-llm-types]: ../../../services/api/src/services/llm/llm.types.ts
[a-llm-registry]: ../../../services/api/src/services/llm/llm.registry.ts
[a-llm-router]: ../../../services/api/src/services/llm/llm.router.ts
[a-llm-routing-types]: ../../../services/api/src/services/llm/router/llm-routing.types.ts
[a-llm-routing-policy]: ../../../services/api/src/services/llm/router/llm-routing-policy.ts
[a-agent-contract]: ../../../services/api/src/services/agents/agent.contract.ts
[a-agent-registry]: ../../../services/api/src/services/agents/agent.registry.ts
[a-agent-exec]: ../../../services/api/src/services/agent-execution/agent-execution.contract.ts
[a-capability-router]: ../../../services/api/src/services/orchestrator/capability-router.ts
[a-knowledge-contracts]: ../../../services/api/src/services/rag/contracts/knowledge.contracts.ts
[a-pipeline-contracts]: ../../../services/api/src/services/rag/contracts/pipeline.contracts.ts
[a-chunker]: ../../../services/api/src/services/knowledge/processing/deterministic.chunker.ts
[a-embedding-types]: ../../../services/api/src/services/embeddings/embedding.types.ts
[a-embedding-registry]: ../../../services/api/src/services/embeddings/embedding.registry.ts
[a-context-composition]: ../../../services/api/src/services/memories/context-composition.service.ts
[a-prompt-registry]: ../../../services/api/src/services/prompts/prompt.registry.ts
[a-models-dir]: ../../../services/api/src/database/models
[a-py-base]: ../../../services/ai-engine/app/ml/models/base.py
[a-py-registry]: ../../../services/ai-engine/app/ml/registry/registry.py
[a-py-inference]: ../../../services/ai-engine/app/ml/inference/service.py
[a-py-device]: ../../../services/ai-engine/app/ml/device.py
