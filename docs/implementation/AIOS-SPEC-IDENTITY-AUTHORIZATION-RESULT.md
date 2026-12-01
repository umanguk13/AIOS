# Production Identity and Trusted Authorization Integration — Result

**Document ID:** AIOS-RESULT-SEC-002  
**Final status: PARTIAL — specification complete for Product Owner and Security review; no implementation started**

## Summary

Created the documentation-only feature specification package for Production Identity and Trusted Authorization Integration (`AIOS-SPEC-SEC-002`). It separates verified current repository behavior from proposed architecture, identifies unresolved product/security/operations decisions, defines candidate contracts and test scenarios, and records production stop gates.

No authentication or authorization feature was implemented. No SDK, endpoint, model, migration, credential, database permission, production setting, agent execution path, or external action adapter was changed. Work stops for Product Owner and Security review.

## Repository inspection and current-state findings

Inspected the SDD baseline, constitution/security principles, module security spec, security/privacy document, templates/process, inventory, roadmap, dependency matrix, traceability, authentication middleware/service/types/tests, trusted context registry/tests, authorization evaluator/composition/adapters/tests, authorization/approval/audit models and migrations, agent execution migration and reports, API wiring/routes, Node-to-Python client and FastAPI boundary, PostgreSQL config/Compose/database docs, and PROMPT-036 through PROMPT-042 implementation reports.

Current source confirms:

- Authentication currently supports an opt-in development UUID header outside production and a rejecting service otherwise; no production identity provider, token validation, refresh, logout or revocation workflow exists.
- API routes derive user IDs from trusted request context and several route/service tests reject spoofed identity fields. Route-level authorization coverage is not universal.
- A short-lived server-generated trusted authentication context resolves an active `User` principal. The authorization resolver covers selected resource types; other owner checks are domain-service specific.
- Authorization policy, grants, approval and audit persistence/evaluation foundations exist. The evaluator requires both policy and grant; explicit deny takes precedence; audit failure turns would-be allow/approval into indeterminate. No public policy/grant/approval administration is wired.
- The policy model's `version` field is not historical version management: same-ID `savePolicy` updates the existing row.
- Audit data is privacy-limited and protected against ordinary update/early deletion by a DB trigger. Current runtime configuration has a 365-day default, but no approved retention policy was found; this document does not endorse that duration.
- Node-to-Python uses shared bearer authentication for internal model operations and configuration-dependent inference authentication. User/project/conversation fields are ordinary payload values, not verified principal claims.
- Agent invocation and multi-agent foundations are internal and not public/production-wired.
- Historical isolated `aios_test` PostgreSQL integration checks used the explicitly gated `postgres` administrator role. Restricted `aios` role privileges and migration permissions remain unverified; least privilege is not claimed.

Historical reports were not treated as fresh test evidence.

## Existing versus proposed architecture

Existing authentication is development-header/rejecting, principal resolution is active-user based, authorization is internal and partially integrated, and AI-engine service authentication is a shared token on selected paths. Proposed architecture uses an approved OIDC-compatible provider behind a provider-neutral adapter, canonical internal principals, complete resource ownership resolvers, explicit policy plus grant, separate exact-use approval, append-only privacy-limited audit, role-separated PostgreSQL access and authenticated Node/Python workload identity. Proposal is not runtime behavior.

## Feature requirements and threat coverage

The feature spec defines 30 uniquely identified functional requirements spanning identity/session lifecycle, principal and resource ownership, service identity, policy and grants, approval, audit, database role separation and production enablement. The threat model covers 16 attack scenarios, each with a required mitigation, verification test and residual risk.

## Identity architecture decision and provider comparison

On 2026-11-24, the Product Owner selected **self-hosted identity as the preferred architecture** for both local and cloud AIOS deployments. Managed cloud identity is not the primary architecture; optional external identity federation may be considered as a future capability.

The feature specification now evaluates Keycloak, authentik and ZITADEL across operational complexity, security, scalability, Angular/Node integration, local/cloud deployment, backup/recovery and maintenance, using each project's official documentation. It recommends **Keycloak for Product Owner consideration** because of its direct JavaScript adapter and broad documented container/Kubernetes/HA deployment paths. Keycloak is not selected or installed; authentik and ZITADEL remain viable alternatives. The specific provider, local/cloud instance topology, account linking/offline model and operational capacity require Product Owner, Security and Operations review.

## API and data contracts

