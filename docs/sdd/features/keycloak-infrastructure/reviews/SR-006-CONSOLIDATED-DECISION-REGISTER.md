# SR-006 Consolidated Decision Register

**Scope:** Current SEC-003 decisions and the historical Product Owner, privacy, and technical review dispositions through SR-005-R1.1.  
**Authority:** [SEC-003 decisions](../decisions.md) and [approval register](../approval-register.md). This consolidation does not amend either register.

## Current architecture constraints inherited from SEC-002

| Decision ID | Current constraint | Status and boundary |
|---|---|---|
| DEC-SEC002-01 / DEC-SEC002-13 | Self-hosted Keycloak is the primary identity provider. | Binding Product Owner direction; not a deployment approval. |
| DEC-SEC002-02 | Each local AIOS installation has its own Keycloak instance and identity state. | Binding; no shared local identity state. |
| DEC-SEC002-03 | Cloud AIOS has a separate Keycloak instance. | Binding; no local/cloud identity state sharing. |
| DEC-SEC002-14 | Browser authentication uses the Node.js BFF. | Binding target; BFF/OIDC implementation is absent. |
| DEC-SEC002-16 | Desktop authentication uses the associated local Node.js BFF. | Binding boundary; desktop shell/channel/session details remain unselected and require Security/Engineering review. |
| DEC-SEC002-02/03 and SEC-003 FR-032 | No automatic account linking or identity synchronization across installations or between local and cloud. | Binding; any future federation requires a separate decision and review. |

## SEC-003 decisions

| Decision ID | Decision statement and current status | Owner | Required specialist validation | Evidence | Remaining dependencies |
|---|---|---|---|---|---|
| DEC-SEC003-01 | One AIOS realm per independent Keycloak instance; reserve `master` for administration; cloud tenant-per-realm selected by the Product Owner, pending validation. | Product Owner; Security and Engineering validation | Security, Engineering | [Decision register](../decisions.md); [SR-002 owner review](owner-product-owner-review.md); [specification](../spec.md) | Validate tenant lifecycle, administration, isolation semantics, issuer/client mapping, and tests. No cloud configuration exists. |
| DEC-SEC003-02 | One PostgreSQL server per independent local installation selected, with separate AIOS and Keycloak databases/roles; conditional on DBA/Operations validation. | Product Owner; DBA and Operations validation | DBA, Operations | [Decision register](../decisions.md); [SR-002 DBA/Operations reviews](owner-dba-review.md), [operations](owner-operations-review.md) | Demonstrate resource/lifecycle feasibility, role separation, cross-database denial, backup/restore ownership, and actual `aios` role status. |
| DEC-SEC003-03 | Self-managed PostgreSQL selected for cloud, conditional on named DBA/Operations ownership and hosting, compatibility, patch, backup, and restore evidence. | Product Owner; DBA, Operations, Security validation | DBA, Operations, Security | [Decision register](../decisions.md); [SR-002 owner review](owner-dba-review.md) | Name accountable roles; select provider/region/platform; validate TLS, compatibility, patching, backup/PITR, recovery and access boundaries. |
| DEC-SEC003-04 | Single Linux VM/container host is a candidate direction only. No provider, region, platform, edge, TLS mode, hostname, admin path, or BFF backchannel is selected. | Product Owner; Engineering, Security, Operations | Engineering, Security, Operations | [Decision register](../decisions.md); [owner review](owner-engineering-review.md) | Bounded topology proposal, private ingress/admin/database paths, trusted proxy, fixed issuer, and support ownership. |
| DEC-SEC003-05 | Single-node cloud is a candidate first-release direction only. Availability/support/recovery targets are deferred; no HA or availability claim is approved. | Product Owner; Operations, Security | Operations, Security, Engineering | [Decision register](../decisions.md); [owner review](owner-operations-review.md) | Define support scope and measurable targets; demonstrate capacity, failure, recovery, and operational staffing before any claim. |
| DEC-SEC003-06 | Product direction: MFA for all human administrators; mandatory end-user MFA; passkey/WebAuthn preferred with reviewed fallback; passkey-first/password fallback. Exact credential, lockout, session/token, admin access, and recovery values are deferred. | Product Owner; Security and Operations | Security, Operations | [Decision register](../decisions.md); [SR-004 privacy decisions](product-owner-privacy-decisions-sr004.md) | Version-specific policy, recovery, proofing, session and lockout values; Security approval and test evidence. |
| DEC-SEC003-07 | Product direction: protected owner bootstrap, explicit reauthenticated transfer, local owner-mediated recovery, owner-controlled encrypted local backup, retain/export on uninstall. Retention remains deferred. | Product Owner; Security, Operations, Engineering | Security, Operations, Engineering | [Decision register](../decisions.md); [SR-004 privacy decisions](product-owner-privacy-decisions-sr004.md) | Proofing, revocation, backup/key custody, support model, retention, uninstall behavior and implementation evidence. |
| DEC-SEC003-08 | Open: DBA to document database owner/service/backup roles and actual Keycloak startup/schema-upgrade privileges for the selected release. Do not assume a separate migrator. | DBA, Security, Engineering | DBA, Security, Engineering | [Decision register](../decisions.md); [SR-005 DB validation](database-privilege-validation-sr005.md) | Select release; authorized disposable startup/upgrade and negative privilege testing; actual `aios` role review separately. |
| DEC-SEC003-09 | Open: select local/cloud secret delivery and key-custody facilities, owners, access audit, rotation, and recovery. | Security, Operations, Product Owner | Security, Operations | [Decision register](../decisions.md); [SR-005 secret evidence](secrets-and-key-management-evidence-sr005.md) | Platform selection, identity/access model, key custody, rotation/recovery evidence and redaction tests. |
| DEC-SEC003-10 | Open: decide encrypted local backup destination/retention and cloud backup/PITR, immutability, restore targets, and key custody. | Product Owner, Security, DBA, Operations | Security, DBA, Operations | [Decision register](../decisions.md); [SR-005 backup evidence](backup-recovery-evidence-sr005.md) | Retention and RPO/RTO decisions, backup roles, approved destinations, keys, restore drill and lifecycle policy. |
| DEC-SEC003-11 | Open: select Keycloak release stream, image provenance/digest requirements, patch cadence, upgrade path, and recovery approach. | Engineering, Security, Operations | Engineering, Security, Operations, DBA | [Decision register](../decisions.md); [candidate compatibility evidence](keycloak-postgresql-compatibility-sr005.md) | Candidate pair is not a production pin; validate supported platform, exact digest/provenance, extensions, advisory and restore path. |
| DEC-SEC003-12 | Open: define local health/logging, privacy-minimized diagnostics, cloud retention/alert routes, and local telemetry choice. | Product Owner, Security, Operations | Security, Operations; independent Legal/Privacy input | [Decision register](../decisions.md); [SR-004 privacy decisions](product-owner-privacy-decisions-sr004.md) | Exact fields, sinks, access, retention, consent/legal determination, owner controls, and log-output tests. |

