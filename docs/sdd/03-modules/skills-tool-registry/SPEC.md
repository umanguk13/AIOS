# Skills & Tool Registry Specification

**Specification ID:** AIOS-SPEC-SKILL-001  
**Status:** Proposed; agent capability catalog is partial foundation

## Scope and requirements

Provide trusted, versioned skill/tool definitions, schemas, capability mapping, permissions, integration registration, compatibility, validation, and lifecycle. An entry describes a capability; it never grants permission. Out of scope: arbitrary dynamic plugin loading or registration by untrusted callers.

| Requirement | Acceptance intent | Current state |
|---|---|---|
| AIOS-SKILL-001 | Maintain validated versioned capability records with bounded schemas and lifecycle. | Partial: agent catalog capabilities |
| AIOS-SKILL-002 | Bind each tool to explicit input/output contracts, resource bounds, and adapter identity. | Partial |
| AIOS-SKILL-003 | Require trusted operator registration and authorization separate from declaration. | Partial; agent catalog boundary exists |
| AIOS-SKILL-004 | Support audit, compatibility, deprecation, revocation, and safe update behavior. | Partial |
| AIOS-SKILL-005 | Provide reusable first-party skills without arbitrary service access. | Not implemented |

Actors: user requests a capability; platform owner/developer reviews and registers; authorizer decides use; adapter executes only a granted invocation. Rules: immutable published versions, explicit allowlists, bounded schemas, fail closed for unknown versions, no transitive permission inheritance.

## Contracts, risks, evidence

Current relevant tables: agent catalog definitions, versions, capabilities, declared capability permissions, events. These are not a general integration registry or executable skills library. No public catalog-management API is evidenced. Authorization is separate from permission declarations.

Failure scenarios: schema mismatch, stale/disabled version, unknown adapter, unauthorized registration, incompatible contract, unavailable adapter. Observability uses definition/version/adapter identifiers, state and fixed reason codes, excluding secrets and user payloads.

**Tests/evidence:** `services/api/src/services/agents/agent-catalog.*`, catalog integration tests, PROMPT-039 report, `docs/architecture/AGENT-CATALOG-ARCHITECTURE.md`.  
**Dependencies:** agent catalog, authorization, reviewed adapters, audit.  
**Acceptance:** immutability and lifecycle constraints; declarations cannot create grants; unknown or incompatible adapters fail closed; revocation blocks new invocations.  
**Future:** tool registry, reviewed connectors, signing/provenance, discovery UX, skill-specific tests.
