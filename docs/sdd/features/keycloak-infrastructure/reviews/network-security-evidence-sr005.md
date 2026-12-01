# SEC-003 SR-005 — Network and Administrative Security Evidence

**Evidence ID:** AIOS-SEC-003-SR-005-NET  
**Status:** Repository topology inspected; no Keycloak network exists and no network test was run.

## Current topology evidence

- Root Compose exposes PostgreSQL on host port `5432` and Redis on `6379`; both are current AIOS services, not Keycloak paths. Do not modify them during SR-005.
- Current Docker Engine is unavailable, so published bindings, running networks, proxy routes, host firewall rules, and container reachability could not be inspected.
- No Keycloak public/private listener, trusted proxy, management endpoint, admin network, or Keycloak database endpoint is present.
- Current app has a Node.js API boundary; no production BFF OIDC integration or desktop shell/IPC endpoint exists.
- Public cloud hostname, cloud network, TLS termination, private BFF backchannel, operator location, and database ingress are unresolved.

## Required test plan

| Test ID | Boundary | Procedure | Expected result | Status |
|---|---|---|---|---|
| SR005-NET-001 | Local Keycloak frontchannel | In an authorized isolated deployment, inspect host bindings and test from local/nonlocal interfaces, including IPv4 and IPv6. | Only explicitly approved loopback auth endpoints are available; no admin or management listener is host-exposed. | `NOT_RUN` |
| SR005-NET-002 | Keycloak ↔ PostgreSQL | Inspect network membership and attempt connections from Keycloak and unrelated test containers. | Keycloak DB accepts only intended service/admin/backup control paths; no public host port. | `NOT_RUN` |
| SR005-NET-003 | Cloud proxy/backend | Verify fixed hostname/issuer, TLS chain, trusted proxy source list, overwrite of forwarded headers, backend ingress ACL, and direct-backend denial. | Only allowlisted OIDC paths via approved TLS edge; spoofed headers and proxy bypass fail. | `NOT_RUN` |
| SR005-NET-004 | Admin/management | Probe admin console/API and management health/metrics from public, app, operator, and untrusted networks. | Admin and management interfaces are private; no public route or DB access. | `NOT_RUN` |
| SR005-NET-005 | Cloud private BFF path | Confirm browser frontchannel uses fixed public issuer while BFF backchannel uses private verified-TLS route. | No trust in request-derived issuer; TLS peer verified; no local/cloud fallback. | `NOT_RUN` |
| SR005-NET-006 | Host/proxy failures | Test hostile Host, `Forwarded`, `X-Forwarded-Host`, scheme and client IP headers against proxy and backend. | Proxy overwrites trusted headers; Keycloak only trusts designated proxy path/addresses. | `NOT_RUN` |

## Vendor guidance and open points

Keycloak health endpoints are served from management port 9000 by default when enabled; the vendor recommends keeping management endpoints private. The [reverse proxy guidance](https://www.keycloak.org/server/reverseproxy) says trusted proxies must overwrite forwarded headers and direct client bypass must be restricted. These are configuration requirements only; no network control is implemented or verified.

No TLS mode, hostnames, firewall rules, reverse proxy, public endpoint, or administrative access method was changed. Do not infer cloud network readiness from local Compose.
