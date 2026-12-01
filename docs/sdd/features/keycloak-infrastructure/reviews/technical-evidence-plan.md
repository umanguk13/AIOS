# SEC-003 Technical Evidence Plan

**Plan ID:** AIOS-SEC-003-SR-003-TECH-EVIDENCE  
**Status:** SR-004 Product Owner directions recorded; evidence packages remain proposed and no environment or test is authorized.  
**Purpose:** Define the evidence to collect before any implementation or specialist approval.

## Preconditions

1. Keep the accepted architecture: self-hosted Keycloak; one independent instance per local installation; separate cloud instance; no automatic identity synchronization; browser and desktop through their associated Node.js BFFs; separate Keycloak database and credentials.
2. Resolve or explicitly track the Product Owner questions in the [SR-003 follow-up register](product-owner-follow-up-sr003.md). Do not fill missing values by assumption.
3. Assign accountable Security, Engineering, DBA, Operations, and privacy/legal reviewers. Existing self-attested role statements do not supply separate designation evidence.
4. Select a supported Keycloak/PostgreSQL/platform combination before building release-specific evidence. Pin the approved image digest and record provenance.
5. Obtain explicit authorization for each disposable test environment. This plan itself does not install Keycloak, provision databases/roles, or change application/infrastructure code.

## Evidence work packages

| Package | Owner(s) | Dependencies | Evidence to produce | Related approval gates |
|---|---|---|---|---|
| TE-01 — Product and privacy boundary | Product Owner; privacy/legal reviewer; Security Owner | Reviewed [privacy review](privacy-review.md) | Minimum profile fields/claims; explicit purposes; applicable legal/privacy determination or recorded open status; notice/support owner; local/cloud location and transfer boundaries; event/telemetry scope; retention/lifecycle decisions. Preserve all existing DEC-SEC003-01..07 outcomes. | SEC-SEC003-01, OPS-SEC003-01/02 |
| TE-02 — Release and compatibility baseline | Engineering; Security; DBA; Operations | Product topology scope; official supported-version evidence | Exact Keycloak release and immutable image digest; provenance/SBOM/extensions; compatible PostgreSQL/platform matrix; support/advisory/upgrade path; environment-specific non-secret profile schema. | SEC-SEC003-02, ENG-SEC003-01/02, DBA-SEC003-01, OPS-SEC003-01/03 |
| TE-03 — Identity and BFF contract | Engineering; Security | Approved profile/claim scope; selected release | Realm/client map; issuer and audience allowlists; exact callback/logout URIs; token/claim allowlist; state/nonce/PKCE behavior; key/JWKS overlap plan; BFF server-side token/session contract; wrong-issuer and outage behavior. | SEC-SEC003-01, ENG-SEC003-01/02 |
| TE-04 — Independent deployment topology | Engineering; Security; Operations | DEC-SEC003-02/04/05 status and platform evidence | Local per-install network/volume/loopback profile; cloud tenant-per-realm design per current DEC-SEC003-01 follow-up; fixed public hostname/issuer; proxy header overwrite; private BFF/DB/admin/management paths; two-local-plus-cloud topology diagram and negative reachability evidence. | SEC-SEC003-01/02, ENG-SEC003-01/02, OPS-SEC003-01/03 |
| TE-05 — Database and privileges | DBA; Security; Engineering | Exact Keycloak release and startup/upgrade model | Dedicated database and login role per instance; ownership/schema plan; privilege inventory before/after startup and supported upgrades; allowed and denied operation evidence; independent AIOS `aios` role status; cloud self-managed ownership plan. | DBA-SEC003-01/02, ENG-SEC003-01 |
| TE-06 — Secrets, cryptography, and transport | Security; Operations; Engineering | Selected platform and trust boundaries | Per-instance secret inventory and delivery/access model; rotation/recovery evidence; unique signing keys and overlap; TLS certificates and verified private/cloud links; at-rest/backup encryption and key custody; scans of source, images, bundles, logs, command arguments, and diagnostics. | SEC-SEC003-02, ENG-SEC003-01/02, DBA-SEC003-02 |
| TE-07 — Backup, restore, and lifecycle | DBA; Operations; Security; Product Owner | Retention and local/cloud owner decisions; selected DB release | Consistent DB backup/PITR method; separate instance labels/keys; backup access; integrity checks; owner-controlled local backup workflow; matching-image/config/DB restore; restore isolation and login/JWKS checks; approved retention and recovery targets or explicit unresolved status. | DBA-SEC003-02, OPS-SEC003-02, SEC-SEC003-01/02 |
| TE-08 — Monitoring, support, and incident response | Operations; Security; Product Owner | Privacy data/event scope; platform selection | Private readiness/liveness/metrics endpoints; redacted log schema; event access/retention; alert routing and ownership; telemetry opt-in/disabled state; patch/advisory process; incident, secret/key compromise, outage, restore, and uninstall runbooks. | SEC-SEC003-02, OPS-SEC003-01/02/03 |
| TE-09 — Authorized acceptance and closure | All accountable owners | TE-01 through TE-08; test environment and explicit approval | Test record for each [SR-003 scenario](acceptance-test-plan.md): environment/config ID, executor role, command/procedure, timestamp, output artifact, status, deviations, residual risk, and related requirement/threat/gate. | All nine specialist gates |

