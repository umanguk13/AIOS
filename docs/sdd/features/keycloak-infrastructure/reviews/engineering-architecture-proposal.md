# SEC-003 Engineering Architecture Proposal

**Document ID:** AIOS-SEC-003-SR-ENGINEERING  
**Status:** Prepared for Engineering Owner review — proposal only; not approved  
**Review date:** 2026-11-25  
**Related feature:** [SEC-003 specification](../spec.md), [technical plan](../plan.md), [Product Owner review](../product-owner-review.md)  
**Architecture:** Self-hosted Keycloak; independent local and separate cloud instances; Node.js BFF

## Purpose and boundaries

This is an Engineering proposal, not an Engineering Owner approval or implementation authorization. No Keycloak service, Compose change, database, role, credential, cloud resource, OIDC callback or application code is created by this document. Existing Product Owner responses and specialist statuses remain unchanged.

The accepted constraints are sourced from [SEC-002 decisions](../../production-identity-authorization/decisions.md): self-hosted Keycloak; a separate Keycloak instance per local installation and cloud; no automatic local/cloud identity linking or synchronization; browser and desktop authentication through the associated Node.js BFF; and provider tokens kept server-side. The stack remains Angular + TypeScript, Node.js + TypeScript + Express, Python + FastAPI, PostgreSQL, Sequelize and Docker.

## Proposed service topology

```mermaid
flowchart LR
  subgraph Local["One independent local AIOS installation"]
    Browser[Browser] -->|Exact loopback OIDC frontchannel| KC[Keycloak container]
    Desktop[Desktop client] -->|Associated local BFF only| BFF[Node.js BFF]
    Browser --> BFF
    BFF -->|Private OIDC backchannel; tokens server-side| KC
    KC -->|Dedicated Keycloak DB and login role| PG[(Local PostgreSQL server)]
    API[AIOS API / Sequelize] -->|Separate AIOS database and role| PG
  end
  subgraph Cloud["Separate cloud AIOS deployment"]
    Web[Browser] --> Edge[Public TLS reverse proxy / load balancer]
    Edge -->|Allowlisted OIDC frontend paths| CKC[Cloud Keycloak]
    CBFF[Cloud Node.js BFF] -->|Private route to stable issuer| CKC
    CKC -->|Dedicated Keycloak database and role| CPG[(Cloud PostgreSQL)]
    CAPI[Cloud AIOS API] -->|Separate AIOS database and role| CPG
    Admin[Authorized administrator] -->|Private management route| CKC
  end
  Local -. no state, issuer, keys or synchronization .-> Cloud
```

The diagram is logical, not a provider, proxy, realm-tenancy, TLS mode or availability selection. Each environment and local installation is an independent trust and recovery boundary.

## Local deployment proposal

### Container and database topology

**Proposal to evaluate:** retain one PostgreSQL server per independent local installation, consistent with the Product Owner's recorded preference and the current repository's Compose baseline, while placing Keycloak and AIOS in separate services with distinct databases, credentials, networks, configuration and backup handling. This is not approved until DBA and Operations validate resource use, privileges, lifecycle and the shared failure domain.

| Option | Benefits | Limitations and security implications | Operational implications | Recommendation |
|---|---|---|---|---|
| One PostgreSQL server per local installation; separate Keycloak and AIOS databases/roles | Fits the current local PostgreSQL service and the Product Owner preference; avoids adding a second local DB service. | Database separation does not isolate a PostgreSQL superuser, host compromise, server outage or resource exhaustion. The DB role must not connect to AIOS data, and the AIOS role is independently unverified. No resource savings have been measured. | Fewer DB services to install, patch and back up; combined server lifecycle and restore dependencies need explicit runbooks. | Candidate first choice only after DBA/Operations approval and negative cross-database privilege tests. |
| Separate PostgreSQL services for Keycloak and AIOS within the local installation | Stronger service/process and resource-lifecycle separation; independent DB restarts and tuning. | Additional ports, storage, memory, patching, backup, startup and recovery complexity; still shares the local host/OS failure domain. | More moving pieces and increased local resource envelope; actual impact must be measured on target devices. | Use if DBA/Security require process separation or measurements show shared-service interference. |

Keep PostgreSQL ports unpublished to non-loopback networks, restrict each instance to its own private service network, and do not expose admin, management or database ports to the host/network in production-like profiles. Do not reuse the app's `DB_*` credentials. Local callback/issuer allocation must remain stable and collision-safe when multiple installations coexist; exact scheme, port and host allowlists remain open.