## SR-002 Product Owner review dispositions

The 32 rows below are item-level dispositions in the owner-led proposal reviews. All were recorded as `ACCEPT`; they are not formal specialist approvals. The source preserves blank rationale fields; no rationale is inferred. Reviewer role authority was self-attested and separate designation evidence was not supplied.

| Review ID | Scope reviewed | Disposition | Formal gate outcome |
|---|---|---|---|
| SEC-R01 | Independent Keycloak instance and realm isolation | ACCEPT | SEC-SEC003-01/02 remain PENDING |
| SEC-R02 | OIDC issuer, audience, JWKS and redirect validation | ACCEPT | SEC-SEC003-01 remains PENDING |
| SEC-R03 | Signing-key lifecycle and rotation | ACCEPT | SEC-SEC003-01/02 remain PENDING |
| SEC-R04 | MFA and passkey policy | ACCEPT | SEC-SEC003-01 remains PENDING |
| SEC-R05 | Password policy | ACCEPT | SEC-SEC003-01 remains PENDING |
| SEC-R06 | Brute-force defense and lockout | ACCEPT | SEC-SEC003-01 remains PENDING |
| SEC-R07 | Session, token and logout policy | ACCEPT | SEC-SEC003-01 remains PENDING |
| SEC-R08 | Administrator access and privilege separation | ACCEPT | SEC-SEC003-01/02 remain PENDING |
| SEC-R09 | Account recovery and lifecycle | ACCEPT | SEC-SEC003-01 remains PENDING |
| SEC-R10 | BFF security boundaries | ACCEPT | SEC-SEC003-01 remains PENDING |
| SEC-R11 | TLS, proxy and network security | ACCEPT | SEC-SEC003-02 remains PENDING |
| SEC-R12 | Secrets and signing-key custody | ACCEPT | SEC-SEC003-02 remains PENDING |
| SEC-R13 | Backup encryption and compromise response | ACCEPT | SEC-SEC003-02 remains PENDING |
| SEC-R14 | Threat-model coverage and residual risk | ACCEPT | SEC-SEC003-01/02 remain PENDING |
| SEC-R15 | Fail-closed requirements | ACCEPT | SEC-SEC003-01 remains PENDING |
| ENG-R01 | Local container and PostgreSQL topology | ACCEPT | ENG-SEC003-01 remains PENDING |
| ENG-R02 | Keycloak/PostgreSQL compatibility and image pinning | ACCEPT | ENG-SEC003-01 remains PENDING |
| ENG-R03 | Local bootstrap, readiness, restart and upgrade lifecycle | ACCEPT | ENG-SEC003-01 remains PENDING |
| ENG-R04 | OIDC and BFF integration contract | ACCEPT | ENG-SEC003-01 remains PENDING |
| ENG-R05 | Cloud deployment topology options | ACCEPT | ENG-SEC003-02 remains PENDING |
| ENG-R06 | Cloud edge, stable issuer and private BFF backchannel | ACCEPT | ENG-SEC003-02 remains PENDING |
| DBA-R01 | Local PostgreSQL placement | ACCEPT | DBA-SEC003-01 remains PENDING |
| DBA-R02 | Keycloak DB, role and schema-upgrade privilege model | ACCEPT | DBA-SEC003-01 remains PENDING |
| DBA-R03 | PostgreSQL version and compatibility | ACCEPT | DBA-SEC003-01 remains PENDING |
| DBA-R04 | Cloud PostgreSQL hosting evaluation | ACCEPT | DBA-SEC003-02 remains PENDING |
| DBA-R05 | Database TLS, network, backup and recovery controls | ACCEPT | DBA-SEC003-02 remains PENDING |
| OPS-R01 | Local installation operational boundaries | ACCEPT | OPS-SEC003-01 remains PENDING |
| OPS-R02 | Cloud provisioning ownership and trust boundaries | ACCEPT | OPS-SEC003-01 remains PENDING |
| OPS-R03 | Monitoring, alerting, telemetry privacy, patching and upgrades | ACCEPT | OPS-SEC003-01 remains PENDING |
| OPS-R04 | Backup, restore and recovery ownership | ACCEPT | OPS-SEC003-02 remains PENDING |
| OPS-R05 | Incident response and maintenance runbooks | ACCEPT | OPS-SEC003-01 remains PENDING |
| OPS-R06 | First-release scope and future HA readiness | ACCEPT | OPS-SEC003-03 remains PENDING |

