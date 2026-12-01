# SR-006 Specialist Approval Packages

**Authority:** Formal status is controlled only by [approval-register.md](../approval-register.md). All nine gates remain `PENDING`.  
**Use:** The appropriate accountable reviewer completes the confirmation field; no proposal disposition or test plan is an approval.

## Security

### SEC-SEC003-01 — Identity, realm, OIDC and privacy security

- **Exact approval scope:** Threat/privacy review; realm/client and redirect policy; issuer/audience/JWKS validation; signing-key lifecycle; MFA/password/brute-force/session/account-recovery policy; admin hardening; fail-closed behavior; closure of applicable SR-003 privacy questions.
- **Relevant decisions:** DEC-SEC003-01, -06, -07, -08, -11; inherited DEC-SEC002-02/03/14/16; PO-PRIV-SR004-A1/A3/A5/A6.
- **Evidence available:** [Threat model](../threat-model.md); [SR-003 privacy review](privacy-review.md); [BFF/OIDC contract](bff-oidc-contract-validation-sr005.md); owner proposal dispositions SEC-R01–R10, R14–R15; candidate compatibility evidence.
- **Evidence missing:** Independent Legal/Privacy assessment; selected release/configuration; implemented BFF/OIDC and negative tests; exact policy values; tested realm/client, issuer, keys, admin, recovery, claims, and fail-closed controls.
- **Open risks:** All PRIV-SEC003-01..08 remain open; TH-001, TH-004..TH-009, TH-011, TH-014 remain unverified.
- **Required reviewer confirmation:** Review evidence for this exact scope; identify residual risks and whether privacy review is sufficient; state any conditions and confirm reviewer authority.
- **Response:** `APPROVE / REJECT / DEFER` — ____________________  **Reviewer / date / evidence:** ____________________
- **Current status:** `PENDING`.

### SEC-SEC003-02 — Infrastructure and operational security

- **Exact approval scope:** Container/image provenance and patch policy; TLS/proxy/hostname; network segmentation; secret delivery and key custody; backup encryption/access and compromise response.
- **Relevant decisions:** DEC-SEC003-03..05, -08..12; PO-PRIV-SR004-A2/A4/A6.
- **Evidence available:** [SR-005 compatibility](keycloak-postgresql-compatibility-sr005.md); [secrets/key evidence](secrets-and-key-management-evidence-sr005.md); [network plan](network-security-evidence-sr005.md); [backup plan](backup-recovery-evidence-sr005.md); SEC-R03/R08/R11–R14 dispositions.
- **Evidence missing:** Approved artifact provenance/SBOM and platform; deployed TLS/proxy/network tests; real secret facility and custody/rotation evidence; encrypted backup and recovery exercise; incident response evidence.
- **Open risks:** TH-002..TH-004, TH-008, TH-010, TH-012, TH-013, PRIV-SEC003-04/06.
- **Required reviewer confirmation:** Review the selected topology and actual controls; distinguish candidate image metadata from provenance validation; record residual risk and conditions.
- **Response:** `APPROVE / REJECT / DEFER` — ____________________  **Reviewer / date / evidence:** ____________________
- **Current status:** `PENDING`.

## Engineering

### ENG-SEC003-01 — Local deployment, compatibility and BFF contract

- **Exact approval scope:** Local container/network/volume profile; environment-specific config; BFF OIDC client/callback contract; readiness/restart; supported version compatibility and reproducibility.
- **Relevant decisions:** DEC-SEC003-01/02, -06..11; inherited DEC-SEC002-02/14/16.
- **Evidence available:** SEC-003 spec/task plan; SR-005 architecture and candidate compatibility report; BFF contract; exact SR-005-R1.1 disposable experiment proposal; ENG-R01–R04 dispositions.
- **Evidence missing:** Safe completed local validation; approved versions/digests; tested local profile; DB privilege and readiness/restart results; BFF implementation and test results; desktop channel design.
- **Open risks:** Host-capacity blocker; no runtime profile; `aios` role unverified; OIDC and desktop behavior absent.
- **Required reviewer confirmation:** Confirm local profile is reproducible and isolated, version pairing supported, tested lifecycle/BFF contracts meet scope, and remaining limitations are acceptable.
- **Response:** `APPROVE / REJECT / DEFER` — ____________________  **Reviewer / date / evidence:** ____________________
- **Current status:** `PENDING`.

### ENG-SEC003-02 — Cloud platform, edge and backchannel

- **Exact approval scope:** Cloud container platform, proxy/load balancer, private BFF backchannel, stable hostname, admin path, scaling design, and direct-backend-bypass prevention.
- **Relevant decisions:** DEC-SEC003-01, -03..05, -09..12.
- **Evidence available:** Cloud topology proposals; ENG-R05/R06 dispositions; privacy residency/support directions; current constraints in SEC-003 spec.
- **Evidence missing:** Provider/region/platform/edge/hostname/route selection; TLS/proxy configuration; admin and backend reachability tests; operational capacity/failure evidence.
- **Open risks:** No cloud topology or location; candidate single-node scope has no approved targets; no availability/HA claim.
- **Required reviewer confirmation:** Confirm concrete cloud topology and trust paths, tested bypass prevention and private routes, plus any residual risk and availability limits.
- **Response:** `APPROVE / REJECT / DEFER` — ____________________  **Reviewer / date / evidence:** ____________________
- **Current status:** `PENDING`.

## DBA

### DBA-SEC003-01 — Local database placement, role and schema lifecycle