Documented proposed internal identity/session validation, principal/resource resolution, authorization decision, policy/grant administration, approval, audit and Node-to-Python service contracts. Every contract states purpose/schema, trust and ownership constraints, error behavior, idempotency and audit expectations. Public management endpoints are expressly proposals only; none are claimed to exist.

## Database role design

Specified proposed separation between non-login schema/object ownership, restricted runtime DML, controlled migration DDL and isolated test administration. Role names are placeholders. The design requires DBA review of ownership, grants, `SET ROLE`/migration mechanics and restricted-role tests. Current development credentials were not changed. `aios` remains unverified; no least-privilege claim is made.

## Acceptance tests and required environments

Created 27 requirement-mapped test scenarios covering valid/invalid identity, expiry/revocation, spoofing, owner isolation, policy/grant allow and deny, approval binding/self-approval, audit failure, policy/provider/DB failures, service-to-service authentication, restricted database/migration roles, local/cloud identity behavior and immediately-before-execution authorization.

Local unit cases can validate parsing, contracts, denials, owner fixtures and injected failures. PostgreSQL role/migration tests require an isolated DB and authorized role provisioning; provider lifecycle tests require an approved IdP sandbox; workload identity, backup/restore, retention, alerting and production release checks require Security/Operations authorization. Existing admin-role results do not meet restricted-role acceptance.

## Open decisions and dependencies

The decision register records 12 open items: provider, local authentication, cloud architecture, principal IDs, ownership/locality, policy administration, approval UX, audit retention, database roles, secret management, enablement gates and service-to-service identity. Recommendations are explicitly not approvals.

Dependencies are SDD Baseline V1, current auth middleware, trusted authorization composition, and agent catalog/execution foundations. Product Owner and Security review are required before implementation. Restricted database role verification remains a separate operations prerequisite.

## Documentation created and updated

Created:

- `docs/sdd/features/production-identity-authorization/spec.md`
- `docs/sdd/features/production-identity-authorization/plan.md`
- `docs/sdd/features/production-identity-authorization/tasks.md`
- `docs/sdd/features/production-identity-authorization/acceptance-tests.md`
- `docs/sdd/features/production-identity-authorization/threat-model.md`
- `docs/sdd/features/production-identity-authorization/decisions.md`
- `docs/implementation/AIOS-SPEC-IDENTITY-AUTHORIZATION-RESULT.md`

Updated:

- `docs/sdd/README.md`
- `docs/sdd/08-roadmap/MASTER-ROADMAP.md`
- `docs/sdd/08-roadmap/DEPENDENCY-MATRIX.md`
- `docs/sdd/09-traceability/REQUIREMENT-TRACEABILITY.md`
- `docs/sdd/06-security/SECURITY-AND-PRIVACY.md`

No Spec Kit installation or global tool change occurred. No application source or existing model/migration was modified.

## Validation results

| Validation | Result |
|---|---|
| Source/migration/report review | Completed for the listed current-state areas; claims use current source as authority and reports as historical evidence. |
| SDD artifact review | All six requested feature artifacts and the requested roadmap/security/traceability updates are present. |
| Documentation links and fenced blocks | Passed: all relative links in the 12 changed Markdown files resolve; fenced code blocks are balanced. |
| Requirement and scenario identifiers | Passed: 30 unique functional requirement IDs, 27 unique acceptance test IDs and 16 unique threat IDs; all 30 functional requirements are referenced by at least one acceptance scenario. |
| Application typecheck/build/lint/test | Not run: documentation-only changes; no application code changed. |
| Database/provider/security integration tests | Not run: no feature implementation, provider selection, credentials, or role provisioning authorized. |

## Recommended next action

Product Owner and Security Owner review and explicitly approve or revise the open identity, local/cloud, principal/ownership, policy, approval, audit retention, database role and production-enable decisions. Then assign owners and authorize implementation planning only for the approved scope. Do not start PROMPT-043, enable protected production routes, or wire agent/external action execution from this specification alone.

## Historical clarification — 2026-11-24

The provider comparison and recommendation above describe the state before the Product Owner's subsequent decision. On 2026-11-24, the Product Owner confirmed self-hosted Keycloak, independent Keycloak instances for each local AIOS installation and cloud, no automatic account linking or identity synchronization, and browser authentication through a Node.js BFF with secure HTTP-only cookies, server-managed sessions, server-side provider-token handling and CSRF protection. The current decision record and specialist approval gates are in [AIOS-IDENTITY-DECISION-UPDATE-RESULT.md](AIOS-IDENTITY-DECISION-UPDATE-RESULT.md). This dated note preserves this report's historical content; it does not imply implementation or specialist approval.