Sources: [SR-002 result](../../../../implementation/AIOS-SEC-003-SR-002-RESULT.md), [Security](owner-security-review.md), [Engineering](owner-engineering-review.md), [DBA](owner-dba-review.md), and [Operations](owner-operations-review.md) owner reviews.

## SR-003 privacy findings

The eight findings remain `OPEN`; SR-003 response confirmation was not a risk score, mitigation, or residual-risk acceptance.

| Risk ID | Finding | SR-003 recorded state | Current dependency |
|---|---|---|---|
| PRIV-SEC003-01 | Excess Keycloak profile/claim/authentication metadata | OPEN | Version-specific fields, minimized claim allowlist and negative tests |
| PRIV-SEC003-02 | Issuer/subject/session confusion across independent instances | OPEN | Issuer-qualified mapping, exact trust allowlists and negative tests |
| PRIV-SEC003-03 | Excess authentication/admin/diagnostic events or unapproved retention | OPEN | Event inventory, purposes, access, redaction and approved schedule |
| PRIV-SEC003-04 | Backup/key compromise or wrong-instance restore | OPEN | Per-instance encryption/key custody, integrity and isolated restore evidence |
| PRIV-SEC003-05 | Bootstrap/recovery/transfer weakness | OPEN | Proofing, revocation, audit and lifecycle tests |
| PRIV-SEC003-06 | Unreviewed hosting/support/telemetry transfer | OPEN | Provider/region/recipient and independent privacy review |
| PRIV-SEC003-07 | Account deletion/uninstall leaves or removes unintended data | OPEN | Separate identity/application/audit/backup lifecycle and deletion tests |
| PRIV-SEC003-08 | Sensitive query values may be logged through `originalUrl` | OPEN | Route/sink review and redaction tests |

