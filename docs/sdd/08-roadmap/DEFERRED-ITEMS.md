# Deferred, Blocked, and Decision-Required Items

**Document ID:** AIOS-DEFER-001  
**Status:** Current known list; recheck source and infrastructure before acting

## Infrastructure blocked

- **PROMPT-027R native pgvector retrieval:** current PostgreSQL installation does not provide pgvector extension files; extension activation failed in the historical result. No embedding persistence for knowledge chunks or retrieval implementation was resumed. An authorized administrator must provision a compatible extension and enable it only in an isolated target; do not install binaries or change roles as part of application implementation.
- **Restricted database role:** `aios` role use/privileges for migration and integration remain unverified. Administrator/superuser test results are not least-privilege proof. Restore/verify an authorized least-privileged configured role before routine integration use; do not record credentials.

## Product and architecture decisions required

- Define what "complete AIOS Personal" includes and its measurable success thresholds.
- Select production authentication/identity provider and account lifecycle.
- Define local/cloud data placement, sync, offline behavior, encryption, and ownership.
- Approve memory export, hard deletion, retention, and backup-erasure semantics.
- Approve voice, desktop platform/framework, multimodal, and proactive notification scope.
- Define integration/connector permissions and support/operator access.
- Approve workflow trigger model, queue/worker, retry and recovery guarantees.
- Decide cost/latency/quality budgets and retention for usage telemetry.

## Deferred capabilities

Public agent/planning/execution routes; production adapters; browser/computer use; autonomous workflows; voice; desktop client; S3-compatible knowledge storage; knowledge embeddings, pgvector retrieval, RAG answers/citations; memory semantic retrieval; knowledge download; automated orphan recovery for pending content; broad connector management; backup/restore and updater; additional commercial AIOS products.

Items remain deferred until a feature spec, owner, prerequisites, security review, acceptance criteria, and tests are approved.
