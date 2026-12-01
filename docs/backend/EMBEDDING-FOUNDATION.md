# Embedding Foundation

Embeddings are generated only by an explicitly invoked `EmbeddingService`. This provider-neutral foundation is separate from chat completions, memory creation, and conversation processing.

```mermaid
flowchart TD
    A[EmbeddingService] --> B[EmbeddingProvider Registry]
    B --> C[TestEmbeddingProvider]
    B --> D[OpenAIEmbeddingProvider]
    C --> E[Normalized Embedding]
    D --> E
    E --> F[Future Embedding Store]
    F -. future only .-> G[Future Vector Search]
```

## Contracts and providers

`EmbeddingRequest` accepts one text or a text batch, a bounded request ID, optional model/provider/dimensions, and bounded non-secret operational metadata. Providers receive normalized text arrays and return ordered vectors, dimensions, usage, latency, model/provider identity, and request ID. Provider capabilities describe single/batch support, fixed dimensions where applicable, and configurable-dimension support.

The registry supports registration, lookup, capability inspection, listing, and duplicate detection. Missing providers and provider failures use the `EmbeddingError` error codes; `toEmbeddingAppError` maps those errors into the existing application error envelope.

The test provider is intentionally not a semantic model. It derives 16 deterministic numeric values from SHA-256; its purpose is reproducible testing, not quality or similarity guarantees. It has controllable failure modes for timeout, authentication, rate limiting, unavailability, invalid vectors, and unsupported capabilities.

The OpenAI adapter uses the already-installed official SDK. It accepts strings/batches and supported dimensions for `text-embedding-3-*` models, sorts results by provider index, and rejects missing, duplicate, or invalid batch indexes. SDK and credential details do not leave the adapter. Tests use an injected mock client; no live API request runs automatically.

## Validation and request behavior

Requests enforce request ID and model syntax, non-empty text, configured maximum input length and batch size, valid dimensions, allowed fields, and bounded safe metadata. Responses must match the provider, model, request ID, batch count, dimensions, and finite numeric-vector rules. No padding, truncation, vector normalization, or reordering beyond a provider's explicit batch indexes is performed.

The service uses a total request timeout and passes an abort signal to providers. OpenAI uses the configured request timeout, a shorter connection/header timeout, and disables SDK retries; the service applies a small configured retry limit only to transient normalized timeout, rate-limit, and unavailable errors. Validation, auth, unsupported, and malformed response errors are not retried.

## Configuration

Defaults and safe placeholders are in `.env.example`:

- `EMBEDDING_DEFAULT_PROVIDER=test`
- `EMBEDDING_DEFAULT_MODEL=test-embedding-v1`
- `EMBEDDING_REQUEST_TIMEOUT`, `EMBEDDING_CONNECT_TIMEOUT`
- `EMBEDDING_MAX_BATCH_SIZE`, `EMBEDDING_MAX_INPUT_LENGTH`, `EMBEDDING_MAX_RETRIES`
- `OPENAI_EMBEDDING_API_KEY` and `OPENAI_EMBEDDING_DEFAULT_MODEL`

OpenAI embeddings use a separate server-only credential and model setting. Credentials are never part of the request contract or Angular configuration.

## Content identity and persistence

`hashContent` uses SHA-256 over canonical text, provider, model, dimensions, and the logical `v1` embedding version. The hash is for deduplication/invalidation, not authentication.

`EmbeddingService.embedMemory` is an explicit integration boundary, not an automatic hook. It verifies memory ownership, constructs canonical memory content in-process, requests one embedding, and stores only a memory source reference, content hash, provider/model/version, dimensions, JSONB vector, and operational metadata. Raw text is not stored with the embedding. Duplicate records conflict. Persistence uses Sequelize and is separate from provider generation.

The current PostgreSQL installation does not advertise the `vector` extension. The vector JSONB column is a temporary provider-neutral persistence format only; this phase contains no loading of stored vectors for similarity and no fake search implementation.

## Security

Inputs and vectors are never logged. Error messages omit provider SDK bodies, API keys, and authorization headers. Embedding request metadata rejects credential-like field names and is size bounded. Records are user-scoped and use a composite memory/user foreign key. OpenAI is not called by memory CRUD or normal conversation requests.

## Future boundary

This phase intentionally does not provide RAG, semantic retrieval, vector similarity search, pgvector search, ANN/HNSW/IVFFlat indexes, automatic or LLM memory extraction, document ingestion/chunking, semantic ranking, memory summarization, or Redis caching. Vector-native storage and retrieval can be introduced separately when extension availability and query design are established.
