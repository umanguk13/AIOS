# AIOS SEC-003 SR-005-R1.1 result

**Date:** 2026-11-27  
**Status:** `SR005R11_BLOCKED_RESOURCE_CAPACITY`  
**Scope:** Timestamped read-only resource reassessment, existing-resource preservation and proposed isolated experiment plan.  
**Implementation authorization:** NOT GRANTED.  
**Experiment authorization:** CONDITIONAL for a future run of the exact plan, only after every preflight gate passes. Execution is NOT AUTHORIZED now.

All Docker inventory and host inspection commands were read-only. One local loopback port availability probe briefly bound and released a temporary listener; it did not create a persistent socket or Docker resource. No repository implementation or Compose file was changed.

## 1. Executive summary

Windows has 8,115,187,712 bytes of physical RAM; the latest measured Windows available physical memory was 859,586,560 bytes (839,440 KiB, 0.801 GiB). The proposed service limits plus runtime allowance total an estimated 2.75 GiB, with a retained 2 GiB Windows reserve. This produces a conservative pre-start requirement of 4.75 GiB available physical RAM, which is not met. The current memory shortfall is approximately 3.949 GiB against that planning precondition. The threshold is an engineering safety estimate, not a vendor minimum.

Docker was intermittently unavailable on the initial check, then recovered during read-only probes without any start/stop command from this session. Latest verified inventory shows Linux amd64 Engine 29.8.1, 8 CPUs, and 3,868,856,320 bytes Docker-reported memory. This is a Docker VM/engine limit, not additional Windows RAM. C: has 53,332,013,056 bytes free (49.67 GiB), adequate for the estimated storage reserve, but disk capacity does not offset the memory blocker.

The previously recognized `aios-sec003-sr005-r1-20261126` resources remain stopped and untouched. A separate `pantryloop-n1` stack was running at the latest inventory, and is also explicitly excluded. No image was pulled, no container/network/volume/database/role was created or changed, and no credentials were generated.

## 2. Docker recovery and resource preservation

At 09:57 the selected `desktop-linux` context failed with `//./pipe/dockerDesktopLinuxEngine` missing and WSL listed `docker-desktop` stopped. By 10:01–10:02 Docker CLI/API and inventory succeeded; WSL listed the distro running. This session issued no Docker Desktop, service, WSL, settings, or context change. The reason for the state change is unknown. A future preflight must repeat readiness checks.

The complete read-only inventory and proposed name/port checks are in [Docker resource preservation](docker-resource-preservation-sr005-r1-1.md). Important exclusions:

- Recognized/stopped project `aios-sec003-sr005-r1-20261126`, its two containers, network and PostgreSQL volume.
- Running `pantryloop-n1` Redis, RabbitMQ and PostGIS/PostgreSQL containers, network and data volumes.
- Existing BuildKit, CI and other containers, images, networks and volumes.

No listed resource may be reused, restarted, stopped, renamed, attached to or removed by the experiment.

## 3. Historical storage and memory comparison

See [storage and memory comparison](storage-memory-comparison-sr005-r1-1.md). Compared with the 2026-11-26 storage investigation, C: free increased by 3,200,929,792 bytes and the Docker data VHDX file length increased by 2,643,460,096 bytes. The main VHDX file length is unchanged. Docker accounting increased across image, volume and build-cache categories; these values are rounded Docker reporting and cannot establish NTFS physical allocation or cause.

Docker currently lists both candidate image digests locally. No image pull or provenance verification was performed.

## 4. Proposed experiment

The [isolated experiment plan](isolated-experiment-plan-sr005-r1-1.md) defines the exact proposed project, containers, images/digests, internal network, PostgreSQL volume, loopback-only Keycloak port, memory/CPU caps, synthetic credential handling, tests, cleanup and rollback. The exact proposed project/container/network/volume names did not appear in the latest inventory; loopback port 18080 had no listener or Docker mapping at that snapshot. These are point-in-time checks and must be repeated before any future creation.

Resource assumptions and provenance are detailed in [resource estimate](experiment-resource-estimate-sr005-r1-1.md). The exact proposed pre-start available-memory condition is 4.75 GiB. Since current availability is 0.801 GiB, **do not run the experiment on this host now**. Wait until adequate host memory is available or use a separate test machine. If images are missing during a future preflight, stop and seek separate approval before any pull.

## 5. Test status