## Evidence record minimum fields

Every evidence item must record:

- Stable evidence ID and linked requirement/decision/threat/test/approval IDs.
- Exact environment/instance and non-secret configuration/image/database versions.
- Responsible role and evidence date, only when supplied by the actual owner.
- Procedure, expected result, observed result, artifact reference, and status (`NOT_RUN`, `PASS`, `FAIL`, `BLOCKED`, or `NOT_APPLICABLE` with rationale).
- Sensitive data handling, redaction, custody, and any access restrictions for the evidence itself.
- Exceptions, residual risk, and the accountable role that accepts or rejects it.

Do not capture passwords, tokens, private keys, recovery codes, raw user messages, or document content as evidence. Use synthetic identities and non-production credentials in authorized test fixtures.

## Stop conditions

Stop the affected package if its prerequisite is undecided, a required role is not accountable, the test environment is not explicitly authorized, or test evidence would require changing the running AIOS system. Do not substitute `aios` or PostgreSQL administrator credentials for unverified restricted-role evidence. Do not claim a provider's or Keycloak version's behavior without validating the selected release.

## SR-004 prioritized evidence collection plan

The ordering below is a dependency-led proposal. It requests evidence collection only; no owner, test environment, deployment, or implementation is authorized. Each package must identify the actual reviewer by role and must remain `NOT_RUN` until executed and evidenced.

