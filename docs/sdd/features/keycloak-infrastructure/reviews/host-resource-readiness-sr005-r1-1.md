# SEC-003 SR-005-R1.1 host resource readiness

**Measurement date:** 2026-11-27, local time UTC+05:30  
**Result:** `BLOCKED_RESOURCE_CAPACITY`  
**Scope:** Read-only Windows/Docker inspection. No resource was created, started, stopped, changed, or cleaned up.

## Timestamped host measurements

| Measurement | Observation | Source / interpretation |
|---|---:|---|
| Windows host total physical RAM | 8,115,187,712 bytes (7.56 GiB) | `Win32_ComputerSystem.TotalPhysicalMemory` |
| Windows available physical RAM | 859,586,560 bytes (839,440 KiB; 0.801 GiB) at 10:04 | `\Memory\Available Bytes`; an earlier `Win32_OperatingSystem` sample at 10:02 reported 839,744 KiB. These are point-in-time readings. |
| Windows physical RAM in use, derived | 7,255,601,152 bytes (total less available at 10:04) | Derived estimate, not a separate Windows counter. |
| Committed memory | 18,070,532,096 bytes (16.83 GiB) | `\Memory\Committed Bytes` at 10:04 |
| Commit limit | 23,147,573,248 bytes (21.57 GiB) | `\Memory\Commit Limit` at 10:04 |
| C: capacity | 208,660,328,448 bytes (194.33 GiB) | `Win32_LogicalDisk` |
| C: free | 53,332,013,056 bytes (49.67 GiB) | `Win32_LogicalDisk`; sampled about 10:02 |
| Windows logical processors | 8 | `Win32_ComputerSystem` |
| Process snapshot | 356 processes; aggregate working set 6,904,500,224 bytes; aggregate private bytes 15,405,330,432 bytes | Point-in-time `Get-Process` at about 10:02. Per-process sums are not equivalent to physical RAM consumption; private-byte sums can exceed RAM. |
| Docker context | `desktop-linux` | `docker context show` |
| Docker Engine | 29.8.1; Linux; x86_64/amd64 | `docker version` and `docker info` at about 10:02 |
| Docker-reported maximum resources | 8 CPUs; 3,868,856,320 bytes (3.603 GiB) | Docker `NCPU` and `MemTotal`; this is the engine/VM reported capacity, not extra Windows physical RAM or current free RAM. |
| Docker Desktop memory allocation | No separately verifiable setting obtained | `.wslconfig` was absent at the earlier read-only check. Docker `info` supplies the reported Linux VM capacity; do not infer a different configured limit. |
| WSL | `docker-desktop`, WSL 2; listed `Stopped` at 09:57 and `Running` at 10:02/10:05 | Read-only `wsl --list --all --verbose`. Docker later became reachable without any start/stop/restart command being issued by this session. |
| Docker accounting | 11 images, 8 containers (4 active), 26 local volumes, 140 build-cache entries | `docker system df` at about 10:02; detail and historical comparison in [storage comparison](storage-memory-comparison-sr005-r1-1.md). |
| Docker Desktop version | 4.93.0.240920 | Previously read from installed executable metadata in SR-005-R1; not freshly revalidated in this inspection. |

## Docker availability observations

At 09:57, Docker CLI 29.8.1 selected `desktop-linux`, but `docker info`, `docker system df`, and resource inventory failed with `open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified`; WSL listed `docker-desktop` stopped. At 10:01 the Docker version probe succeeded, and at 10:02 the engine and inventory responded. No process/service start, stop, restart, context switch, WSL change, or settings change was performed by this session. Cause of the transient availability change is unknown. The successful 10:02 inventory is the basis for the plan, with mandatory revalidation before any future action.

## Capacity gate

The prior conservative target was at least 2 GiB of Windows available physical memory. This plan additionally budgets up to 2.25 GiB of container memory limits (PostgreSQL 768 MiB + Keycloak 1,536 MiB) and an estimated 512 MiB for Docker/OS-side test overhead. Keeping the 2 GiB Windows reserve after that workload implies a planning precondition of **at least 4.75 GiB Windows available physical RAM before starting**. This is a conservative engineering threshold, not a vendor minimum.

At 10:04 only 0.801 GiB was available: approximately 3.949 GiB below that planning precondition and 1.199 GiB below the 2 GiB reserve alone. The Windows host is therefore **not ready**. The Linux VM's `MemAvailable` is not counted as independent Windows RAM. Disk capacity is ample for the estimated test footprint, but it does not mitigate the memory blocker.

| Test ID | Requirement | Environment / versions | Preconditions | Steps | Expected result | Actual result | Evidence | Status | Limitations |
|---|---|---|---|---|---|---|---|---|---|
| R1.1-HOST-01 | A host resources | Windows 11; Docker CLI/Engine 29.8.1; WSL 2 | Read-only permission | Query CIM OS/computer/disk, process totals, memory counters, Docker context/info/df, WSL status and VHDX lengths | Timestamped capacity and limits are measured without changing infrastructure | Measurements collected; 0.801 GiB Windows available at 10:04, engine reports 3.603 GiB maximum; C: has 49.67 GiB free | This report and [storage comparison](storage-memory-comparison-sr005-r1-1.md) | PASS (inspection) | Does not establish sustainable headroom or a vendor requirement. |
| R1.1-HOST-02 | E resource sufficiency | Same host | At least 4.75 GiB Windows available under this plan | Compare current Windows available memory with planned workload and 2 GiB reserve | Capacity gate is met before the test is proposed for execution | 0.801 GiB available; gate not met | This report | BLOCKED | Current memory fluctuates; remeasure immediately before any separately authorized experiment. |
| R1.1-HOST-03 | A3 Linux Engine readiness | Docker context `desktop-linux` | Engine accessible | Retry CLI/API and inventory read-only | Engine responds and Linux/container resources are inspectable | First check failed, subsequent checks succeeded; Linux amd64 Engine 29.8.1 | [Preservation inventory](docker-resource-preservation-sr005-r1-1.md) | PASS (latest snapshot) | Transient availability; preflight must recheck. |