| Test ID | Requirement | Environment / versions | Preconditions | Steps | Expected result | Actual result | Evidence | Status | Limitations |
|---|---|---|---|---|---|---|---|---|---|
| R1.1-HOST-01 | A host resource measurement | Windows 11; Docker 29.8.1; WSL 2 | Read-only inspection | Measure RAM, commit, C: capacity, VHDX lengths, Docker limits and disk accounting | Timestamped exact/rounded values separated | Collected; see host and comparison reports | [Host readiness](host-resource-readiness-sr005-r1-1.md) | PASS (inspection) | No sustained capacity test. |
| R1.1-INV-01 | B/C inventory and preservation | `desktop-linux`, Linux amd64 | Engine reachable | Inventory containers, networks, volumes, images, ports, project labels | Identify existing resources and avoid overlap | Latest inventory succeeded; recognized resources preserved; exact proposed names absent at snapshot | [Preservation inventory](docker-resource-preservation-sr005-r1-1.md) | PASS (snapshot) | State can change; revalidate before execution. |
| R1.1-CAP-01 | E safe resource capacity | Windows host; Docker reports 3.603 GiB max | Proposed estimated workload 2.75 GiB plus 2 GiB Windows reserve | Compare measured available RAM to 4.75 GiB planning threshold | Meet threshold without reducing host reserve | 0.801 GiB available | [Resource estimate](experiment-resource-estimate-sr005-r1-1.md) | BLOCKED | Estimates are engineering assumptions; not vendor minima. |
| R1.1-AUTH-01 | G explicit Product Owner checkpoint | Proposed isolated environment only | Complete plan and readiness status | Present exact plan for accept/reject; no resource action | Explicit decision before any future infrastructure action | Product Owner conditionally approved this exact plan for future execution after every preflight passes; current capacity gate fails, so execution is not authorized now | [Experiment plan](isolated-experiment-plan-sr005-r1-1.md) | BLOCKED | Conditional approval cannot waive the documented resource gate. |
| R1.1-DB-01 | PostgreSQL privilege validation | Disposable PostgreSQL 16.16, not created | Capacity + explicit authorization | Execute role, ownership, schema, initialization, upgrade and denial tests | Record actual allowed/denied operations | Not executed | Proposed test cases in [experiment plan](isolated-experiment-plan-sr005-r1-1.md) | NOT_RUN | No DBA approval implied. |
| R1.1-KC-01 | Keycloak startup/realm/restart | Disposable Keycloak 26.8.2, not created | Capacity + explicit authorization | Startup, readiness, synthetic admin/realm/account, restart and persistence | Readiness and DB-backed state persist | Not executed | Proposed test cases in [experiment plan](isolated-experiment-plan-sr005-r1-1.md) | NOT_RUN | No production readiness/OIDC claim. |
| R1.1-ISO-01 | Database/network/volume/port boundary | No test environment created | Capacity + explicit authorization | Inspect actual DB role/target, network, mounts and loopback mapping | Dedicated test resources only; no AIOS attachments | Not executed | Proposed topology in [experiment plan](isolated-experiment-plan-sr005-r1-1.md) | NOT_RUN | Plan is not runtime proof. |
| R1.1-CLEAN-01 | Cleanup and preservation | No test resources created by this stage | Successful authorized experiment | Stop exact Compose project, inspect exact IDs/labels, remove only unique test volume and credentials | Test resources removed; existing resources unchanged | No cleanup action required; no resources created | Cleanup procedure in [experiment plan](isolated-experiment-plan-sr005-r1-1.md) | NOT_RUN | Future cleanup must stop on any identity ambiguity. |
| R1.1-OTHER-01 | BFF/OIDC, backup, production operations | Out of scope | Separate authorization and review | Execute the SR-005 plans in their own stages | Appropriate separately reviewed evidence | Not executed | SR-005 BFF/OIDC, backup, secrets and operations plans | NOT_RUN | This infrastructure-readiness stage proves none of them. |

## 6. Governance and recommendation

The nine specialist gates remain `PENDING`:

- SEC-SEC003-01
- SEC-SEC003-02
- ENG-SEC003-01
- ENG-SEC003-02
- DBA-SEC003-01
- DBA-SEC003-02
- OPS-SEC003-01
- OPS-SEC003-02
- OPS-SEC003-03

No status in the authoritative approval register was changed. No implementation authorization was granted. The Product Owner conditionally approved the exact proposed experiment for future execution only after all preflight gates pass; current host capacity fails, so no experiment may be executed now.

**Recommendation:** wait for materially higher Windows available physical memory or move the disposable validation to a separate test machine. Then repeat resource readiness and inventory checks and execute only if every preflight gate for the conditionally approved exact plan passes; any plan revision requires renewed approval. No production service, BFF/OIDC implementation, or existing AIOS infrastructure change is authorized.
