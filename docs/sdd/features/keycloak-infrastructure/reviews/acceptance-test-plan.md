# SEC-003 SR-003 Acceptance-Test Plan

**Suite ID:** AIOS-TEST-SEC-003-SR-003  
**Status:** `PLANNED — all scenarios NOT_RUN`  
**Environment:** Future explicitly authorized disposable local, cloud-staging, database, BFF, and recovery environments  
**Relationship:** Supplements the 29 proposed scenarios in [acceptance-tests.md](../acceptance-tests.md); it does not replace them.

## Scenarios

| Test ID | Related requirements / existing tests | Scenario and required result | Evidence owner(s) | Status |
|---|---|---|---|---|
| SR3-AT-001 | FR-001, FR-009; AT-SEC003-001, 007 | Provision an authorized local test instance. Verify its unique issuer, approved realm, dedicated DB/role, durable state, and absence of default/bootstrap admin after setup. | Engineering, DBA, Security | `NOT_RUN` |
| SR3-AT-002 | FR-001, FR-004; AT-SEC003-002 | Run two simultaneous local fixtures. Verify issuer, DB, credentials, signing state, sessions, backup sets, and identity mappings are independent. | Engineering, Security, DBA | `NOT_RUN` |
| SR3-AT-003 | FR-002, FR-004, FR-009; AT-SEC003-003 | Verify cloud tenant-per-realm design and separate cloud instance against each local fixture; same email/subject must not link or authenticate across instances. | Engineering, Security | `NOT_RUN` |
| SR3-AT-004 | FR-003, FR-022; AT-SEC003-004 | Compare development/test/staging/production configuration. Reject production identity/secrets in lower environments and any unapproved issuer/client/redirect crossover. | Engineering, Security | `NOT_RUN` |
| SR3-AT-005 | FR-010, FR-012; AT-SEC003-008, 010 | Verify BFF confidential client, exact issuer/audience/client validation, allowlisted claims, and server-side provider-token handling; reject invalid/wrong-instance tokens. | Engineering, Security | `NOT_RUN` |
| SR3-AT-006 | FR-011, FR-026; AT-SEC003-009 | Submit wildcard, hostile, wrong-scheme/host/port, and unapproved post-logout redirects. Confirm all are rejected and approved paths remain exact. | Engineering, Security | `NOT_RUN` |
| SR3-AT-007 | FR-012, FR-013; AT-SEC003-010, 011 | Rotate signing keys and exercise BFF/JWKS cache overlap. Confirm unique per-instance keys, valid overlap behavior, and rejection after retirement. | Security, Engineering | `NOT_RUN` |
| SR3-AT-008 | FR-014, FR-015; AT-SEC003-012, 013 | Verify the approved MFA/passkey/password/brute-force/admin policy on the selected release; missing policy values or unapproved bypass must block production readiness. | Security, Operations | `NOT_RUN` |
| SR3-AT-009 | FR-015, FR-027; AT-SEC003-013, 014 | Exercise one-time protected bootstrap, admin MFA/private path, bootstrap removal, account attribution, and configuration-change audit. | Security, Engineering, Operations | `NOT_RUN` |
| SR3-AT-010 | FR-016, FR-027, FR-029; AT-SEC003-014, 027 | Exercise approved account recovery, disablement, ownership transfer, uninstall/export, and deletion behavior; verify no local/cloud identity sync. | Product Owner, Security, Engineering, Operations | `NOT_RUN` |
| SR3-AT-011 | FR-012, FR-032; AT-SEC003-010, 029 | Validate OIDC discovery over verified TLS; reject mismatched discovery issuer, audience, signature, algorithm, nonce, time claims, and unknown JWKS key. | Engineering, Security | `NOT_RUN` |
| SR3-AT-012 | FR-017, FR-018; AT-SEC003-017 | Verify each Keycloak login can access only its own database/schema, cannot create roles or access unrelated databases, and has only DBA-approved startup privileges. | DBA, Security | `NOT_RUN` |
| SR3-AT-013 | FR-018, FR-019; AT-SEC003-017, 018 | Execute fresh startup and supported schema upgrade using the approved credential model; verify actual privileges before/after and confirm Sequelize does not manage Keycloak schema. | DBA, Engineering | `NOT_RUN` |
| SR3-AT-014 | FR-017, FR-018; SEC-002 AT-022, AT-023 | Verify the Keycloak role is distinct from AIOS runtime/migration/test roles and report AIOS `aios` role evidence separately; an administrator test is not accepted as least-privilege proof. | DBA, Security | `NOT_RUN` |
| SR3-AT-015 | FR-022, FR-023, FR-024, FR-026; AT-SEC003-023, 024 | Scan source, images, command lines, frontend bundles, logs, and diagnostics for secrets; inject missing/invalid secret references and verify explicit startup failure and scoped rotation. | Security, Engineering, Operations | `NOT_RUN` |
| SR3-AT-016 | FR-025; AT-SEC003-022 | Inspect frontchannel, BFF/Keycloak, Keycloak/database, proxy/backend, and backup paths. Verify TLS/certificate checks across approved trust boundaries and at-rest encryption/key recovery. | Security, DBA, Operations | `NOT_RUN` |
| SR3-AT-017 | FR-020, FR-024; AT-SEC003-019 | Verify backups are transactionally consistent, encrypted, access-controlled, labeled to one instance, and do not treat realm export as a complete backup. | DBA, Security, Operations | `NOT_RUN` |
| SR3-AT-018 | FR-021, FR-033; AT-SEC003-020, 021 | Restore a matching DB/image/config/key-reference set into isolation; validate intended issuer/JWKS/client/admin/login; reject corrupt or wrong-instance restore. | DBA, Security, Operations | `NOT_RUN` |
| SR3-AT-019 | FR-020, FR-021, FR-029, FR-033; AT-SEC003-020, 027 | Verify approved retention and deletion behavior across live identity state, event logs, backups, export, and uninstall without implicitly deleting AIOS application data. | Product Owner, DBA, Operations, Security | `NOT_RUN` |
| SR3-AT-020 | FR-014, FR-015, FR-032; AT-SEC003-013, 025 | Verify event fields, administrator changes, authentication failures, and diagnostic logs are privacy-minimized, access-controlled, redacted, and alertable without raw credentials/content. | Security, Operations | `NOT_RUN` |
| SR3-AT-021 | FR-007, FR-008, FR-026; AT-SEC003-015, 016 | Exercise healthy, slow, failed-DB, missing-secret, failed-discovery, and process-restart conditions. Verify readiness gates traffic and identity state persists; no fallback is allowed. | Engineering, Operations | `NOT_RUN` |
| SR3-AT-022 | FR-026, FR-032; AT-SEC003-025 | Verify private health/management endpoints, alert routes, patch/image drift, certificate/key expiry, backup failure, disk pressure, and alert redaction. | Operations, Security | `NOT_RUN` |
| SR3-AT-023 | FR-028, FR-034; AT-SEC003-006, 026 | Validate image provenance/digest and approved release; rehearse supported patch/upgrade and failed migration recovery with a matching backup. | Engineering, Security, Operations | `NOT_RUN` |
| SR3-AT-024 | FR-030, FR-031; AT-SEC003-005, 009, 028 | Verify stable cloud HTTPS hostname/issuer, proxy header overwrite, private BFF route, admin/DB/management isolation, and no direct backend bypass. | Engineering, Security, Operations | `NOT_RUN` |
| SR3-AT-025 | FR-010, FR-012, FR-016, FR-022; AT-SEC003-029 | Verify end-to-end BFF readiness for only the configured Keycloak instance, including wrong issuer, provider outage, secret failure, rotated key, and recovered provider. Keep all protected routes disabled until their separate gate passes. | Engineering, Security | `NOT_RUN` |

## Status and execution rules

- Exactly 25 scenarios are listed; all are initially `NOT_RUN`.
- A scenario may be changed to `PASS` only after an authorized execution records environment/version, procedure, evidence artifact, responsible role, and result.
- Use `FAIL`, `BLOCKED`, or `NOT_APPLICABLE` with rationale when appropriate. Do not convert an unexecuted, skipped, blocked, or documentation-only check into `PASS`.
- Several scenarios depend on undecided Product Owner values or unapproved infrastructure. Keep them `NOT_RUN` until authorized prerequisites exist.
- No tests were executed while preparing this plan. No implementation or production authorization is implied.
