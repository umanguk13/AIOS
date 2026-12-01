# Document Processing and Intelligent Chunking

## Scope and boundary

PROMPT-026R adds explicit, deterministic processing for already-ingested document versions. It does not change the ingestion contract: `READY` means raw bytes were stored and integrity-verified; `PROCESSED` means that version was parsed and its chunks were committed.

The implementation supports only the types already accepted by ingestion:

| Content type | Processing behavior |
|---|---|
| `text/plain` | Strict UTF-8 decode, line-ending/Unicode normalization, paragraph units |
| `text/markdown` | Paragraph, heading, list, and fenced-code units with heading paths |
| `application/json` | Bounded parse, canonical key ordering, deterministic leaf/path units |
| `text/csv` | Bounded quoted-field parsing, header-based row units, row ranges |

Text is treated as untrusted data. There is no evaluation, code execution, remote fetch, PDF/DOCX parsing, embedding, vector search, RAG generation, or LLM request.

## Request lifecycle

`POST /api/v1/knowledge/documents/:documentId/process` takes a JSON body containing only `documentVersionId`.

1. Authentication supplies the owner ID; client-provided owner identity is rejected.
2. A transaction locks and verifies the owned document and version. The version must be `READY` and current.
3. The active source and its USER/PROJECT/CONVERSATION ownership are checked before setting document status to `PROCESSING`.
4. The content store returns the bytes. The service recomputes SHA-256 and requires it to match both the document and immutable version hashes.
5. The static registry selects the processor. The processor normalizes the bytes and produces bounded structure units.
6. The chunker deterministically applies boundaries, overlap, numbering, hashes, token estimates, and traceability metadata.
7. In one transaction, previous chunks for that version are replaced and the document becomes `PROCESSED` with `processed_at`.

The final transaction rechecks the current version and lifecycle while holding locks. A persistence error rolls back both chunk replacement and lifecycle update. Processing a `PROCESSED` current version returns the existing chunk count idempotently. Concurrent processing conflicts rather than replacing in-flight work. A later uploaded version does not alter chunks for earlier immutable versions, and older versions cannot be processed as current.

Any processing failure marks a still-`PROCESSING` document `FAILED`; it never leaves a partially replaced chunk set. A storage-integrity failure creates no chunks. API errors and telemetry contain normalized codes and safe identifiers, not content or storage paths.

## Determinism and bounds

All settings have validated defaults and hard bounds in shared configuration. The corresponding `KNOWLEDGE_*` variables are documented in `.env.example`.

| Setting | Default | Hard bounds |
|---|---:|---:|
| `KNOWLEDGE_MAX_PROCESSING_BYTES` | 10 MiB | 1 byte–100 MiB |
| `KNOWLEDGE_MAX_TEXT_CHARS` | 500,000 | 1–2,000,000 |
| `KNOWLEDGE_MAX_CHUNKS` | 5,000 | 1–20,000 |
| `KNOWLEDGE_MAX_CHUNK_CHARS` | 4,000 | 128–20,000 |
| `KNOWLEDGE_CHUNK_OVERLAP_CHARS` | 400 | 0–10,000 and no greater than chunk size |
| `KNOWLEDGE_MAX_METADATA_BYTES` | 16 KiB | 256–65,536 |
| `KNOWLEDGE_MAX_JSON_DEPTH` | 20 | 1–64 |
| `KNOWLEDGE_MAX_JSON_ARRAY_ITEMS` | 10,000 | 1–100,000 |
| `KNOWLEDGE_MAX_CSV_ROWS` | 100,000 | 1–500,000 |
| `KNOWLEDGE_MAX_CSV_COLUMNS` | 200 | 1–1,000 |
| `KNOWLEDGE_PROCESSING_TIMEOUT_MS` | 30,000 | 1–120,000 |

Text normalization converts CRLF/CR to LF and Unicode to NFC, and rejects invalid UTF-8, prohibited controls, empty content, and text over the limit. JSON object keys are sorted by deterministic code-unit order. CSV parsing does not evaluate cells. Chunk content never exceeds the configured character limit; chunk hashes are SHA-256 over UTF-8 content, and token estimates are `ceil(characterCount / 4)`.

The service uses an async timeout plus cooperative deadline checks during parsing and chunking. A native synchronous `JSON.parse` call cannot be interrupted mid-call; its input is byte-bounded and the deadline is checked immediately before and after parsing.

## Persistence

`knowledge_document_chunks` records:

- physical UUID and stable SHA-256 logical ID
- document, immutable document-version, owner, and scope identities
- 1-based sequence and chunk text
- content hash, character count, and token estimate
- source content type and JSON metadata carrying relevant structure/range and version provenance

PostgreSQL constraints bind the owner/scope/document/version relationship, constrain hashes and sizes, and enforce unique logical IDs and unique `(document_version_id, sequence)`. Chunk rows are private application data; no read/download API is introduced.

Migration `20261008000002-document-processing-chunks` adds the `PROCESSED` document status and `processed_at` column as well as the chunk table and constraints. It is reversible and does not add extensions, tables for vectors, or migrations for any future retrieval stage.

## Verification

The implementation is covered by processor, registry, normalization, deterministic chunking, hash, overlap, limit, and metadata tests. PostgreSQL integration verifies authenticated route behavior, source/document ownership, current-version rejection, idempotency, content-integrity failure, transactional rollback, chunk persistence, and database constraints against the dedicated `aios_test` database.
