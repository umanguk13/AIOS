# AIOS Data Model Baseline

**Document ID:** AIOS-DATA-001  
**Status:** Current schema inventory plus clearly separated proposals

## Current entities

Models are registered in `services/api/src/database/models/index.ts`. Field names below are model-level fields; migrations define SQL types, constraints, indexes, and exact nullability. See [database architecture](../../database/DATABASE-ARCHITECTURE.md) and [migration history](../../database/MIGRATIONS.md).

| Domain | Existing entity | Principal attributes |
|---|---|---|
| Identity | `User` | id, email, displayName, status |
| Projects | `Project` | id, ownerId, name, description, status |
| Conversation | `Conversation` | id, userId, projectId, title, status, metadata |
| Conversation | `Message` | id, conversationId, userId, requestId, role, content, metadata |
| Tasks | `Task` | id, userId, projectId, conversationId, type, status, title, description, input, output, error, startedAt, completedAt |
| Memory | `Memory` | id, userId, projectId, conversationId, scope, type, key, value, description, status, source, confidence, importance, metadata, expiresAt |
| Memory | `MemoryEmbedding` | id, userId, memoryId, sourceType, sourceId, provider, model, dimensions, vector, contentHash, embeddingVersion, metadata |
| Knowledge | `KnowledgeSource` | id, ownerId, projectId, conversationId, scope, name, description, sourceType, status, metadata |
| Knowledge | `KnowledgeDocument` | id, sourceId, ownerId, scope, title, contentType, status, currentVersion, contentHash, processedAt, metadata |
| Knowledge | `KnowledgeDocumentVersion` | id, documentId, ownerId, version, contentHash, contentSizeBytes, contentType, storageReference, status, metadata |
| Knowledge | `KnowledgeDocumentChunk` | id, logicalId, documentId, documentVersionId, ownerId, scope, sequence, content, contentHash, charCount, tokenEstimate, contentType, metadata |
| Authorization | `AuthorizationPolicy` | id, policyId, version, status/effect, principal/resource/action/permission selectors, scope, resource/application/tenant scope, conditions, priority, approvalRequired |
| Authorization | `AuthorizationGrant` | grantId, principalId, agentId, permissionId, resourceType, action, scope/resource, expiry, grantedBy, revocation fields |
| Authorization | `AuthorizationApproval` | approvalId, requester/approver, optional task/agent, requested action/resource/scope/permissions, reason, status, timestamps |
| Authorization | `AuthorizationAudit` | decisionId, principal/resource references, action, policy references, outcome, reason codes, timestamp, correlationRef, retention expiry |
| Agent execution | `AgentExecution` | executionId/ref, requestId, requesterPrincipalId, agent/version/capability, status, request fingerprint/idempotency, plan snapshot, budgets, deadline, timestamps, errorCode |
| Agent execution | `AgentExecutionStep` | executionId, stepId, agent/version/capability, opaque input/output refs, status, timing, retries, output bytes, authorization ref, errorCode |
| Agent execution | `AgentExecutionEvent` | execution/step refs, event/state/reason/correlation, occurredAt |
| Agent execution | `AgentExecutionApproval` | execution/step/approval refs, permission, resource, action |
| Agent catalog | `AgentCatalogDefinition` | catalogAgentId, agentId, stableKey, USER owner scope/id, status, provisioning source, creator, metadata version |
| Agent catalog | `AgentCatalogVersion` | definition ref, semantic version, status, contract schema, name/description/category, metadata, supported tasks/intents, requested permissions, dependencies, model configuration, creator |
| Agent catalog | `AgentCatalogCapability` | version ref, capability/operation, schemas, versions/status, adapter type, byte/time limits, creator |
| Agent catalog | `AgentCatalogCapabilityPermission` | capability ref, permissionId |
| Agent catalog | `AgentCatalogEvent` | definition/version/actor refs, agent/version, event type/state/reason/correlation |
| Multi-agent | `MultiAgentRun` | runId, requester, request/plan versions, request fingerprint/idempotency, state, deadline, budgets/usage, timestamps, error |
| Multi-agent | `MultiAgentRunStep` | run/step/index, agent/version/capability, dependencies, status, invocation/output/auth refs, byte counts, timestamps, error |
| Multi-agent | `MultiAgentRunEvent` | run/step refs, event/state/reason/correlation, occurredAt |

