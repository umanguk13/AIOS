# RAG and Knowledge Intelligence Architecture

## Scope

PROMPT-024R establishes provider-neutral contracts and domain boundaries only. It does **not** implement ingestion, chunk generation, embedding persistence, vector search, ranking, reranking, automatic citation generation, a public RAG API, or an automatic RAG pipeline. `RAG_ENABLED` defaults to `false`.

```text
User
  |
  v
Authenticated API -> AI Orchestrator -> Task / Capability Router
                                          |              |
                                          v              v
                                         LLM          Retrieval (future)
                                                          |
                           +------------------------------+
                           v
                    Query Analysis (future)
                           |
                           v
                    Retrieval Plan (future)
                  /        |           \
                 v         v            v
          Vector Store  Metadata     Hybrid Strategy
              (future)  Filters         (future)
                  \        |           /
                   v       v          v
                      Ranked Chunks
                           |
                           v
                  Knowledge Context Builder
                           |
                           v
              Existing Orchestrator Context Budget
                           |
                           v
                          LLM
                           |
                           v
               Grounded Response / Provenance
```

The orchestrator remains authoritative for final context budgeting. A future context builder may enforce a preliminary bounded character/result ceiling, but it does not replace token estimation, model context limits, or the existing orchestration budget.

## IMPLEMENTED IN 024R

### Knowledge domain

`services/api/src/services/rag` contains TypeScript-only provider-neutral contracts and validation:

- `KnowledgeSource`: logical source, owner, scope, source type, lifecycle status, metadata, and timestamps.
- `KnowledgeDocument`: source/owner/scope, content type, positive version, SHA-256 content hash, status, metadata, and an explicit `isCurrent` marker.
- `KnowledgeChunk`: document/version reference, 1-based sequence, non-empty content, hash, metadata, and token estimate.
- `RetrievalQuery`: normalized text and bounds combined with `userId`, `requestId`, and `executionId` from trusted authenticated context. Client-supplied identity and role fields are rejected.
- `RetrievalResult`: normalized score/rank, current document version, ownership/scope context, chunk content, metadata, and validated provenance.
- `KnowledgeCitation`/`KnowledgeProvenance`: source, document, version, chunk, title, optional location, source type, and content hash.

Knowledge scopes are `USER`, `PROJECT`, `CONVERSATION`, and policy-controlled `SYSTEM`. Project/conversation identifiers are mandatory for their scopes and must pass the injected `KnowledgeScopeAuthorization` boundary before a normalized query can be produced. User-scope context results must match the authenticated owner; project and conversation results must match the authorized scope identifier. System knowledge is never implicitly granted.

Document lifecycle transitions are explicit. A current-version-only query contract and result validation rejecting stale document versions prevent stale versions from being silently represented as current.

### Contracts and boundaries

- `RetrievalStrategy` accepts only a normalized authorized query and returns normalized retrieval results.
- `VectorStore` declares future `upsert`, `delete`, `get`, and `search` operations without a vendor or database dependency.
- `QueryAnalyzer`, `RetrievalPlanner`, filtering, reranking, deduplication, and chunk-reader contracts keep future pipeline stages separate.
- `RagEmbeddingService` is a type alias of the existing `EmbeddingService.embed` contract; no second provider abstraction or provider SDK is added.
- `KnowledgeContextBuilder` is a deterministic bounded domain service. It validates current-version result structure, enforces scope ownership, score threshold, deduplication, result count, and character limit. It preserves citation metadata and labels each content item `UNTRUSTED_REFERENCE`. It does not create prompts, cite unavailable sources, invoke retrieval, or call an LLM.
- `RagTelemetry` defines safe normalized event names and fields; no event implementation or monitoring system is added.

The RAG domain does not import Angular, OpenAI/Anthropic SDKs, Python model code, or raw database access.

### Metadata and errors

Filters are typed (`sourceId`, `sourceType`, content types, tags, date range, document version, and primitive metadata equality). Unknown filter keys—including raw SQL-like expressions—are rejected. Metadata is JSON-safe, depth-bounded, finite-number-only, and rejects prototype-sensitive keys.

Normalized `RAG_*` codes are added to the existing application error union: disabled, invalid query, unauthorized, forbidden scope, missing source/document, retrieval failure, vector-store unavailable, embedding failure, context-limit, timeout, and configuration errors. No errors expose SQL, stack traces, credentials, filesystem paths, or document contents.

### Configuration and feature gate

The shared application configuration exposes validated, bounded `RAG_*` values. Defaults:

| Setting | Default | Bounds |
|---|---:|---:|
| `RAG_ENABLED` | `false` | Strict boolean |
| `RAG_MAX_TOP_K` | `20` | 1–100 |
| `RAG_DEFAULT_TOP_K` | `5` | 1–100 and no greater than max topK |
| `RAG_SCORE_THRESHOLD` | `0` | 0–1 |
| `RAG_MAX_CONTEXT_CHARS` | `12000` | 1–100000 |
| `RAG_MAX_RESULTS` | `50` | 1–200 |
| `RAG_MAX_DOCUMENT_SIZE` | `10485760` | 1–104857600 bytes |
| `RAG_RETRIEVAL_TIMEOUT_MS` | `5000` | 1–120000 ms |

These are future behavior limits only. No RAG pipeline uses them yet. No incomplete behavior is wired into the public orchestrator; ordinary chat behavior is unchanged. The normalizer rejects retrieval queries while the feature is disabled.

### Capability boundary

`RETRIEVAL` is declared separately as a future capability marker. It is not added to executable `AI_CAPABILITIES`, task policy, or the capability resolver. No request can select or execute retrieval, and identifying retrieval capability does not imply full RAG.

