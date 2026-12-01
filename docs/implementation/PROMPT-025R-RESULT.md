# PROMPT-025R — Knowledge Document Ingestion Foundation Result

## 1. Status

Completed

## 2. Architecture Implemented

Added a secure, authenticated, ownership-aware document registration and ingestion boundary on top of the PROMPT-024R knowledge contracts:

```text
Authenticated user
    -> UPLOAD source
    -> bounded raw document request
    -> validation and scope authorization
    -> server-calculated SHA-256
    -> PENDING document/version persistence
    -> opaque content-store write and read-back integrity check
    -> READY or FAILED
    -> PROMPT-026R processing input
```

Ingestion does not start any processing. `READY` means accepted bytes are durably stored and integrity-verified; it does not mean parsing, chunking, embedding, retrieval, or RAG generation completed.

## 3. Files Created

- `services/api/src/database/models/knowledge-source.model.ts`
- `services/api/src/database/models/knowledge-document.model.ts`
- `services/api/src/database/models/knowledge-document-version.model.ts`
- `services/api/src/database/migrations/20261008000001-knowledge-ingestion.ts`
- `services/api/src/routes/knowledge.routes.ts`
- `services/api/src/services/knowledge/knowledge-content.store.ts`
- `services/api/src/services/knowledge/knowledge.repository.ts`
- `services/api/src/services/knowledge/knowledge-document.service.ts`
- `services/api/src/services/knowledge/knowledge.factory.ts`
- `services/api/src/services/knowledge/index.ts`
- `services/api/src/services/knowledge/knowledge-content.store.test.ts`
- `services/api/src/services/knowledge/knowledge-document.service.test.ts`
- `services/api/src/services/knowledge/knowledge.postgres.integration.test.ts`
- `docs/architecture/KNOWLEDGE-INGESTION.md`
- `docs/implementation/PROMPT-025R-RESULT.md`

## 4. Files Modified

- `.env.example` — private local content root setting.
- `.gitignore` — excludes local knowledge content storage.
- `services/api/src/app.ts` — adds bounded raw-body parsing and wires ingestion service.
- `services/api/src/config/env.ts` — validates/configures `KNOWLEDGE_STORAGE_ROOT`.
- `services/api/src/database/models/index.ts` — registers models and relations.
- `services/api/src/database/models/models.test.ts` — verifies model tables, attributes, and relations.
- `services/api/src/errors/app-error.ts` — adds normalized `KNOWLEDGE_*` error codes.
- `services/api/src/middleware/error.middleware.ts` — safe normalized response for oversized ingestion bodies.
- `services/api/src/routes/index.ts` — registers the knowledge router.
- `services/api/src/services/ai-engine/ai-engine.client.test.ts` — adds the required config fixture value.
- `docs/architecture/RAG-KNOWLEDGE-ARCHITECTURE.md` — records the 025R ingestion boundary and 026R+ work.

No Python AI Engine, Angular UI, orchestration, LLM routing, embedding, neural execution, or existing conversation/memory behavior was modified.

## 5. Database Schema

Created the following Sequelize-backed PostgreSQL tables:

- `knowledge_sources`: owner, supported UPLOAD type, scope, optional project/conversation reference, name/description, metadata, status, timestamps.
- `knowledge_documents`: source/owner/scope, title, current content type/version/hash, lifecycle, metadata, timestamps.
- `knowledge_document_versions`: document/owner, immutable version number, SHA-256, positive content size, content type, opaque storage reference, lifecycle, metadata, timestamps.

The database enforces source/document/version foreign keys, composite owner and scope relationships, supported scope/type/status/hash checks, positive version and byte size, current-version linkage, unique `(document_id, version)` and `(document_id, content_hash)` indexes, and owner/source/status/hash indexes. A PostgreSQL trigger prevents mutation of a READY version's document identity, version number, hash, size, content type, or storage reference.

No ORM other than Sequelize, vector database, pgvector extension, vector SQL, or unrelated schema was introduced.

## 6. Migration Details

Migration: `20261008000001-knowledge-ingestion`.

Against `aios_test`, migration lifecycle verification succeeded:

- **UP:** PASS
- **DOWN:** PASS
- **RE-UP:** PASS

The PostgreSQL integration test inspected the migrated tables/columns, foreign-key constraints, unique indexes, and utility indexes. It also exercised READY-version immutability against PostgreSQL.

## 7. Storage Implementation

Introduced the provider-neutral `KnowledgeContentStore` interface (`put`, `get`, `exists`, `delete`) and a local filesystem adapter. The adapter resolves files only below the configured `KNOWLEDGE_STORAGE_ROOT`, accepts UUID-format opaque references only, uses generated UUID references rather than filenames, and creates blobs exclusively with owner-only permissions where supported.

The default root is `./storage/knowledge` relative to the API process working directory; deployments should explicitly configure a private durable root. Physical paths and storage references are not returned by the API. Storage bytes are read back and hashed before a document is marked READY.

## 8. API Implementation

- `POST /api/v1/knowledge/sources` registers a source from a bounded JSON request.
- `POST /api/v1/knowledge/documents` accepts a raw request body plus `x-knowledge-source-id` and `x-knowledge-filename` headers. `x-knowledge-document-id` targets a known logical document for a new version.
- Response includes document/source IDs, version/status, content type/size/hash, creation time, and idempotent replay flag.
- No read/download endpoint is exposed.
- A route-specific raw parser enforces the validated document size limit before service validation.

Supported document types are `text/plain`, `text/markdown`, `application/json`, and `text/csv`, paired with `.txt`, `.md`, `.json`, and `.csv`. JSON syntax is parsed for validity; all content must be non-empty valid UTF-8 without disallowed controls. The accepted set does not claim full MIME sniffing or deep CSV/Markdown format validation.