`MemoryEmbedding.vector` is presently a JSONB array constrained by dimensions. It is not a similarity-search implementation. Knowledge chunks have no persisted embedding entity. Native pgvector is not available in the documented environment; do not infer vector search from the existence of embeddings.

## Relationships

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    USER ||--o{ CONVERSATION : owns
    PROJECT o|--o{ CONVERSATION : groups
    CONVERSATION ||--o{ MESSAGE : contains
    USER o|--o{ MESSAGE : authors
    USER ||--o{ TASK : owns
    PROJECT o|--o{ TASK : scopes
    CONVERSATION o|--o{ TASK : relates
    USER ||--o{ MEMORY : owns
    PROJECT o|--o{ MEMORY : scopes
    CONVERSATION o|--o{ MEMORY : scopes
    MEMORY ||--o{ MEMORY_EMBEDDING : represents
    USER ||--o{ KNOWLEDGE_SOURCE : owns
    KNOWLEDGE_SOURCE ||--o{ KNOWLEDGE_DOCUMENT : contains
    KNOWLEDGE_DOCUMENT ||--o{ DOCUMENT_VERSION : versions
    DOCUMENT_VERSION ||--o{ DOCUMENT_CHUNK : chunks
    USER ||--o{ AUTHORIZATION_GRANT : receives
    USER ||--o{ AUTHORIZATION_APPROVAL : requests
    USER ||--o{ AGENT_EXECUTION : requests
    AGENT_EXECUTION ||--o{ AGENT_EXECUTION_STEP : contains
    AGENT_EXECUTION ||--o{ AGENT_EXECUTION_EVENT : records
    AGENT_CATALOG_DEFINITION ||--o{ AGENT_CATALOG_VERSION : versions
    AGENT_CATALOG_VERSION ||--o{ AGENT_CATALOG_CAPABILITY : declares
    AGENT_CATALOG_CAPABILITY ||--o{ CAPABILITY_PERMISSION : declares
    USER ||--o{ MULTI_AGENT_RUN : requests
    MULTI_AGENT_RUN ||--o{ MULTI_AGENT_RUN_STEP : contains
    MULTI_AGENT_RUN ||--o{ MULTI_AGENT_RUN_EVENT : records
```

The diagram summarizes current registered associations and ownership intent, not every composite foreign key. Policies and audit records do not have a general ownership relation. Multi-agent run-step agent IDs and handoffs are references, not foreign keys to execution payloads.

## Constraints, lifecycle, and data ownership

UUID primary keys are the common pattern. Migrations add owner/scope checks, unique indexes, foreign/composite foreign keys, version/current-version constraints, status checks, and append-only triggers for selected audit/catalog/execution event tables. Exact definitions live in `services/api/src/database/migrations/`; no database diagrams in this document replace the migrations.

Ownership is canonical user identity; conversation, memory, knowledge, and task services scope access to that owner. Relevant retention includes configured authorization audit expiry; memory expiry is checked during retrieval, not a row deletion schedule. Knowledge source bytes are stored through an opaque reference and current adapter is local filesystem. Backups and complete user erasure policy are unresolved.

## Migration history and not-yet-existing entities

Current migration sequence:

1. `20260929000000-schema-migration-test`
2. `20260929000001-core-schema`
3. `20260930000001-conversation-engine`
4. `20261006000001-memory-foundation`
5. `20261007000001-memory-embeddings`
6. `20261008000001-knowledge-ingestion`
7. `20261008000002-document-processing-chunks`
8. `20261115000001-trusted-authorization`
9. `20261116000001-agent-execution`
10. `20261117000001-agent-catalog`
11. `20261118000001-multi-agent-execution`

Proposed future entities (not present as current schema): pgvector-backed knowledge chunk embeddings, workflow definitions/runs, connector credentials/registrations, desktop synchronization state, voice/transcription records, and backup/retention job state. They require separate approved specifications and migrations.
