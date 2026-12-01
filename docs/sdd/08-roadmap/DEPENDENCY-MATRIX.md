# Dependency Matrix

**Document ID:** AIOS-DEP-001  
**Status:** Proposed

| Capability | Hard prerequisite | Current blocker or decision |
|---|---|---|
| Complete personal assistant | Production identity; conversation UX; product acceptance metrics | Define complete scope, identity provider, UX requirements |
| Owner-scoped project workspace | Authenticated request context; existing projects schema; owner checks | CRUD/archive/restore API and web page exist with unit/UI tests; production identity and DB-backed role verification remain pending |
| Memory context in assistant | Trusted owner/scope authorization; user review/retention policy | Current deterministic retrieval is not prompt-wired |
| User-controlled memory management UI | Authenticated owner context; existing memory API | Explicit user-scope create/review/update/archive page exists; export/delete lifecycle, production sign-in, and user retention policy remain unresolved |
| Memory semantic search | Chosen embedding profile and compatible vector store | No pgvector-native retrieval; JSONB similarity prohibited |
| Knowledge RAG | Authorized current-version chunks; embeddings; pgvector; citation evaluation | pgvector extension unavailable per PROMPT-027R; restricted DB role unverified |
| Agent production execution | Trusted identity/resource/policy/grant/audit providers; approval UX; reviewed adapters | Foundations not wired to public/production runtime |
| Computer/browser actions | Isolated reviewed adapter, exact grants, action-bound approvals, postcondition verification | No adapter or desktop client |
| Workflow automation | Approved action/runtime contracts, queue/worker, safe retry/recovery, notifications | No workflow schema, worker, scheduler, or product scope |
| Local/cloud hybrid | Data-classification, locality, sync/conflict, encryption, identity, backup/restore design | Deployment target not implemented; data boundary undefined |
| Commercial products | Stable shared-core contracts and separate product scopes/tenancy | Future strategy only; not initial release |
| Production identity and trusted authorization | AIOS SDD Baseline V1; auth middleware; trusted authorization composition; agent catalog/execution foundations | Product Owner decisions select self-hosted Keycloak, separate independent local/cloud instances without automatic identity linking/sync, Node BFF browser auth, and desktop auth through its associated local BFF; desktop shell/channel/session details and Security/Engineering/DBA/Operations approvals remain pending; broader ownership/admin/approval/retention decisions remain open; restricted `aios` role unverified |
| Keycloak infrastructure and deployment foundation | SEC-002 identity and BFF decisions; Docker deployment baseline; PostgreSQL/Sequelize operations; local/cloud environment and secret boundaries; [decision register](../features/keycloak-infrastructure/decisions.md); [SR-003 privacy review](../features/keycloak-infrastructure/reviews/privacy-review.md); [SR-006 consolidated readiness package](../features/keycloak-infrastructure/reviews/AIOS-SEC-003-SR-006-RESULT.md) | Documentation only. DEC-SEC003-01..03 have Product Owner selections subject to specialist evidence; DEC-SEC003-04/05 remain candidate directions; DEC-SEC003-06/07 retain deferred details. SR-005-R1.1 is blocked by the recorded 0.801 GiB Windows available-memory snapshot versus a 4.75 GiB planning precondition; the proposed experiment is not executed. Privacy/location/retention/operations evidence remains open; all nine specialist approvals are pending; no Keycloak service or DB exists in current Compose |

Dependencies are architectural constraints, not order inferred from table position. Each new dependency must be reflected in the feature task breakdown.