## 9. Authorization and Security

- Authentication uses existing middleware; owner identity is derived from trusted request context.
- Client-supplied identity fields are rejected. No client field controls source type, hash, storage reference, or physical path.
- USER sources are bound to their authenticated owner.
- PROJECT sources require the existing owner authorization check.
- CONVERSATION sources require the existing conversation-owner authorization check.
- SYSTEM scope is denied to normal users.
- Foreign/inactive source access is returned as not found to avoid disclosing source ownership.
- Composite database constraints bind document/source/version owner relationships and document scope to source scope.
- Filenames are normalized and reject path separators, drive/absolute markers, control characters, and traversal forms; they are stored only as display metadata.
- Metadata is JSON-safe, depth/size bounded, and rejects credential-like/prototype-sensitive keys.
- Content is treated as data only. No execution, Python transfer, parsing pipeline, LLM, chunking, embedding, or retrieval is invoked.
- Logs contain safe IDs, scope, media type, content size, duration/status/stage, and normalized error codes only. No credentials, document body, complete metadata, physical paths, SQL errors, or stack traces are logged or returned.

## 10. Hashing and Integrity

SHA-256 is computed server-side over the exact raw accepted bytes and stored as lowercase 64-character hexadecimal. Client-provided hashes are not accepted. After storage, the service reads the bytes back and verifies the hash before finalization. Integrity failure leaves the record FAILED and does not produce READY.

## 11. Duplicate and Idempotency Behavior

For a known logical document, identical content returns its existing version (HTTP 200 when completed, HTTP 202 if another request is still completing it); no duplicate version is created. A changed hash creates the next numbered immutable version. Existing versions remain intact. Same-document row locking and database uniqueness constraints protect concurrent requests; conflicting version creation maps to `KNOWLEDGE_VERSION_CONFLICT`.

The caller omits `x-knowledge-document-id` to register a new logical document. This avoids treating same-name files as a single identity without a stable document ID.

## 12. Lifecycle and Failure Recovery

The implemented lifecycle is `PENDING -> READY` on successful persistence/storage/integrity verification, or `PENDING -> FAILED` on failure. 025R does not use `PROCESSING`.

Database and local storage are separate consistency domains: a PENDING database record is created first; storage is written and verified; then a second transaction finalizes the version/document. Failures attempt blob cleanup and mark records FAILED. There is no distributed-transaction claim.

Known limitation: a process crash between PENDING persistence and finalization may leave a PENDING record/blob. Automated stale-PENDING reconciliation and retry tooling are deferred. Failed logical version rows are retained for audit and are not automatically retried.

## 13. Tests

- Focused knowledge/storage/model tests: **12 passed** (unit/model suite).
- Full Node API/root regression: **153 passed, 0 failed, 4 skipped** in API tests, followed by **1 root smoke test passed**. The skipped DB tests were separately executed through the full integration script below.
- Node TypeScript typecheck: **PASS** (`npm run typecheck`).
- Configured workspace lint: **PASS** (`npm run lint`; repository lint delegates to the Angular development build and has no standalone Node lint script).
- Angular tests: **1 passed** (`npm run web:test`).
- Angular production build: **PASS** (`npm run web:build`).
- Python AI Engine: **23 passed**, 273 dependency warnings.
- Python Ruff: **PASS** (`ruff check app tests`; 37 files already formatted by `ruff format --check app tests`).

## 14. PostgreSQL Verification

- Target database: **`aios_test`**.
- Test role: **`aios`**, verified as non-superuser and without database-creation privilege.
- Full API PostgreSQL integration command: `npm --workspace @aios/api run test:integration`.
- Result after final migration re-apply: **6 passed, 0 failed, 0 skipped**.
- Passed coverage included PostgreSQL runtime, conversation API persistence/authorization, knowledge source/document/version ingestion, storage read-back/hash integrity, duplicate/concurrent requests, cross-owner/project/conversation denial, current-version tracking, READY-version immutability, memory ownership/lifecycle, and prompt integration.
- No production/shared database was used.

## 15. Full Regression

| Check | Result |
|---|---|
| Node typecheck | PASS |
| Configured Node/workspace lint command | PASS |
| Node API tests | PASS — 153 passed, 4 skipped |
| Root smoke test | PASS — 1 passed |
| Python tests | PASS — 23 passed |
| Python Ruff check | PASS |
| Python Ruff format check | PASS — 37 files formatted |
| Angular tests | PASS — 1 passed |
| Angular production build | PASS |
| PostgreSQL integration | PASS — 6 passed |
| Migration UP / DOWN / RE-UP | PASS |

## 16. Defects Found

No application or database defects were found. An initial focused test fixture used a byte limit smaller than its valid sample inputs; the fixture was corrected, then the focused tests passed.

## 17. Defects Fixed

No pre-existing application behavior defect required repair. The only correction was to the new test fixture limit; it did not change application behavior.

## 18. Known Limitations

1. Only the four bounded UTF-8 types listed above are accepted; no PDF/DOCX/OCR or arbitrary upload parsing.
2. MIME validation combines an allowlisted declared type, matching extension, UTF-8/content checks, and JSON syntax validation; it is not a complete file-format detector.
3. Local filesystem storage is provided for development/testing. Production should inject a private durable content-store adapter.
4. Project authorization follows the existing owner-only model; project membership/role authorization is not present.
5. There is no document read/download route, browser UI, automatic processor, chunking, embedding, vector search, or RAG answer generation.
6. Automated stale-PENDING reconciliation and automatic retry after failed storage are future operational work.

## 19. Final Recommendation

READY FOR PROMPT-026R