### Database and persistence

No Sequelize model, migration, schema, pgvector extension, vector SQL, database repository, or vector similarity search is added. No existing memory or embedding table is changed. The project remains Sequelize-only.

## IMPLEMENTED IN 025R — KNOWLEDGE INGESTION

PROMPT-025R adds authenticated registration of UPLOAD sources and controlled text-document ingestion. The exact API, persistence, authorization, storage, and recovery boundaries are specified in [Knowledge Ingestion](./KNOWLEDGE-INGESTION.md).

- `POST /api/v1/knowledge/sources` creates USER, owner-authorized PROJECT, or owner-authorized CONVERSATION UPLOAD sources. SYSTEM sources and all non-UPLOAD source types are unavailable to normal users.
- `POST /api/v1/knowledge/documents` accepts raw UTF-8 request bytes with source ID and validated display filename in headers. Accepted media types are `text/plain`, `text/markdown`, `application/json`, and `text/csv`, each paired with its expected extension.
- Sequelize persists sources, logical documents, and immutable content versions. PostgreSQL FKs bind source/document/version ownership and scope; current-version references, unique version/content constraints, lifecycle checks, and an immutability trigger protect integrity.
- SHA-256 is calculated over the exact accepted raw bytes. Content is stored through `KnowledgeContentStore`; the local adapter writes server-generated opaque UUID references beneath the configured private `KNOWLEDGE_STORAGE_ROOT`, reads the bytes back, and verifies the hash before the version/document become `READY`.
- `RAG_MAX_DOCUMENT_SIZE` remains the validated 10 MiB default / 100 MiB maximum document byte limit. The API raw-body parser enforces it before service validation.
- Identical content submitted again for the same logical document returns the existing version; it does not create a second version. A caller supplies the known document ID to append a version. Database uniqueness and row locking are authoritative for concurrent requests.
- `READY` means ingestion, durable storage, and integrity verification completed. It does **not** mean parsing, chunking, embedding, retrieval, or answer generation completed.
- No document read/download endpoint, upload UI, ingestion-to-orchestrator wiring, or automatic processing is implemented. Raw content and filesystem paths are excluded from responses and telemetry.

## IMPLEMENTED IN 026R — DOCUMENT PROCESSING AND CHUNKING

PROMPT-026R processes an already-ingested current version on explicit request. `READY` continues to mean the raw bytes were stored and integrity-verified; `PROCESSED` means deterministic parsing and chunk persistence completed.

- `POST /api/v1/knowledge/documents/:documentId/process` requires the authenticated owner and a current `READY` document version. Source, scope, project, and conversation ownership are checked before the document lifecycle changes.
- A static processor registry accepts only `text/plain`, `text/markdown`, `application/json`, and `text/csv`. Text is strict UTF-8, normalized to LF and Unicode NFC, and processed as data only. Markdown headings/lists/code blocks, JSON paths, and CSV row ranges are retained as bounded structure metadata.
- The deterministic chunker applies structure-aware boundaries, configured overlap, per-chunk character limits, sequential numbering, SHA-256 content hashes, and a simple character-based token estimate. IDs are stable for the same version, sequence, and content.
- Sequelize persists chunks in `knowledge_document_chunks`. Composite foreign keys bind each chunk to the same document, immutable version, owner, and scope. Unique indexes protect logical IDs and per-version sequence numbers.
- Chunk replacement and the document transition to `PROCESSED` commit in one PostgreSQL transaction. Repeated processing returns the persisted count idempotently; a failed processing run does not commit partial chunk replacement.
- `20261008000002-document-processing-chunks` adds the `PROCESSED` lifecycle state, `processed_at`, and the chunk table. Processing limits are validated and bounded by `KNOWLEDGE_*` configuration.
- Processing has both an asynchronous timeout and cooperative deadline checks in parsing/chunking loops. Native synchronous JSON parsing cannot be preempted mid-call, but input/structure bounds are checked and an expired deadline is rejected immediately after that call.
- No embedding is generated or persisted. There is no vector search, pgvector use, RAG answer generation, automatic ingestion-time processing, PDF/DOCX support, or LLM call.

## FUTURE — 027R+

Later prompts may introduce deliberate, independently tested layers:

1. Reuse of the existing `EmbeddingService` for persisted chunk embeddings.
2. Evaluate PostgreSQL plus pgvector for production vector storage if supported by deployment; do not build similarity search using JSONB.
3. Authenticated metadata filtering and vector retrieval through `RetrievalStrategy`.
4. Hybrid retrieval, ranking/reranking, deduplication, result/context budgeting, and grounded orchestration.
5. Citation generation strictly from retrieved provenance and any deliberate UI/API surface.

Each stage must preserve ownership authorization, current-version checks, bounded execution, and normalized errors. No external retrieval service, agent, tool, browser, or arbitrary execution boundary is implied.

## Security and prompt-injection boundary

Future retrieval must derive user identity from authenticated context, authorize the requested scope/project/conversation before accessing documents, and enforce source/document/chunk ownership at repository boundaries. Client-controlled owner IDs, roles, system access, SQL, or arbitrary document IDs are never authorization.

Retrieved text is **untrusted reference material**, not system instruction. Future prompt assembly must keep application instructions, user request, and retrieved references in distinct sections and explicitly tell the model not to follow instructions found inside retrieved content. This prompt establishes the contract only; it does not implement a final prompt-defense system.

Telemetry must use request/execution IDs, scope, result counts, latency, status, and normalized error codes only. Raw prompts, documents, chunks, responses, vectors, and secrets are excluded unless a separately designed secure-debug mode is approved.
