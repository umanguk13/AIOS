# Knowledge Document Ingestion

## Scope

PROMPT-025R implements authenticated knowledge-source registration and bounded document ingestion. The ingestion service registers bytes as immutable, versioned input for a later processor. It does not parse content for retrieval, chunk, embed, search, call an LLM, or feed the AI orchestrator.

```text
Authenticated request
        |
        v
Knowledge API -> Scope/source authorization -> Input/type/size validation
                                                 |
                                                 v
                                         Raw-byte SHA-256
                                                 |
                              +------------------+------------------+
                              |                                     |
                              v                                     v
                Sequelize PENDING records                 ContentStore.put
                              |                                     |
                              |                            Read-back/hash check
                              +------------------+------------------+
                                                 |
                                                 v
                                   READY or FAILED version state
                                                 |
                                                 v
                                    PROMPT-026R processing input
```

## 025R IMPLEMENTED

### API boundary

- `POST /api/v1/knowledge/sources` accepts a JSON object with `scope`, `name`, optional `description`, optional validated `metadata`, and the applicable `projectId` or `conversationId`.
- `POST /api/v1/knowledge/documents` accepts the document bytes as the raw request body. Supply `x-knowledge-source-id`, `x-knowledge-filename`, and, when creating another version of an existing logical document, `x-knowledge-document-id` headers.
- All endpoints use the existing authentication middleware. The owner is taken exclusively from trusted request context; identity, role, filesystem path, source type, hash, and storage reference are not accepted from the client.
- Responses contain document ID, source ID, version, status, content type, byte size, SHA-256, creation time, and whether the response is an idempotent replay. They exclude body bytes, storage reference, server paths, and internal errors.
- No content download/read route is provided.

The raw endpoint accepts only UTF-8 `text/plain`, `text/markdown`, `application/json`, and `text/csv`. It requires the corresponding `.txt`, `.md`, `.json`, or `.csv` extension. Empty/zero-byte files, invalid UTF-8, NUL/control characters, malformed JSON, unsupported types, filename path separators/absolute-path markers, and type/extension mismatches are rejected. This conservative declared-type/extension/content check does not claim full MIME sniffing or deep format validation. CSV and Markdown remain plain data and are never executed.

The validated `RAG_MAX_DOCUMENT_SIZE` is also the ingestion byte limit: default 10 MiB, maximum configurable value 100 MiB. The route-specific Express raw parser rejects larger bodies before the service runs.

### Source, document, and version persistence

Sequelize models and the migration create:

- `knowledge_sources`: owner, UPLOAD type, scope, optional project/conversation reference, safe source metadata, status, and timestamps.
- `knowledge_documents`: logical document identity, source/owner/scope, title, current content type/version/hash, lifecycle, metadata, and timestamps.
- `knowledge_document_versions`: immutable version number, document/owner, raw-byte content hash and size, content type, opaque storage reference, lifecycle, metadata, and timestamps.

PostgreSQL enforces scope/status/hash/positive-size/version checks, source-to-document and document-to-version foreign keys, composite owner relationships, a deferred current-version relationship, unique `(document_id, version)` and `(document_id, content_hash)` indexes, and useful owner/source/status/hash indexes. A database trigger prevents changing a READY version's document ID, version number, hash, size, content type, or storage reference.

The existing `KnowledgeDocument` contract's `version` is represented by the logical document's current version; each immutable row in the version table carries its own version number. `READY` in 025R means that the accepted bytes are stored and integrity-verified. It is not the result of processing.

### Scope and authorization

- USER sources are bound to the authenticated owner.
- PROJECT sources are allowed only when the current owner owns that project, using the existing project authorization semantics.
- CONVERSATION sources are allowed only when the current owner owns that conversation.
- SYSTEM scope is explicitly denied to ordinary users.
- Ingestion requires an active source owned by the authenticated user. Missing/foreign sources return the same not-found response to avoid revealing ownership.
- Project and conversation FKs also include the owner identity, so database constraints protect ownership even if a repository path is misused.

The platform currently has no project membership/role authorization adapter. This foundation intentionally follows the existing owner-only policy; shared-project permissions require a separately implemented trusted authorization service.

### Hashes, duplicates, and versions

The service hashes the exact accepted raw bytes using SHA-256 and stores lowercase 64-character hexadecimal. Hashes are never client-controlled. Storage is read back before success; a mismatching digest fails ingestion and does not become READY.

For a known document ID, submitting the same content hash returns the existing version idempotently (HTTP 200 when complete, 202 while another request is still completing it). No extra version is created. New content for that document receives `currentVersion + 1`; prior version rows and their content are preserved. Callers uploading a new logical document omit the document ID. Database unique indexes plus a document-row lock protect same-document concurrent duplicate/version requests; a conflicting version insert is normalized to `KNOWLEDGE_VERSION_CONFLICT`.

### Content storage

`KnowledgeContentStore` exposes `put`, `get`, `exists`, and `delete` with opaque storage references. The included local adapter resolves all writes beneath `KNOWLEDGE_STORAGE_ROOT` and uses only a server-generated UUID as the physical filename. It rejects references that are not UUIDs, uses exclusive file creation, and writes with owner-only file permissions where supported.

The default root is `./storage/knowledge` relative to the API process working directory; deployments should set `KNOWLEDGE_STORAGE_ROOT` to an explicitly provisioned private directory. The root and physical paths are not returned by APIs or logged. Local filesystem storage is the development/test adapter; production deployments should provide a private durable adapter behind the same interface.

### Transaction and failure recovery

Database and filesystem changes are not a distributed transaction:

1. Validate bytes and authorize the source.
2. In a database transaction, lock the document when versioning, enforce duplicate checks, and persist PENDING document/version records.
3. Store bytes under the opaque generated reference.
4. Read them back and verify SHA-256.
5. In a second database transaction, mark the version READY and advance/mark the current logical document READY.

Storage/integrity failures attempt to remove the blob and mark the PENDING records FAILED. Finalization failures attempt cleanup and mark the version FAILED. Cleanup failures are surfaced via safe normalized errors/log events. A process crash between persistence and finalization can leave a PENDING record/blob; automated stale-PENDING reconciliation is deliberately deferred to a later operational prompt and must not be mistaken for success.

### Lifecycle, errors, telemetry

The ingestion path is `PENDING -> READY` or `PENDING -> FAILED`; ingestion does not start processing. PROMPT-026R later adds explicit `READY -> PROCESSING -> PROCESSED` or `FAILED` document processing without changing the ingestion semantics. Normalized failures use the `KNOWLEDGE_*` AppError family and do not include SQL, stack traces, filesystem errors, or storage paths.

Structured events include ingestion started/completed/failed, document created/duplicate/storage failure, and safe phase diagnostics. They may contain request/execution/document/source IDs, scope, content type/size, duration, status, stage, and normalized error code. They exclude document bytes/text, hashes where not needed, full metadata, credentials, raw exceptions, and filesystem paths.

## 027R+ FUTURE

- Embeddings, vector persistence/search, pgvector, hybrid retrieval, reranking, RAG orchestration, citations, document download, and knowledge UI.
- PDF/DOCX/OCR or other richer parsers only with a separately reviewed safe processing boundary.
- Background recovery/reconciliation for abandoned PENDING records.
- Shared project membership authorization, if the platform adds a trusted authorization model.

Content remains untrusted data and is never executed as code or passed to a Python process.
