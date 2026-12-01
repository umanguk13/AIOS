# Security and Privacy Specification

**Document ID:** AIOS-SEC-SPEC-001  
**Status:** Proposed requirements; implementation is partial and not certified

## Threat boundaries and requirements

Protect personal data, provider secrets, memory, knowledge content, conversation history, model outputs, and external actions. Principal risks include spoofed identity, cross-owner access, prompt injection, confused-deputy execution, stale approvals/grants, provider leakage, unbounded resource use, unsafe retries, overprivileged database access, and inadequate deletion/backup controls.

Requirements:

1. Authentication resolves a trusted principal; request bodies/headers cannot override identity.
2. Authorize every resource read/write using canonical ownership and scope. No implicit SYSTEM or tenant scope.
3. Agent and tool declarations are not grants. Re-evaluate current policy immediately before side effects.
4. Approval is separate from authorization, exact-use bound, time-limited, independently issued, and auditable; no self-approval.
5. Treat model output, prompt text, uploaded content, and retrieval content as untrusted; validate structured outputs and isolate instructions from references.
6. Store secrets only in approved secret mechanisms; redact errors/logs and keep provider credentials out of browser and generated docs.
7. Minimize data persistence; define retention/export/deletion and encrypted backup/restore before release.
8. Enforce payload, time, cost, concurrency, retry, and resource limits; fail closed on uncertainty.
9. Use immutable, privacy-limited audit events and explicit retention. Audit sink failure cannot turn deny into allow.
10. Verify database role and migration/app privileges with the restricted runtime role. Administrator-run tests do not establish least privilege.

## High-impact action policy (proposed)

| Category | Baseline policy |
|---|---|
| External messages, sharing, or publication | Show exact recipient/content/scope; explicit user approval per action unless a separately approved narrow rule exists. |
| Financial commitment, purchase, or transfer | Block by default pending explicit product/security approval; require action-bound confirmation and limits. |
| Irreversible delete, account/security change, or system configuration | Require explicit approval and reversible recovery plan where possible. |
| Code execution, terminal, browser mutation, or file write | No capability until isolated reviewed adapter, allowlist, limits, and action-bound approval exist. |
| Read of sensitive personal data | Minimize and authorize per resource/purpose; no broad export by default. |
| Low-impact internal read or draft | Permit only under defined current user scope and normal access checks; never infer broader scope. |

## Current posture and explicit limitations

The repository contains request identity middleware, configured authentication, owner checks in domain services, policy/grant/approval/audit models and a trusted authorization composition. This is not a complete production posture: provider and policy provisioning, production identity, whole-route authorization review, current `aios` restricted-role verification, backup encryption/restore, deletion/retention policy, and operational incident response are unresolved. Agent planning/execution services are internal and not wired to public routes. Do not claim certification or production readiness.

The existing [authorization and policy architecture](../../architecture/AUTHORIZATION-AND-POLICY-ENGINE.md), [secret management](../../security/SECRETS-MANAGEMENT.md), and [database architecture](../../database/DATABASE-ARCHITECTURE.md) contain implementation detail. Any discrepancy must be resolved against current source and migrations.

## Failure, audit, and acceptance

Missing identity, resource resolver, policy/grant, audit sink, approval, or database availability must fail closed for protected operations. Errors must not include secrets, raw prompt/document content, SQL, stack traces, or private paths. Record only stable event/reason codes, canonical opaque references, actor, action/resource class, decision, time, and correlation ID under approved retention.

Acceptance requires focused tests for spoofed identity, cross-owner reads/writes, scope escalation, expired/revoked grants, approval mismatch/self-approval, audit failure, prompt-injection boundaries, secret redaction, data deletion/retention, migration rollback, restricted-role privileges, and uncertain side-effect recovery. Security review is mandatory before enabling an adapter or public execution route.

## Production identity and trusted authorization feature

The Draft [AIOS-SPEC-SEC-002 feature specification](../features/production-identity-authorization/spec.md) expands these controls into requirements, contracts, threat scenarios, database-role design and production stop gates. Product Owner decisions dated 2026-11-24 select self-hosted Keycloak, independent instances for each local installation and cloud, no automatic account linking/identity synchronization, Node.js BFF browser authentication with secure HTTP-only cookies/server-managed sessions/server-side tokens/CSRF, and desktop authentication through its associated local Node.js BFF. This does not constitute Security/Engineering/DBA/Operations approval; see the [approval register](../features/production-identity-authorization/approval-register.md). Desktop shell, IPC/transport, endpoint binding and session-recovery controls require Security/Engineering validation. Managed cloud identity is not primary; optional external federation may be considered later.

Current source uses a rejecting production authentication service and an explicitly enabled non-production development-header adapter; policy/grant/approval/audit foundations are internal and do not establish universal route-level authorization or production readiness. Agent execution remains unwired. The Node-to-Python shared token is service authentication on selected paths, not trusted user identity propagation.

The current audit-expiry configuration defaults to 365 days. This is an implementation default only, not an approved retention policy. No new retention period is specified here; Security/Product/Operations approval and reconciliation are required before protected production operations rely on audit retention. PostgreSQL integration evidence using the explicit `postgres` administrator override does not verify the restricted `aios` role or establish least privilege. See feature tests AT-019–AT-024 and the threat model for the required gates.

## External trace and telemetry policy proposal

The [OJ-A4 trace and telemetry privacy specification](../features/oj-a4-trace-privacy/spec.md)
is a proposed, documentation-only policy. It does not choose retention,
deletion timing, a storage sink or any implementation. Product Owner, Privacy,
Security and Operations decisions remain open; DBA review is conditional on
future PostgreSQL persistence. The existing 365-day configuration default is
not adopted as a telemetry retention decision.
