# SEC-003 Owner-Led Engineering Architecture Review

**Review ID:** AIOS-SEC-003-SR-002-ENGINEERING  
**Status:** `BLOCKED_PENDING_EVIDENCE`  
**Reviewer identity:** `Umang@1308`  
**Reviewer role:** `Admin`  
**Review date:** Not supplied  
**Approval-register state:** `ENG-SEC003-01` and `ENG-SEC003-02` remain `PENDING`

## Governance and scope

The reviewer affirmed that the `Admin` role is formally designated and authorized as Engineering Owner for this review. This authority is self-attested; no separate designation evidence was supplied. Existing Product Owner responses and specialist approval-register statuses remain unchanged. This review records Engineering responses to the proposal only; DBA, Security and Operations decisions remain separate. No implementation or production authorization is granted.

The review preserves the accepted constraints: self-hosted Keycloak; independent Keycloak instance per local installation and a separate cloud instance; no automatic local/cloud identity linking or synchronization; browser and desktop authentication through their associated Node.js BFFs; server-side provider tokens; and the established AIOS technology stack.

## Engineering review items

### ENG-R01 — Local container and PostgreSQL topology

| Field | Record |
|---|---|
| Proposal reviewed | [Engineering proposal — Local deployment proposal](engineering-architecture-proposal.md#local-deployment-proposal) offers one PostgreSQL server per independent local installation with separate Keycloak and AIOS databases/roles and services as a conditional candidate. Separate PostgreSQL services remain an alternative if isolation or resource evidence requires them. |
| Technical constraints | The shared-server candidate requires DBA and Operations validation, resource/lifecycle review and negative cross-database privilege tests. It does not isolate against PostgreSQL superuser or host compromise, server outage or resource exhaustion. The existing AIOS `aios` role is unverified. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Formal approval intent | Reviewer confirmed this item is included in the formal `ENG-SEC003-01` approval intent. |
| Outstanding dependencies | DBA and Operations must independently validate the candidate, roles, resource envelope, lifecycle and restore implications. Run negative cross-database privilege tests before accepting the topology. |
| Approval record outcome | `ENG-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md). This item response does not approve database roles, infrastructure, deployment or production enablement. |

### ENG-R02 — Keycloak/PostgreSQL compatibility and image pinning

| Field | Record |
|---|---|
| Proposal reviewed | [Engineering proposal — Keycloak version and PostgreSQL compatibility](engineering-architecture-proposal.md#keycloak-version-and-postgresql-compatibility) requires selecting a maintained Keycloak release using official support, security advisories, extension compatibility, provenance and tested upgrade path, then selecting PostgreSQL from the supported intersection with AIOS and DBA requirements. |
| Technical constraints | Pin exact Keycloak and PostgreSQL image digests; do not use `latest`. The repository's `postgres:16-alpine` declaration and a rolling documentation matrix do not approve a release pairing. No exact Keycloak or PostgreSQL release is selected. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Formal approval intent | Reviewer confirmed this item is included in the formal `ENG-SEC003-01` approval intent. |
| Outstanding dependencies | Produce a version-specific supported configuration matrix and verify image provenance, extension compatibility, upgrade path, PostgreSQL support and DBA requirements before implementation. |
| Approval record outcome | `ENG-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md). This item response does not approve a version, image digest, deployment or production enablement. |

### ENG-R03 — Local bootstrap, readiness, restart and upgrade lifecycle