### Bootstrap, readiness, restart and upgrades

- Pin the Keycloak release and immutable image digest; do not use `latest`. Build-time extensions/options, if any, must be reviewed, reproducible and part of the image provenance. Do not run development mode in production.
- Use the dedicated health/management interface for authorized probes. Use startup/liveness to assess process lifecycle and readiness to gate traffic until Keycloak initialization/database readiness completes. Keep management probes private. A listening port alone is not readiness.
- DB outage, invalid config, missing secret or failed schema update must keep authentication unready; no empty replacement database, cloud fallback or default credential is permitted.
- Use durable per-install storage. Graceful shutdown, restart and recovery must be tested before release.
- Upgrade only through a supported Keycloak version path after a consistent pre-upgrade DB backup and staging rehearsal. Image rollback alone is not a reliable rollback contract; restore the matching pre-upgrade database/config/image when supported by the rehearsed procedure.
- A temporary bootstrap administrator may be needed for initial setup or recovery. The exact local UX and handling require Product Owner decision. Any temporary account must be removed once permanent attributable admin access is verified, following the selected Keycloak release's bootstrap guidance.

## Keycloak version and PostgreSQL compatibility

No Keycloak release or PostgreSQL release is selected. Select a maintained Keycloak release using official support status, security advisories, extension compatibility, container provenance and tested upgrade path. Then select a PostgreSQL version in the intersection of:

1. The selected Keycloak release's officially supported database matrix.
2. The AIOS deployment support and maintenance policy.
3. DBA's backup, TLS, role and upgrade support.

The repository currently declares `postgres:16-alpine` in `docker-compose.yml`. The official Keycloak database/support pages accessed 2026-11-25 list PostgreSQL 14.x–18.x for the current documentation stream, including 16.x; this is not proof that an unselected Keycloak release or current image tag has been approved. Re-check the version-specific matrix before implementation. Pin the exact PostgreSQL image digest as well as Keycloak.

## Configuration and secret management

- Version reviewed non-secret profiles by environment and instance: image digest, issuer/hostname, realm/client IDs, redirect allowlists, proxy/TLS mode, network bindings, DB endpoint/name, readiness policy and management exposure.
- Inject DB credentials, BFF secret, bootstrap credentials, TLS key and backup-encryption key at runtime from an approved facility. Never place values in source, images, public Compose configuration, browser/desktop bundle, command line, logs or diagnostic exports.
- Local protected file-based injection is a candidate for Docker Compose, not a full secret manager. Compose secrets grant individual containers mounted files, but Docker documentation notes platform limitations; validate the target OS/container mode and file ACLs. The cloud solution remains undecided.
- Validate configuration at startup and fail explicitly on missing/invalid secret references, unsafe hostname/proxy settings, broad redirects, unsupported database pairing, public DB/admin/management exposure or wrong issuer.
- All secrets and signing state remain unique per environment and instance. Rotation has a responsible owner, overlap/revocation sequence, audit evidence and recovery path.

## OIDC and BFF integration readiness

- Use one confidential Keycloak client for each BFF instance/environment and keep credentials only in the BFF runtime. Angular and desktop code receive no provider tokens/client secret.
- BFF uses Authorization Code, exact callback and logout URI allowlists, state/nonce validation and PKCE where supported by the chosen library. Validate discovery issuer, signature/algorithm, `kid`, time claims, client/audience and expected token type against trusted configuration.
- Browser authentication continues through the Node BFF; provider tokens remain server-side and the browser has only a secure server-managed session. Desktop clients continue through their associated local BFF with a separately secured native channel; do not assume browser cookie controls authenticate a desktop process.
- Use a stable configured public issuer. Do not derive it from request `Host` or untrusted forwarded headers. The BFF must reject wrong-instance issuer/audience and provider outage; no local/cloud fallback.
- BFF/OIDC callback implementation, route protection, session/CSRF behavior and desktop transport are separate gated work and are not implemented or authorized here.

## Cloud topology and edge options

No cloud provider, region, platform, edge product, database service or public hostname is selected.

