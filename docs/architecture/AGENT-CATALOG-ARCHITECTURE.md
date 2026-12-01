# Agent Catalog Architecture

## Purpose and boundary

The agent catalog is an internal, PostgreSQL-backed registry for agent
definitions and immutable version snapshots. It reuses the AIOS agent
contracts and trusted authorization composition. It does not expose a public
catalog API or provide a production agent runtime. PROMPT-040 adds an
internal-only invocation service that binds an exact catalog version and
capability to the bounded execution engine; it is not wired into `createApp`
or ordinary API traffic.

Implementation is under `services/api/src/services/agents/` and
`services/api/src/database/`. `AgentCatalogService` owns catalog operations;
Sequelize models and migration `20261117000001-agent-catalog.ts` define the
persistent representation. The catalog can resolve an agent resource for
trusted authorization and can resolve a specific active version/capability
for an internal caller. `AgentInvocationService` consumes that exact
resolution and delegates execution lifecycle and per-step authorization to
`AgentExecutionEngine`. No public route or production invocation composition
is present.

## Records and ownership

The catalog persists:

- **Definition**: globally unique `agentId` and `stableKey`, canonical user
  owner, provisioning provenance, metadata schema version, and aggregate
  lifecycle status.
- **Version**: a unique `(agent, semantic version)` snapshot of the validated
  `AgentDefinition`, including supported tasks/intents, dependencies,
  requested permissions, category, bounded metadata, and model configuration.
- **Capability**: the allowlisted capability contract, operation, JSON input
  and output schemas, limits, lifecycle status, and declared adapter type.
- **Capability permission**: one row per permission declared by a capability.
- **Catalog event**: fixed-field creation, lifecycle, and denied-mutation
  events. Database triggers prevent event updates and deletes.

Definitions and versions are not hard-deleted through service operations.
After a version is published, database triggers prevent changing its content;
only its lifecycle status and update timestamp may change. The migration also
enforces foreign keys, status/value checks, unique agent/version and
version/capability keys, and at most one active version per definition.

This milestone supports only `USER` ownership, backed by an active canonical
user resolved from a server-generated trusted authentication context. Other
owner scopes fail closed until the platform has a canonical ownership model
for them.

## Component boundaries

```mermaid
flowchart LR
    Caller[Trusted internal caller] --> Invocation[AgentInvocationService]
    Invocation --> Catalog[AgentCatalogService]
    Invocation --> Engine[AgentExecutionEngine]
    Engine --> Auth[Trusted authorization composition]
    Engine --> Adapter[Deterministic test adapter]
    Catalog --> Context[Trusted authentication context]
    Catalog --> Auth[TrustedAuthorizationComposition]
    Auth --> Policy[PostgreSQL policies and grants]
    Catalog --> Models[Agent catalog Sequelize models]
    Models --> DB[(PostgreSQL)]
    Auth --> Resource[Catalog agent-resource resolver]
```

The service validates inputs against the existing agent contracts and
authorization permission registry. It does not create authorization grants:
permission fields stored in a definition or capability are declarations.
Mutations require the existing `agent.activate` authorization decision for
the canonical agent resource. Owner checks and the authorization decision
both apply; authorization failure does not mutate catalog state. Mutation
and lifecycle event writes are transactional.

The activation/resource resolver can query the catalog asynchronously and
accepts the caller's transaction. This keeps canonical ownership resolution,
authorization evaluation, catalog mutation, and audit writes in the same
transaction where the operation uses one.

## Lifecycle

Version transitions are explicitly constrained:

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> VALIDATING
    VALIDATING --> VALIDATED
    VALIDATED --> PUBLISHED
    PUBLISHED --> ACTIVE
    PUBLISHED --> DEPRECATED
    ACTIVE --> DISABLED
    ACTIVE --> DEPRECATED
    DISABLED --> ACTIVE
    DISABLED --> DEPRECATED
    DISABLED --> ARCHIVED
    DEPRECATED --> ARCHIVED