| Field | Record |
|---|---|
| Proposal reviewed | [Engineering proposal — Bootstrap, readiness, restart and upgrades](engineering-architecture-proposal.md#bootstrap-readiness-restart-and-upgrades) requires private management probes, readiness gating after Keycloak/database initialization, durable per-install storage, tested graceful shutdown/restart, and supported upgrades after consistent backup and staging rehearsal. |
| Technical constraints | DB/config/secret/schema failures keep authentication unready. A listening port is not readiness. Image rollback alone is not a reliable rollback contract; restore the matching pre-upgrade database/config/image where the rehearsed procedure requires it. Remove temporary bootstrap administrators after permanent attributable admin access is verified. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Formal approval intent | Reviewer confirmed this item is included in the formal `ENG-SEC003-01` approval intent. |
| Outstanding dependencies | Implement and test startup/liveness/readiness, private management probes, durable state, restart, backup and supported upgrade/restore procedures. Product Owner must separately decide local bootstrap and ownership UX. |
| Approval record outcome | `ENG-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md). No readiness, upgrade, restore or production acceptance test is claimed as passed. |

### ENG-R04 — OIDC and BFF integration contract

| Field | Record |
|---|---|
| Proposal reviewed | [Engineering proposal — OIDC and BFF integration readiness](engineering-architecture-proposal.md#oidc-and-bff-integration-readiness) requires one confidential client per BFF instance/environment, exact callback/logout allowlists, Authorization Code with state/nonce and PKCE where supported, and validation against trusted configuration. |
| Technical constraints | Keep client secrets/provider tokens server-side; validate discovery issuer, signature/algorithm, `kid`, time claims, client/audience and expected token type; use a stable issuer not derived from untrusted Host/forwarded headers. Browser and desktop remain mediated by their associated BFFs; desktop requires a separately secured native channel. Wrong-instance tokens/provider outage fail closed; no local/cloud fallback. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Formal approval intent | Reviewer confirmed this item is included in the formal `ENG-SEC003-01` approval intent. |
| Outstanding dependencies | Define and review the exact BFF/client/callback/session contract and desktop channel. Callback, session, CSRF, route protection and desktop transport remain separate gated work; no implementation or test evidence was supplied or executed. |
| Approval record outcome | `ENG-SEC003-01` remains `PENDING` in the [approval register](../approval-register.md). This item does not authorize OIDC implementation, protected routes or production authentication. |

### ENG-R05 — Cloud deployment topology options

| Field | Record |
|---|---|
| Proposal reviewed | [Engineering proposal — Cloud topology and edge options](engineering-architecture-proposal.md#cloud-topology-and-edge-options) compares a single Linux VM/container host with private Keycloak/database services and a TLS reverse proxy against a managed container platform with private workloads and database. |
| Technical constraints | The single-host option is a candidate only with explicit Product Owner support scope and Operations availability/recovery targets; it is a single failure domain and not HA. Managed orchestration adds platform complexity and does not inherently provide Keycloak, database, proxy or end-to-end HA. No provider, region, platform, edge, DB service, hostname or availability target is selected. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Formal approval intent | Reviewer confirmed this item is included in the formal `ENG-SEC003-02` approval intent. |
| Outstanding dependencies | Product Owner must resolve cloud platform and availability scope; Operations must define ownership, support and recovery targets; Security and DBA must review trust boundaries and database service. No option is selected for deployment. |
| Approval record outcome | `ENG-SEC003-02` remains `PENDING` in the [approval register](../approval-register.md). This item response does not approve a provider, platform, cloud resource, HA claim or production deployment. |

### ENG-R06 — Cloud edge, stable issuer and private BFF backchannel

| Field | Record |
|---|---|
| Proposal reviewed | [Engineering proposal — Cloud topology and edge options](engineering-architecture-proposal.md#cloud-topology-and-edge-options) requires fixed public HTTPS issuer, constrained public OIDC ingress, trusted proxy/backend boundaries, private management/database paths and a reviewed BFF backchannel to the same issuer. |
| Technical constraints | Restrict backend ingress to trusted proxy sources, overwrite forwarded headers and block direct backend bypass. Restrict admin UI/API and management at network and edge; a separate admin hostname alone is insufficient. Preserve TLS certificate and issuer validation on private BFF routing. A second proxy or dynamic backchannel URL requires separate trust-path analysis. |
| Reviewer decision | `ACCEPT` |
| Reviewer reasoning (verbatim) | Blank response; no rationale supplied. |
| Conditions / corrective actions (verbatim) | `None` |
| Formal approval intent | Reviewer confirmed this item is included in the formal `ENG-SEC003-02` approval intent. |
| Outstanding dependencies | Select and validate platform, proxy mode, public hostname, private BFF route and admin path. Test forwarded-header handling, public ingress restrictions, backend bypass denial and TLS/issuer validation before deployment. |
| Approval record outcome | `ENG-SEC003-02` remains `PENDING` in the [approval register](../approval-register.md). No platform, route, proxy configuration or reachability test is claimed as approved or passed. |

## Engineering gate evidence status

The reviewer supplied an `ACCEPT` disposition for ENG-R01 through ENG-R06 and confirmed each item is included in the relevant formal Engineering approval intent. Rationale was blank for every item; no rationale has been inferred. No implementation or test evidence was produced or claimed.

The [approval register](../approval-register.md) continues to list `ENG-SEC003-01` and `ENG-SEC003-02` as `PENDING`. The local version/configuration matrix and readiness/lifecycle evidence are not established; no cloud platform, edge, hostname or private route is selected or validated; and the BFF integration remains unimplemented. This review does not authorize implementation, deployment or production enablement.

## Review progress

| Domain | Status | Completed items | Outstanding |
|---|---|---|---|
| Engineering Architecture | `BLOCKED_PENDING_EVIDENCE` | ENG-R01–ENG-R06 | Local version/configuration matrix and lifecycle evidence; cloud platform/edge/backchannel validation; applicable tests; final gate outcome. |
| DBA | `BLOCKED_PENDING_EVIDENCE` | DBA-R01–DBA-R05 | Version/privilege evidence, hosting and backup/restore proof. |
| Operations | `BLOCKED_PENDING_EVIDENCE` | OPS-R01–OPS-R06 | Roles, support/monitoring/patch/backup policies, recovery evidence and targets. |
| Product Owner decision closure | `OWNER_REVIEW_COMPLETE_PENDING_INDEPENDENT_APPROVAL` | DEC-SEC003-01–DEC-SEC003-07 | Remaining PO decisions are explicitly deferred or candidate-only; specialist approvals remain pending. |

## Implementation boundary

This partial review is documentation only. No Keycloak service, Compose, database, role, credential, cloud resource, OIDC callback or application code was changed. No implementation task is authorized.