- **Exact approval scope:** Dedicated Keycloak database/schema ownership and login role; exact startup/upgrade privileges; denied cross-database/admin operations; supported PostgreSQL version and local shared-server placement.
- **Relevant decisions:** DEC-SEC003-02, -08, -11; inherited separate AIOS/Keycloak credentials.
- **Evidence available:** [DB privilege plan](database-privilege-validation-sr005.md); exact disposable test proposal; DBA-R01–R03 dispositions; compatibility candidate evidence.
- **Evidence missing:** Executed test; actual Keycloak grants/ownership and fresh-start/upgrade behavior; denied operation output; DBA acceptance; separate actual AIOS `aios` role verification.
- **Open risks:** Host capacity prevents proposed test; privilege requirements unknown; shared-server resource and blast-radius evidence absent.
- **Required reviewer confirmation:** Verify actual role attributes, membership, ownership and tested necessary operations for selected release; confirm denied operations and any residual privileges.
- **Response:** `APPROVE / REJECT / DEFER` — ____________________  **Reviewer / date / evidence:** ____________________
- **Current status:** `PENDING`.

### DBA-SEC003-02 — Cloud database, backup and restore

- **Exact approval scope:** Cloud PostgreSQL ownership/hosting, TLS/network, backup/PITR/restore rights, encryption/key custody, role separation and restore evidence.
- **Relevant decisions:** DEC-SEC003-03, -08..10.
- **Evidence available:** DBA-R04/R05 dispositions; [backup/recovery plan](backup-recovery-evidence-sr005.md); Product Owner residency and lifecycle directions.
- **Evidence missing:** Named DBA/Operations roles; provider/region/service; selected DB release; backup policy, retention, key custody, approved targets and actual restore drill.
- **Open risks:** Provider/region and data location unknown; no recovery owner/target; no backup evidence.
- **Required reviewer confirmation:** Confirm the selected service and roles satisfy the approved lifecycle, security and restore objectives; document residual risks and evidence.
- **Response:** `APPROVE / REJECT / DEFER` — ____________________  **Reviewer / date / evidence:** ____________________
- **Current status:** `PENDING`.

## Operations

### OPS-SEC003-01 — Provisioning and day-to-day operations

- **Exact approval scope:** Local/cloud provisioning ownership; readiness/health; monitoring/alerts; patching; incident runbooks and support model.
- **Relevant decisions:** DEC-SEC003-03/04/06/07/09/11/12; PO-PRIV-SR004-A4/A5/A6.
- **Evidence available:** OPS-R01–R03/R05 dispositions; operations proposal and SR-005 readiness evidence; current local/container requirements.
- **Evidence missing:** Named roles, support hours/channels, service monitoring, redacted log sinks, alert thresholds, patch/upgrade runbooks, incident exercise and evidence.
- **Open risks:** No service is provisioned; local owner and cloud support boundaries are not operationalized; telemetry/privacy requirements untested.
- **Required reviewer confirmation:** Confirm accountable operators and reviewed runbooks, health/alert/privacy behavior, patch process and support boundaries.
- **Response:** `APPROVE / REJECT / DEFER` — ____________________  **Reviewer / date / evidence:** ____________________
- **Current status:** `PENDING`.

### OPS-SEC003-02 — Backup, restore and recovery operations

- **Exact approval scope:** Encrypted instance-specific backups; restore drills; retention; local recovery responsibilities; cloud RPO/RTO/availability targets and disaster recovery.
- **Relevant decisions:** DEC-SEC003-07/10; PO-PRIV-SR004-A2/A3.
- **Evidence available:** OPS-R04 disposition; [backup/recovery plan](backup-recovery-evidence-sr005.md); Product Owner directions for local export and approved expiry.
- **Evidence missing:** Selected mechanisms/destinations; approved retention, RPO/RTO, region, keys and owners; successful and negative restore drills.
- **Open risks:** No backup exists; no recovery targets or restore evidence; local/cloud lifecycle remains unresolved.
- **Required reviewer confirmation:** Confirm backup scope/ownership/retention and witnessed restore evidence meet approved objectives, including wrong-instance/corrupt backup handling.
- **Response:** `APPROVE / REJECT / DEFER` — ____________________  **Reviewer / date / evidence:** ____________________
- **Current status:** `PENDING`.

### OPS-SEC003-03 — Release scope, upgrades, capacity and production gate

- **Exact approval scope:** First-release topology; rollback/upgrade process; capacity/HA claims; production rollout gates.
- **Relevant decisions:** DEC-SEC003-04/05/10/11.
- **Evidence available:** OPS-R06 disposition; SR-005/R1.1 candidate resource estimates and blocked host assessment.
- **Evidence missing:** Approved topology and support/availability targets; measured workload capacity; tested upgrade/restore/failure behavior; support coverage and release acceptance.
- **Open risks:** Host memory blocker; one-node direction is candidate-only; no HA or availability evidence.
- **Required reviewer confirmation:** Confirm an explicit release scope, measured capacity and recovery evidence; reject unsupported HA/availability claims; confirm stop/rollback gates.
- **Response:** `APPROVE / REJECT / DEFER` — ____________________  **Reviewer / date / evidence:** ____________________
- **Current status:** `PENDING`.

## Governance reminder

The SR-002 owner reviews record `ACCEPT` for 32 proposal items, while the formal review packages above are still pending. Product Owner directions, a conditional disposable-test plan, and successful documentation checks do not change gate status. Any reviewer response must be recorded in the authoritative register by an authorized reviewer.
