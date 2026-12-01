# Knowledge Studio Specification

**Specification ID:** AIOS-SPEC-KNOW-001  
**Status:** Partially implemented; source/document management and deterministic processing exist; collection schema and semantic retrieval are blocked/deferred

## Scope, actors, requirements

An authenticated owner registers supported documents in user/project/conversation scope, tracks immutable versions, explicitly processes supported text, and eventually asks source-grounded questions. Initial supported formats are those validated by the current upload pipeline. PDF/OCR, arbitrary file execution, and unsupported connectors are out of scope.

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-KNOW-001 | Validate owner/scope/type/size and persist accepted content by opaque reference. | Partially implemented |
| AIOS-KNOW-002 | Preserve immutable versions, hashes, idempotency, and lifecycle. | Implemented with limitations |
| AIOS-KNOW-003 | Deterministically process supported content into version-bound chunks. | Implemented with limitations |
| AIOS-KNOW-006 | Manage sources and inspect current document metadata/extracted preview. | Partially implemented; authenticated persistence/browser acceptance unverified |
| AIOS-KNOW-007 | Organize sources into first-class collections. | Blocked; no collection model and schema changes are prohibited for P1-C03 |
| AIOS-KNOW-004 | Persist embeddings in native pgvector and retrieve only authorized current-version passages. | Blocked; not implemented |
| AIOS-KNOW-005 | Ground answers in available citations and label retrieved content untrusted. | Not implemented |

Rules: owner identity is trusted context; SYSTEM scope is not user-granted; source/document/version/chunk ownership must match; `READY` means stored and verified, `PROCESSED` means chunks persisted, not searchable. No stale version presented as current.

## Workflow, data, and security

```mermaid
flowchart LR
    Upload --> Validate[Validate owner, bytes, type, size]
    Validate --> Store[Persist immutable version]
    Store --> Process[Explicit bounded parsing and chunking]
    Process --> Chunks[(PostgreSQL chunks)]
    Chunks -. future after pgvector .-> Embed[Embedding and similarity search]
    Embed -. future .-> Cite[Grounded response with provenance]
```

Existing routes include GET/POST `/api/v1/knowledge/sources`, PATCH and archive under `/sources/:sourceId`, GET `/api/v1/knowledge/documents` (title/status/content-type metadata filters), GET `/documents/:documentId` (bounded preview from persisted extracted chunks), raw upload, and explicit process. Models remain knowledge source/document/version/chunk; there is no collection model. Content adapter is local filesystem with opaque storage references; the detail route does not expose raw blobs or storage locations. Processing uses deterministic text processors and chunker. No chunk embeddings or similarity search exists.

Failures include invalid/oversized bytes, unsupported type, authorization/scope mismatch, storage/hash failure, invalid current version, timeout, and database failure. Log normalized phase/status and opaque references only; not document content, path, or secrets.

**Tests/evidence:** `services/api/src/services/knowledge/`, `services/api/src/services/rag/`, knowledge integration/processing tests; `docs/architecture/KNOWLEDGE-INGESTION.md`, `DOCUMENT-PROCESSING-AND-CHUNKING.md`, `RAG-KNOWLEDGE-ARCHITECTURE.md`; `PROMPT-027R-V2-RESULT.md`.  
**Dependencies:** private durable storage, pgvector-compatible PostgreSQL provisioning, restricted-role validation, existing embedding service, retrieval quality/security tests.  
**Acceptance:** ownership/version/isolation, idempotency, hash verification, rollback, bounded parser/chunker, citations only from retrieved provenance.  
**Next:** resolve pgvector and database-role blockers before specifying a retrieval implementation. Never substitute JSONB similarity.