Source: [SR-003 privacy review](privacy-review.md) and [SR-004 privacy risk register](privacy-risk-register.md).

## SR-004 supplemental Product Owner directions

`PO-PRIV-SR004-A1` through `A7` are supplementary Product Owner directions, not new `DEC-SEC003` decisions or specialist/legal approvals.

| Reference | Direction recorded | Boundary that remains |
|---|---|---|
| PO-PRIV-SR004-A1 | Issuer-qualified subject maps to AIOS ID; email only for the selected email login; no display-name/business-profile duplication; minimal account state/auth metadata. | Release-specific fields, verification/recovery flow, BFF claims and independent review. |
| PO-PRIV-SR004-A2 | Local/cloud identity remain separate; local backups stay owner-controlled; future cloud backups remain in an approved region; no cross-region support without separate approval. | No provider, region, jurisdiction or access location selected. |
| PO-PRIV-SR004-A3 | Revoke access promptly; separate Keycloak, AIOS, audit and backup lifecycles; preserve/export local identity on uninstall; require approved backup expiry. | No durations, legal hold, or closure workflow approved. |
| PO-PRIV-SR004-A4 | Local telemetry disabled by default with owner opt-in; minimized cloud telemetry; exclude content/secrets/sensitive query values; local diagnostics owner-initiated with preview/redaction. | Fields, sinks, retention, legal consent and tests remain open. |
| PO-PRIV-SR004-A5 | Separate pre-use local/cloud notices; explain identity/BFF/lifecycle; provide access/export path and support contact. | No notice, contact or legal review approved. |
| PO-PRIV-SR004-A6 | Local per-session owner grant; cloud per-case customer authorization; individually attributable, time-limited, audited admin; separate content access authorization. | Enforcement UX, expiry, revocation, audit and emergency controls not tested. |
| PO-PRIV-SR004-A7 | `accept_as_product_direction` recorded for PRIV-SEC003-01 through -08. | All eight risks remain open; this is not residual-risk acceptance or proof of mitigation. |

Source: [SR-004 Product Owner privacy decision record](product-owner-privacy-decisions-sr004.md).

## SR-005 and SR-005-R1.1 technical findings

| Review | Finding | Current status and boundary |
|---|---|---|
| SR-005 | Candidate Keycloak `26.8.2`, PostgreSQL `16.16`, and bundled Java 21 compatibility evidence; candidate digests recorded. | Candidate evidence only; not production pins, image provenance approval, or runtime validation. |
| SR-005 | Existing AIOS Compose declares PostgreSQL/Redis only; DB host port is published; no Keycloak service/database/role. | Source evidence; no live role grant verification. |
| SR-005 | Production auth rejects requests; dev UUID-header adapter is non-production only; no OIDC implementation. | Source evidence; BFF contract tests are `NOT_RUN`. |
| SR-005-R1 | Docker Engine recovery/inventory stopped at memory/resource-safety gate; recognized prior resources were preserved. | No images/resources created by the experiment. |
| SR-005-R1.1 | Latest recorded Windows available memory 0.801 GiB; proposed pre-start condition 4.75 GiB; Docker-reported memory is not independent Windows headroom. | `SR005R11_BLOCKED_RESOURCE_CAPACITY`; no fresh SR-006 measurement. |
| SR-005-R1.1 | Exact disposable plan and candidate image digests, names, loopback mapping, limits, and cleanup were documented. | Product Owner conditional future approval applies only if all preflight gates pass; current execution remains unauthorized. |
| SR-005-R1.1 | Existing recognized stopped project and separate active `pantryloop-n1` resources were explicitly excluded. | Do not reuse, attach, stop, rename, or remove them; re-inventory would be needed before any future authorized run. |

Sources: [SR-005 result](../../../../implementation/AIOS-SEC-003-SR-005-RESULT.md), [SR-005-R1 result](AIOS-SEC-003-SR-005-R1-RESULT.md), [SR-005-R1.1 result](AIOS-SEC-003-SR-005-R1-1-RESULT.md), [isolated plan](isolated-experiment-plan-sr005-r1-1.md), and [resource estimate](experiment-resource-estimate-sr005-r1-1.md).

## Authority and change control

Only the designated decision owner may change Product Owner decisions, and only the authorized reviewer may update a formal specialist gate in [approval-register.md](../approval-register.md). Technical experiments are evidence, not approvals. Keep historical reports intact; correct living status statements with dated, traceable updates rather than rewriting the historical response.