| Priority | Evidence package | Responsible reviewer roles | Dependencies | Required artifacts and acceptance criteria | Gates |
|---|---|---|---|---|---|
| 1 | Keycloak/PostgreSQL/platform version compatibility | Engineering, DBA, Security, Operations | Product topology scope; authoritative supported-version information. | Record exact supported Keycloak release, PostgreSQL and OS/container pairing; image provenance/digest/SBOM/extensions; lifecycle/advisory/upgrade path. Accept when all pairings are supported by cited evidence and the approved immutable artifact is reproducible. | SEC-SEC003-02, ENG-SEC003-01/02, DBA-SEC003-01, OPS-SEC003-01/03 |
| 2 | Dedicated Keycloak database and role privileges | DBA, Security, Engineering | Priority 1 release; Keycloak startup and schema-upgrade procedure. | Role/owner/schema map; privilege snapshots; allowed startup/upgrade operations; negative tests denying superuser, role creation, and cross-database access. Accept only with tested least privilege for the selected release; do not assume `aios` or a separate migrator. | DBA-SEC003-01, SEC-SEC003-01/02, ENG-SEC003-01 |
| 3 | Local PostgreSQL shared-server isolation | DBA, Operations, Engineering, Security | Priority 1 compatibility; DEC-SEC003-02 Product Owner selection; separate database/role design. | Per-install server/process/network/storage boundary; resource and lifecycle assessment; credential/role map; cross-database denial and separate backup evidence. Accept when one test installation cannot read or administer the other database or any other local installation. | DBA-SEC003-01/02, OPS-SEC003-01/02, ENG-SEC003-01 |
| 4 | Cloud self-managed PostgreSQL architecture | DBA, Operations, Security, Engineering | Priority 1 compatibility; provider/region/platform decisions; named accountable operators. | Topology, host/network/TLS boundaries, ownership, patch/monitoring, database role, backup/PITR/restore, region and access-location evidence. Accept when self-managed ownership is assigned and the approved architecture and recovery boundaries are evidenced; no provider/region is assumed. | DBA-SEC003-01/02, SEC-SEC003-02, ENG-SEC003-02, OPS-SEC003-01/02 |
| 5 | Secrets and cryptographic key management | Security, Operations, Engineering, DBA | Platform/runtime facilities selected; per-instance secret inventory and trust boundaries. | Secret delivery/access/audit/rotation/recovery; unique signing-key lifecycle and JWKS overlap; TLS; backup encryption/key custody; source/image/bundle/log/diagnostic scan results. Accept when no secret is embedded or exposed and rotation/recovery are demonstrated in an authorized test. | SEC-SEC003-02, ENG-SEC003-01/02, DBA-SEC003-02 |
| 6 | Backup, restoration, and recovery | DBA, Operations, Security, Product Owner | Priorities 1-5; approved retention/hold policy; local/cloud destinations and keys; recovery targets. | Consistent database backup/PITR; separate instance labels/keys; encryption/access; approved expiry; matching deployment-state restore; integrity and wrong-instance isolation checks; local owner workflow. Accept after an authorized restore drill and explicit target/exception review. | DBA-SEC003-02, OPS-SEC003-02, SEC-SEC003-01/02 |
| 7 | BFF and OIDC security architecture | Engineering, Security, Product Owner, Legal/Privacy | Selected release; A1 profile/login direction; approved data/claim minimization; fixed issuers and callback origins. | Client/realm map; issuer/audience allowlists; exact redirects/logout URIs; claim allowlist; state/nonce/PKCE; server-side token/session lifecycle; email verification behavior; key rotation; logout/revocation/outage tests. Accept when wrong issuer/audience/redirect and session failures are rejected and no token reaches frontend/logs. | SEC-SEC003-01, ENG-SEC003-01/02 |
| 8 | Network, proxy, and administrator access | Engineering, Security, Operations | Cloud/local topology; trusted hostname and TLS; support/access directions PO-PRIV-SR004-A2/A6. | Ingress/egress map; trusted-proxy header handling; private BFF/database/admin paths; time-limited attributable admin access; per-session local owner and per-case cloud support authorization; reachability and audit tests. Accept when only intended paths are reachable and authorization/revocation evidence is recorded. | SEC-SEC003-02, ENG-SEC003-01/02, OPS-SEC003-01/03 |
| 9 | Monitoring, patching, ownership, and support | Operations, Security, Engineering, Product Owner, Legal/Privacy | Priorities 1-8; telemetry/data inventory; named operating owners; approved notice and retention. | Redacted event/log/metric schema; local opt-in/cloud minimized behavior; alert ownership; patch SLA and upgrade/rollback runbooks; support contacts/authorization; incident, outage, restore, compromise, and uninstall procedures. Accept when each operational owner has reviewed and exercised applicable procedures and independent privacy questions are resolved or explicitly remain blocking. | SEC-SEC003-01/02, OPS-SEC003-01/02/03 |

No evidence package is marked complete by this plan. Product Owner directions in [SR-004 decisions](product-owner-privacy-decisions-sr004.md) remain separate from each reviewer’s documented recommendation and formal approval.
