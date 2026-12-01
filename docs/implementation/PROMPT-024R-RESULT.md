# PROMPT-024R — RAG & Knowledge Intelligence Architecture Foundation Result

## Status

Completed

## Architecture Implemented

Established a provider-neutral, database-neutral RAG/Knowledge contract boundary in `services/api/src/services/rag`:

- Knowledge source, document, version/current-version marker, chunk, retrieval query/result, provenance, and citation contracts.
- A scope authorization port for trusted user/project/conversation/system access; query normalization derives identity only from authenticated server context.
- A retrieval strategy port, vector-store port, and independent analysis/planning/filtering/reranking/deduplication stage contracts.
- A deterministic bounded `KnowledgeContextBuilder` that validates candidate records, enforces user/project/conversation ownership boundaries, rejects stale document versions, applies score/result/character limits, deduplicates chunks, and preserves provenance.
- An explicit `UNTRUSTED_REFERENCE` marker on context items; the builder does not construct prompts, invoke an LLM, retrieve data, or invent citations.
- Safe telemetry event contracts and a mapping from shared environment config to RAG runtime limits.
- `RETRIEVAL` is declared only as a future capability marker. It is deliberately not an executable `AICapability`, route, or policy option.

No complete ingestion or retrieval feature has been added.

## Files Changed

Created:

- `services/api/src/services/rag/contracts/knowledge.contracts.ts`
- `services/api/src/services/rag/contracts/pipeline.contracts.ts`
- `services/api/src/services/rag/domain/knowledge.validation.ts`
- `services/api/src/services/rag/domain/knowledge.validation.test.ts`
- `services/api/src/services/rag/services/knowledge-context.builder.ts`
- `services/api/src/services/rag/rag.config.ts`
- `services/api/src/services/rag/index.ts`
- `docs/architecture/RAG-KNOWLEDGE-ARCHITECTURE.md`
- `docs/implementation/PROMPT-024R-RESULT.md`

Modified:

- `packages/config/src/index.ts` — validated, bounded RAG configuration.
- `packages/config/src/index.test.ts` — default and invalid-configuration tests.
- `services/api/src/errors/app-error.ts` — normalized RAG error codes.
- `services/api/src/services/orchestrator/ai-capability.ts` — non-executable future capability marker for retrieval.
- `services/api/src/services/orchestrator/ai-capability.test.ts` — verifies retrieval cannot be resolved/executed.
- `services/api/src/services/ai-engine/ai-engine.client.test.ts` — fixture defaults for the new shared configuration fields.
- `.env.example` — documented default-disabled RAG flags and bounded limits.
- `docs/architecture/CAPABILITY-ROUTING.md` — clarifies retrieval remains future-only.

No changes were made to `OrchestratorService`, LLM routing, `EmbeddingService`, neural model execution, Python AI Engine code, or public API routes.

## Contracts Created

- `KnowledgeSource`, `KnowledgeDocument`, `KnowledgeChunk`
- `KnowledgeScope`, source/document status and source-type contracts
- `RetrievalQueryInput`, trusted `AuthenticatedKnowledgeContext`, authorized normalized `RetrievalQuery`
- Typed metadata filters with allowlisted keys; raw SQL expressions are rejected
- `RetrievalResult`, `KnowledgeProvenance`, and `KnowledgeCitation`
- `RetrievalStrategy`, `VectorStore`, and `VectorSearchRequest`
- Query analysis/planning, candidate filtering, reranking, deduplication, and chunk-reader ports
- `KnowledgeContext` / `KnowledgeContextItem`
- Safe RAG telemetry event names and payload contract

Contracts validate UUID identities, known scopes, bounded input, finite metadata numbers, JSON-safe/depth-limited metadata, SHA-256 formats/content hashes, positive versions and 1-based chunk sequence, legal document status transitions, normalized result score/rank, current-version-only result semantics, and provenance alignment.

## Existing Services Reused

- Existing provider-neutral `EmbeddingService.embed` type via a type-only `RagEmbeddingService` alias; no second embedding provider abstraction was created.
- Existing authenticated API identity is represented as trusted context input; actual project/conversation access is delegated to the injected `KnowledgeScopeAuthorization` boundary.
- Existing `AppError` is used for normalized `RAG_*` failures.
- Existing orchestrator remains the authority for final context/token budgeting. The preliminary RAG context builder is bounded by the configured maximum character/result limits and does not create a competing token budget.
- Existing Sequelize-only platform architecture is preserved.

## Configuration Added

Defaults are validated and bounded:

| Setting | Default | Bounds |
|---|---:|---:|
| `RAG_ENABLED` | `false` | Strict boolean value |
| `RAG_MAX_TOP_K` | `20` | 1–100 |
| `RAG_DEFAULT_TOP_K` | `5` | 1–100 and cannot exceed max topK |
| `RAG_SCORE_THRESHOLD` | `0` | 0–1 |
| `RAG_MAX_CONTEXT_CHARS` | `12000` | 1–100000 |
| `RAG_MAX_RESULTS` | `50` | 1–200 |
| `RAG_MAX_DOCUMENT_SIZE` | `10485760` | 1–104857600 bytes |
| `RAG_RETRIEVAL_TIMEOUT_MS` | `5000` | 1–120000 ms |

The normalizer returns `RAG_DISABLED` when the feature flag is false. No unfinished RAG behavior is wired into the public orchestrator; existing chat behavior remains unchanged.

## Database Changes

None. No Sequelize models, migrations, tables, raw SQL, vector SQL, pgvector extension, JSONB similarity search, or embedding/memory schema changes were made. No production or shared database was modified.

## Security Implementation

- Query caller input cannot provide `userId`, `ownerId`, or role; normalized identity comes from a separate authenticated context argument.
- USER scope results must match the authenticated owner. PROJECT and CONVERSATION scopes require IDs and authorization through `KnowledgeScopeAuthorization`; context results must match that authorized project/conversation. SYSTEM access requires the explicit authorization port.
- Query filters use a typed allowlist; arbitrary keys and SQL expressions are rejected.
- Query results must reference the current document version and match their provenance identifiers.
- The context builder rejects cross-user/cross-project/cross-conversation results and carries document text only as a separately typed, untrusted reference item.
- No public upload/retrieval API, prompt assembly, external retriever, browser, tool, agent, or arbitrary execution path was introduced.
- RAG telemetry contracts exclude prompt, document/chunk, response, vector, and credential fields.

## Tests Executed

- RAG contract/config/capability focused tests: **16 passed** (knowledge validation, lifecycle, query normalization, authorization, raw filter rejection, provenance, context budget, deduplication, untrusted reference handling, RAG-disabled behavior, and retrieval capability exclusion).
- Full Node API/root test suite: **146 passed, 3 skipped; root smoke test 1 passed**.
- Node/shared TypeScript check: `npm run typecheck`.
- Configured workspace lint: `npm run lint` (the repository's lint script runs the Angular development build; no standalone Node lint script is configured).
- Python AI Engine: **23 passed**.
- Ruff: `ruff check app tests` and `ruff format --check app tests` (**37 files already formatted**).
- Angular tests: **1 passed**.
- Angular production build: passed.
- PostgreSQL integration suite: **5 passed, 0 failed, 0 skipped**.

No tests require external LLM credentials, GPU, or network services.

## PostgreSQL Verification

- Dedicated database: `aios_test`.
- PostgreSQL Windows service: running.
- `pg_isready`: accepting connections on localhost port 5432.
- `psql`: authenticated as application/test role `aios`.
- The role was verified as non-superuser.
- Sequelize test configuration resolved a non-empty string password without printing its value.
- Sequelize `SELECT 1` returned success with safe metadata `database=aios_test`, `role=aios`.
- The existing PostgreSQL integration suite authenticated and passed against `aios_test`; conversation persistence/authorization and memory ownership/embedding persistence regressions passed.
- The RAG foundation adds no database persistence, so there is no RAG migration state or vector-store integration to claim.

## Regression Results

| Check | Result |
|---|---|
| RAG contract/security tests | PASS — 16 passed |
| PostgreSQL runtime/connectivity | PASS |
| Sequelize `SELECT 1` | PASS — `aios_test`, role `aios` |
| PostgreSQL integration | PASS — 5 passed |
| Node typecheck | PASS |
| Node lint | PASS — configured repository lint command |
| Node tests | PASS — API 146 passed, 3 skipped; root smoke test 1 passed |
| Python tests | PASS — 23 passed |
| Python Ruff | PASS |
| Angular tests | PASS — 1 passed |
| Angular production build | PASS |

## Known Limitations

1. This is an architecture foundation only. No document ingestion, parsing, chunk generation, storage, retrieval strategy implementation, vector similarity, hybrid retrieval, reranking, or automatic RAG pipeline exists.
2. The project/project-conversation authorization adapter and repository implementations are intentionally ports only; future persistence/retrieval work must bind them to existing authorization services.
3. No prompt assembly, grounded response generation, citation rendering, or public knowledge API is included.
4. PostgreSQL plus pgvector remains the preferred future production direction subject to deployment support; no pgvector extension was installed.
5. `RAG_ENABLED` is false by default and does not activate a partial feature.

## Defects Found

No application or database defects found. The first focused test run identified a test double that threw an unnormalized generic error where the authorization contract requires a normalized `RAG_SCOPE_FORBIDDEN`; the test was corrected to exercise the intended error contract.

## Defects Fixed

No application behavior defect required repair. Added new test fixture defaults for the expanded shared configuration type. Corrected the test authorization stub to use the existing normalized application error type.

## Final Recommendation

READY FOR PROMPT-025R