| Bounded proposal | Benefits | Limitations / risks | Engineering recommendation |
|---|---|---|---|
| Single Linux VM or container host with private Keycloak and DB services, TLS reverse proxy and restricted admin path | Smaller first-release operational surface; compatible with the Product Owner's single-node preference; straightforward private-network boundaries. | Single failure domain and manual capacity/recovery risk; not HA. Host patching, container lifecycle, backups, certificate operations and incident ownership remain with the operator. | Candidate first-release topology only if Product Owner explicitly accepts support scope and Operations defines availability/recovery targets. |
| Managed container orchestration/control plane with private Keycloak workloads and private DB | Offers platform-managed scheduling and deployment primitives; can support future multi-node topology if separately designed. | More platform complexity; Keycloak support differs by distribution. Current official support guidance names specific OpenShift releases and describes other Kubernetes distributions as best-effort. It does not by itself provide Keycloak, DB, proxy or end-to-end HA. | Defer until a platform is identified and Engineering/Operations demonstrate support capability, cost/operating ownership and recovery. No provider recommendation. |

**Edge proposal:** Public browser traffic reaches a fixed HTTPS hostname through a reverse proxy/load balancer that allows only required frontend OIDC paths. Prefer TLS re-encryption to Keycloak where platform support permits; restrict Keycloak backend ingress to trusted proxy sources, overwrite forwarded headers, and block direct backend bypass. Restrict Admin API/console and management endpoints at both network and edge, since a separate admin hostname alone does not block the admin API through the frontend. Database is private and accessible only to Keycloak and approved DBA/backup paths.

**BFF backchannel proposal:** Keep the externally advertised issuer stable. Evaluate private routing/DNS to that same issuer for BFF traffic before enabling dynamic backchannel URLs or a second proxy. Keycloak's official reverse-proxy guide identifies extra trust and routing concerns for private backchannels and multiple proxies. Any private route must preserve TLS certificate and issuer validation and not create a public bypass.

## Alternatives, dependencies and open questions

| Topic | Proposed direction | Open question / dependency |
|---|---|---|
| Realm | One AIOS realm per independent instance; `master` administration | Cloud tenant model and realm semantics remain deferred by DEC-SEC003-01. |
| Local PostgreSQL | Shared server per local installation as conditional candidate | DBA/Operations validation and role-denial test; do not assume `aios` is least-privileged. |
| Cloud PostgreSQL | Keep provider-neutral; managed vs self-managed needs evidence | DEC-SEC003-03; selected provider, region, compatibility, TLS, backup/PITR and owner. |
| First release | Single-node candidate; no HA claim | DEC-SEC003-05; Product Owner targets and Operations support/recovery design. |
| Authentication | BFF confidential client; server-side provider tokens | Security/Engineering review of exact callback, claims, session, CSRF and desktop-channel contracts. |
| Release policy | Exact supported version plus immutable digest | Security/Engineering/Operations approval and rehearsal. |
| Local lifecycle | Protected one-time bootstrap; explicit owner-controlled cleanup | Product Owner DEC-SEC003-07 and SEC-002 PO-SEC002-02. |

## Evidence and references

Repository facts: current root [Docker Compose](../../../../../docker-compose.yml) contains PostgreSQL and Redis only; the [DB architecture](../../../../database/DATABASE-ARCHITECTURE.md) and [configuration guide](../../../../development/CONFIGURATION.md) describe Sequelize configuration but do not verify `aios` privileges. Project decisions are in [SEC-002 decisions](../../production-identity-authorization/decisions.md) and [SEC-003 decisions](../decisions.md).

Official documentation accessed 2026-11-25 (current/rolling pages; validate the exact selected release):

- [Keycloak production configuration](https://www.keycloak.org/server/configuration-production)
- [Keycloak containers](https://www.keycloak.org/server/containers)
- [Keycloak database configuration](https://www.keycloak.org/server/db)
- [Keycloak supported configurations](https://www.keycloak.org/server/supported-configurations)
- [Keycloak reverse proxy](https://www.keycloak.org/server/reverseproxy)
- [Keycloak hostname](https://www.keycloak.org/server/hostname)
- [Keycloak health checks](https://www.keycloak.org/observability/health)
- [Keycloak management interface](https://www.keycloak.org/server/management-interface)
- [Keycloak OIDC endpoints](https://www.keycloak.org/securing-apps/oidc-layers)
- [Keycloak bootstrap/admin recovery](https://www.keycloak.org/server/bootstrap-admin-recovery)
- [Keycloak import/export limitations](https://www.keycloak.org/server/importExport)
- [Docker Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/)

## Required Engineering Owner response

Review local and cloud options, produce the exact supported configuration/version matrix, decide whether to recommend each bounded option, and identify testable architecture contracts. Record an approval only in the existing [approval register](../approval-register.md) after explicit review. This proposal makes no implementation or approval-status change.
