# SEC-003 SR-005-R1.1 experiment resource estimate

**Status:** Planning estimate only; no resources created.  
**Candidate versions:** Keycloak 26.8.2, PostgreSQL 16.16, bundled Java 21; candidate pins are not production approvals.

## Resource estimates and basis

| Resource | Proposed limit / reserve | Basis and classification |
|---|---:|---|
| PostgreSQL container | 1 CPU; 768 MiB memory | Engineering test limit, not a PostgreSQL vendor minimum. Fresh isolated database with synthetic test records only. |
| Keycloak container | 2 CPUs; 1,536 MiB memory | Engineering test limit, not a Keycloak vendor minimum. No throughput or production suitability claim. |
| Docker/Linux runtime overhead | 512 MiB estimated in addition to container limits | Engineering allowance for daemon, logging and runtime overhead; not separately measured for this workload. |
| Combined planned test footprint | 2.75 GiB | Sum of bounded container limits (2.25 GiB) plus the 512 MiB overhead allowance. Docker Engine currently reports 3.603 GiB total, leaving about 0.853 GiB inside that reported limit. The current running stack also consumes resources. |
| Windows host reserve | 2 GiB available physical RAM retained after the planned workload | Conservative project planning threshold, not a vendor requirement. Combined with the 2.75 GiB workload estimate, plan requires at least 4.75 GiB Windows available physical RAM immediately before starting. |
| Current Windows available physical RAM | 0.801 GiB at 10:04 | Observed; approximately 3.949 GiB below the planning precondition. This is the blocking resource constraint. |
| Candidate image storage if absent | Up to roughly 1.09 GiB local image-size accounting (750 MB Keycloak + 420 MB PostgreSQL) | Existing Docker image inventory shows both digests already present. Sizes are rounded Docker display values and not compressed-download sizes. Do not pull if missing without renewed authorization. |
| PostgreSQL data volume | 1 GiB estimated synthetic test data | Engineering estimate only; Compose local volumes do not enforce this cap by default. Abort if observed storage grows beyond the approved storage reserve. |
| Container writable layers | 512 MiB combined estimated allowance | Engineering estimate; not a hard storage limit unless separately enforced and verified. |
| Rotated container logs | 60 MiB planned maximum if configured at 10 MiB × 3 files per container | Configuration-dependent estimate; verify effective logging options. Logs must be sanitized before retention. |
| Credentials and evidence | 50 MiB estimated combined | Synthetic credentials kept in a restricted temporary folder and removed; sanitized evidence only retained in the review package. |
| Additional disk reserve | 3 GiB planned; require at least 5 GiB free on C: at preflight | Rounded-up estimate covers possible missing image data, volume, writable layers, logs and evidence. A 2 GiB extra margin is reserved. Not a vendor requirement. |
| Current C: free | 49.67 GiB | Observed; exceeds the 5 GiB planning gate. Docker VHDX file length is not physical allocated size; monitor C: free and `docker system df` if future action is approved. |

## Assessment

- **Memory:** Not safe to proceed. Current Windows available RAM is 0.801 GiB, below both the prior 2 GiB reserve and this plan's 4.75 GiB pre-test planning condition. Do not change resource caps or reduce the host reserve merely to pass the gate. Recommend waiting for substantially more free host memory or using a separate test machine.
- **Disk:** Current C: free space is sufficient for the proposed 3 GiB estimate and exceeds the 5 GiB preflight floor. The current Docker data VHDX file length is 17.77 GiB, but file length is not physical allocation and Docker accounting is separate. This does not resolve memory capacity.
- **Vendor requirements:** This report does not assert vendor minimum CPU, RAM, or disk. The limits and reserves above are engineering planning estimates for a short isolated test only.
- **Observed runtime:** Existing BuildKit and `pantryloop-n1` containers were present and some running. The test-specific memory usage has not been measured. Existing service resource use must not be subtracted from Windows physical RAM twice; the explicit Windows preflight gate handles actual host availability.
