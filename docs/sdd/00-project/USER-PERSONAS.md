# AIOS Personal Personas and Roles

**Document ID:** AIOS-PERSONAS-001  
**Status:** Proposed baseline

## Personas

| Persona | Goals | Key needs and risks |
|---|---|---|
| Personal AIOS owner | Organize personal context, knowledge, and tasks; retain control of data and actions. | Clear consent, review and deletion controls, local/cloud clarity, understandable approval prompts. |
| Individual user | Ask questions and continue work across conversations and projects. | Reliable context, clarification, privacy, transparent limitations. This is the primary first-release role. |
| Power user | Configure providers, memory, workflows, and specialist capabilities. | Safe defaults, bounded configuration, diagnostics, audit, reversible changes. |
| Developer / technical administrator | Install, configure, troubleshoot, test, migrate, back up, and restore an instance. | Documented contracts, least privilege, actionable errors, reproducible tests, no secret leakage. |
| Platform administrator (conditional) | Operate a hosted multi-user service if that deployment is approved. | Tenant isolation, controlled support access, audited operations. This role is not assumed for a personal/local first release. |

## Role and authority baseline

An authenticated user can act only on resources owned by that identity or explicitly shared through a future trusted sharing policy. The owner can review and manage their own memory and integrations. The developer/admin role configures infrastructure but does not automatically gain access to user content. Any hosted platform operator role is out of first-release scope until separately approved.

Identity is not authorization. Agent, tool, or model declarations do not grant rights. Approvals must be bound to the exact action, resource, and intended use; an agent cannot approve its own request. See [Security Principles](../01-constitution/SECURITY-PRINCIPLES.md).

## Evidence and open decisions

The current API expects authenticated request context, and several services enforce owner-scoped access. A production identity provider, account lifecycle, sharing model, admin-support access, and hosted tenant policy are unresolved. Source evidence includes `services/api/src/middleware/authentication.middleware.ts`, `services/api/src/services/authorization/`, and `services/api/src/services/memories/`.