```

Validation re-runs contract, capability, permission, and metadata checks before
recording the `VALIDATING` and `VALIDATED` events. Publishing and subsequent
lifecycle changes require separate authorized service calls. Activation is
serialized by locking the definition and version rows; the database's partial
unique index independently prevents two active versions for one definition.
Disabling a version makes it ineligible for catalog listing and execution
resolution. Archived versions cannot be reactivated.

Definition status is a projection of its stored versions: active when a
version is active, otherwise reconciled from the remaining version states.
It is not a separate authorization grant or execution capability.

## Capability declarations and execution resolution

Each version's capability set must correspond to the definition's
allowlisted capabilities. Every capability must have metadata and at least one
declared permission. Permission identifiers must be accepted by both the
agent contract allowlist and the trusted authorization permission registry.
Declarations do not provision grants.

The catalog's internal `resolveForExecution(agentId, version, capabilityId,
authenticationContextRef)` requires an exact version, canonical trusted
context, owner scope, an active definition and version, an active capability,
and non-empty declared permissions. Only `DETERMINISTIC_TEST` capabilities
resolve; `UNAVAILABLE` capabilities do not. The resolution returns the
validated definition, capability, permission declarations, and test adapter
type. It does not itself authorize or invoke the adapter.

`AgentInvocationService` binds one request to exactly one resolved
agent/version/capability and injects that snapshot into the execution engine.
The engine locks and rechecks the catalog records in its execution-creation
transaction, preventing a deactivation race from creating a new execution
against a stale snapshot. Subsequent steps still require fresh trusted
authorization. The PROMPT-038 synchronous registry path remains available to
its internal callers; the new async invocation path does not adapt the
catalog into a general-purpose registry.

`SupervisorPlanningService` also consumes owner-scoped eligible listings and
exact active version/capability resolutions. It calls a transactional
catalog-current guard before returning a ready planning result. This check is
not an execution reservation: plans are not persisted, and an invocation
caller must resolve the catalog and authorize again. Planning does not mutate
catalog state or invoke the adapter. The planner rejects stale snapshots and
returns an indeterminate result if catalog resolution or the final snapshot
guard fails unexpectedly. It binds the resolved agent ID, exact version, and
capability to each specialist assignment rather than relying on a mutable
latest-version lookup.

## Security and privacy

- Catalog management has no public HTTP route or UI.
- Trusted principal IDs and resource ownership come from server-side context
  and canonical database rows, not caller-provided identity claims.
- Reads are scoped to the owning user; cross-owner access is denied.
- Mutations require the current `agent.activate` policy/grant decision and
  fail closed on missing or indeterminate authorization.
- Permission declarations never create grants or imply execution authority.
- Catalog events store fixed identifiers, lifecycle state, reason codes, and
  correlation references, not prompts, credentials, or execution payloads.
- Database checks and triggers preserve identity, published version content,
  and append-only event history.
- No production adapter, tool execution, automatic grant, public endpoint, or
  production execution wiring is introduced. The internal invocation
  composition is test-only and registers only the deterministic adapter.

## Limits and future integration points

The service bounds capability metadata to 32 capabilities per version and
uses the contract's existing size, schema, permission, and operation
allowlists. Listing is owner-scoped and capped at 100 definitions. The
supported ownership scope and adapter set are intentionally narrow.

Future work may add a reviewed provisioning caller, additional canonical
ownership scopes, production adapters, and a production invocation
composition. Those changes must separately define authorization at invocation
time, trust and input/output boundaries, operational controls, and
migration/rollback expectations. No production readiness is claimed here.

See [AGENT-ARCHITECTURE.md](./AGENT-ARCHITECTURE.md),
[SUPERVISOR-PLANNING-ARCHITECTURE.md](./SUPERVISOR-PLANNING-ARCHITECTURE.md),
[AGENT-INVOCATION-ARCHITECTURE.md](./AGENT-INVOCATION-ARCHITECTURE.md),
[AUTHORIZATION-AND-POLICY-ENGINE.md](./AUTHORIZATION-AND-POLICY-ENGINE.md),
and [DATABASE-ARCHITECTURE.md](../database/DATABASE-ARCHITECTURE.md) for the
related contracts and persistence boundaries.
