# AIOS SEC-003 SR-005-R1 result

**Date:** 2026-11-26  
**Status:** `SR005R1_PARTIAL` — Docker recovered; experiment stopped because safe host memory headroom was not established.  
**Implementation authorization:** NOT GRANTED.

## Executive summary and Docker recovery

Initially `docker info` failed because `//./pipe/dockerDesktopLinuxEngine` could not be found. After the user confirmed Docker Desktop was ready, `desktop-linux` communicated with Linux/amd64 Engine 29.8.1. The assistant did not start or configure Docker. See [recovery details](docker-recovery-sr005-r1.md), [initial diagnostics](evidence/sr005-r1/initial-diagnostics.md), and [post-recovery evidence](evidence/sr005-r1/recovery-inventory.md).

## Inventory and authorization

[Resource inventory](docker-resource-inventory-sr005-r1.md) succeeded after recovery. Unexpected preexisting containers, network and volume bear an SR-005-R1-like project name. The user recognizes the project, says it is inactive, and requested it remain untouched; its prior results were not verified. These resources were not created by this session and must not be reused or removed. The existing AIOS Compose declares PostgreSQL and Redis but is not evidence of live resources. Docker reports 8 CPUs and 3868856320 bytes total memory; the last Windows available memory reading was 605348 KiB. Linux `MemAvailable` was 3129604 kB, but is not independent host memory; safe headroom is not established. The conservative 2 GiB Windows available-memory target was not met; it is not a vendor minimum.

This session pulled no image and created no container, database, role, network, volume, credential, realm or user. Experiment authorization has not been requested or granted. A recovery confirmation is not experiment authorization. The [isolation design](isolated-environment-design-sr005-r1.md) must be finalized after resource sufficiency is addressed and presented for explicit approval.

## Versions and test results

The unapproved candidates remain Keycloak 26.8.2, PostgreSQL 16.16, and Java 21. The candidate image digests appear in the [design](isolated-environment-design-sr005-r1.md) and were already locally present. Existing stopped containers reference those digests, but this is not evidence of successful tests, running application versions or image provenance.

- [PostgreSQL role and schema tests](database-privilege-test-results-sr005-r1.md): `NOT_RUN`.
- [Keycloak startup, admin, realm and restart/persistence](keycloak-startup-test-results-sr005-r1.md): `NOT_RUN`.
- [Database, network, volume and port isolation](database-isolation-test-results-sr005-r1.md): `NOT_RUN`.
- [Cleanup and existing-resource verification](cleanup-verification-sr005-r1.md): `NOT_RUN`; no test resources created so far.
- BFF/OIDC, backup/restore, production secrets and operations tests: `NOT_RUN`; carry forward the SR-005 [BFF/OIDC contract](bff-oidc-contract-validation-sr005.md), [backup plan](backup-recovery-evidence-sr005.md), [secrets plan](secrets-and-key-management-evidence-sr005.md) and [operations plan](operations-readiness-evidence-sr005.md).

| Test ID | Requirement | Environment | Versions | Preconditions | Steps | Expected result | Actual result | Evidence | Status | Limitations |
|---|---|---|---|---|---|---|---|---|---|---|
| R1-OTHER-01 | H BFF/OIDC, backup, secrets and operations | No production or experimental integration | Candidates only; no tested runtime | Separate authorized implementation and test plans | Execute SR-005 contract and evidence plans when authorized | Required behavior and recovery proven with appropriate evidence | Outside this experiment; no tests executed | [BFF/OIDC contract](bff-oidc-contract-validation-sr005.md), [backup plan](backup-recovery-evidence-sr005.md), [secrets plan](secrets-and-key-management-evidence-sr005.md), [operations plan](operations-readiness-evidence-sr005.md) | NOT_RUN | Plans do not establish implementation, security, recovery or operational readiness. |

## Governance and readiness

All nine specialist gates remain `PENDING`: SEC-SEC003-01, SEC-SEC003-02, ENG-SEC003-01, ENG-SEC003-02, DBA-SEC003-01, DBA-SEC003-02, OPS-SEC003-01, OPS-SEC003-02 and OPS-SEC003-03. The [approval register](../approval-register.md) is authoritative; technical evidence is not approval.

SR-006 readiness is not established. Reassess host headroom and inventory when conditions permit, then present the complete uniquely isolated plan for explicit experiment authorization; do not touch the recognized preexisting project. All actual infrastructure tests, cleanup verification and specialist review remain outstanding. No production Keycloak, OIDC, BFF or existing AIOS infrastructure change is authorized.
