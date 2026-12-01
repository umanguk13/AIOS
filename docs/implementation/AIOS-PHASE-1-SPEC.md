# AIOS Phase 1 — First Usable Application Specification

## Status and authority

This specification defines a bounded application milestone, not production
authorization. It does not supersede specialist approvals, accepted milestone
reports, or existing security and database constraints. Production identity,
Keycloak deployment, external provider activation, database administration,
and agent execution remain gated.

## Objective

Deliver the most complete safe and testable local AIOS application that can be
built on the existing repository foundations. Preserve existing conversation,
memory, knowledge-ingestion, authorization, and internal agent work while
making available first-party workflows explicit and honest about their
readiness.

## Historical baseline (before the first local slice)

The repository already contains:

- Angular 19 workspace shell, conversations and settings pages.
- Node/Express API routes and services for conversations, memory,
  orchestration, health, and knowledge ingestion.
- Owner-context checks in persisted application services.
- A `Project` Sequelize model and projects table migration, but no project
  service, API routes, or functional project page.
- A memory API client and owner-scoped memory API, but no memory page.
- A health readiness endpoint that reports PostgreSQL, Redis, and AI-engine
  status; the current dashboard instead uses hard-coded status/date copy.
- A development-only API identity adapter that is disabled unless
  `DEV_AUTH_ENABLED` is explicitly set and never accepts that identity in
  production. The browser does not currently send its dedicated header.
- Existing internal agent catalog, authorization, execution, and sequential
  multi-agent foundations; these are not public application features.

Historical milestones PROMPT-034 through PROMPT-042 remain evidence of their
scoped work only. PROMPT-034's live-provider evaluation remains unexecuted.
PROMPT-042 remains internal sequential execution and does not authorize public
agent execution.

## Functional scope

1. Retain the current conversation workflow and its cancellation, retry,
   clarification, and owner-boundary behavior.
2. Provide an owner-scoped project workflow using the existing projects
   schema: list, create, update, and archive. Do not physically delete
   projects.
3. Provide a user-scoped memory workflow using the existing memory API:
   list, create, view, update, and archive. Require explicit user action for
   mutations; do not silently infer or persist memories.
4. Report actual API dependency readiness in the dashboard. Do not claim that
   unconfigured authentication or services are operational.
5. Permit an optional, explicitly development-only browser identity header
   only when separately enabled in the non-production web build. It accepts
   an existing synthetic user UUID; it does not provision users, grant roles,
   or serve as production authentication.
6. Preserve accessible, bounded, and explicit error states across the UI.

## Security and architecture constraints

- Production remains fail-closed until the approved browser/BFF/OIDC design
  and relevant specialist gates are closed.
- The development identity feature is disabled by default, uses session-only
  browser storage, is never enabled in the production environment, and is
  accepted only by the API's existing non-production opt-in adapter.
- Every project and memory operation is scoped to the authenticated owner.
- No destructive project or memory deletion is introduced.
- No production OIDC, Keycloak deployment, credential generation, external
  provider activation, or changes to Docker/WSL/database infrastructure.
- No public agent/tool execution, autonomous browser/host actions, or
  unapproved high-impact actions.
- Do not substitute JSON/JSONB scans for pgvector retrieval.

## Explicitly out of scope or blocked

- Production sign-in, session security, OIDC, and Keycloak.
- Semantic knowledge retrieval and pgvector installation/activation.
- Restricted `aios` database role verification; the existing PostgreSQL
  integration evidence used the authorized `postgres` administrator in an
  isolated test database and does not prove least privilege.
- Docker-based experiments: SR-005-R1.1 remains blocked on historical low
  Windows memory headroom and explicit experiment authorization.
- Live OpenAI/Anthropic calls, production secret custody, cloud identity,
  backup/recovery automation, production monitoring, and desktop identity.
- Public agent catalog, planning, execution, or multi-agent routes.

## Acceptance boundary

Phase 1 may be reported complete only for the implemented local application
scope and only after focused tests pass. Blocked areas must remain
`BLOCKED`/`NOT_RUN`; a green unit suite does not prove production readiness,
database least privilege, live provider quality, or specialist approval.
Authoritative SEC-003 specialist gates remain `PENDING` unless changed by the
authorized reviewers.

## Full Phase 1 continuation: product and release boundary

The six functional items above describe the accepted first increment, not the
entire product. The continuation covers all [12 module specifications](../sdd/03-modules/)
and retains Projects. The workspace must link Dashboard, AI Assistant,
Conversations, Memory, Knowledge Studio, Agents, Skills & Tools, Tasks,
Workflows, Browser & Computer, Integrations, Settings, and Security & Privacy.
Direct URLs, keyboard navigation, narrow screens, and actionable empty/error
states are part of the experience. A status page may explain a missing
capability; it is **not** evidence of the capability itself.

| User experience | Required behavior and limits |
|---|---|
| Shell and dashboard | Search and commands navigate to real destinations. Display conversations, tasks, documents, workflows, agents and service/provider state only from identified sources. Distinguish empty, unavailable, unauthenticated and not implemented. |
| Assistant and intelligence | Use persisted conversation history and the existing orchestration contract. Expose rename/archive, retry, cancel, formatted messages and generation state as supported. Do not imply server-side cancellation, streaming, attachment ingestion, model selection, tool execution or semantic context without a corresponding contract. |
| Knowledge and memory | Allow owner-scoped source/document browsing, supported uploads, processing and status. Distinguish metadata search from semantic retrieval and source metadata from generated citations. Memories require explicit user creation/correction/archive; distinguish known provenance from unavailable fields. No destructive action without policy. |
| Agents, skills, tasks and workflows | Distinguish catalog/configuration, task tracking and workflow authoring from actual execution. Only expose authorized operations; progress, history, results and permissions must come from records, not sample data. |
| Controlled actions, privacy and integrations | Explain approval prerequisites, development identity, service configuration and unavailable operations. Do not expose secrets, enable tools or permit filesystem/browser/shell control via the UI. |

Release requires observed web + API journeys, backend responses, build and test
results, not merely route existence. See [continuation acceptance cases](AIOS-PHASE-1-ACCEPTANCE-TESTS.md#continuation-browser-acceptance)
and the [current execution report](AIOS-PHASE-1-EXECUTION-RESULT.md).

**Current disposition:** the 14-destination web shell and bounded tab-local
workflow are runtime-verified. Manual tasks, conversation management, memory
filters and knowledge ingestion/browsing are integrated at the application
boundary; their authenticated persisted journeys remain unverified. Protected
provider metadata is not a live service check. Full Phase 1 remains partial.
