# SEC-003 SR-005-R1.1 storage and memory comparison

**Current snapshot:** 2026-11-27, approximately 10:02–10:05 UTC+05:30.  
**Historical sources:** SR-005 result; SR-005-R1 evidence; and `C:\Users\umang\.copilot\session-state\97d3b84d-ac6d-45cb-bd50-4b9504ee99c2\files\SR005-R1-STORAGE-INVESTIGATION.md` (read-only, observed 2026-11-26 14:24:40 UTC+05:30).

Differences are relative to the closest comparable prior observation stated in the “Earlier observation” column. “GB” in Docker `system df` is the CLI's rounded display; those figures are not exact bytes. GiB below uses binary units. No missing value is imputed.

| Measurement | Earlier observation | Current observation | Difference | Confidence |
|---|---|---|---|---|
| C: total capacity | Storage investigation: 208,660,328,448 bytes | 208,660,328,448 bytes | 0 bytes | High; exact filesystem capacity. |
| C: free space | Storage investigation: 50,131,083,264 bytes; SR-005-R1 later inventory: 51,223,683,072 bytes. SR-005 report also mentions an approximately 46.71 GiB preflight, without retained exact bytes. | 53,332,013,056 bytes (49.67 GiB) | +3,200,929,792 bytes (+2.981 GiB) vs storage investigation; +2,108,329,984 bytes (+1.964 GiB) vs SR-005-R1 inventory | High for exact paired readings; measurements are time-separated. Historical 46.71 GiB value is rounded and not used for exact subtraction. |
| Docker image accounting | Storage investigation: 6.113 GB; SR-005-R1 `system df`: 7.282 GB | 8.221 GB | Approximately +2.108 GB vs storage investigation; +0.939 GB vs SR-005-R1 | Medium; CLI rounded accounting, not NTFS allocated bytes. |
| Docker volume accounting | Storage investigation: 1.168 GB; SR-005-R1: 1.248 GB | 1.364 GB | Approximately +0.196 GB vs storage investigation; +0.116 GB vs SR-005-R1 | Medium; CLI rounded accounting. |
| Docker build-cache accounting | Storage investigation: 9.367 GB; SR-005-R1: 9.367 GB | 10.36 GB | Approximately +0.993 GB | Medium; CLI rounded accounting. |
| Docker container accounting | Storage investigation: 69.63 kB; SR-005-R1: 176.6 MB | 176.7 MB | Approximately +176.63 MB vs storage investigation; +0.1 MB vs SR-005-R1 | Medium/low; rounded display and different snapshots. |
| Docker counts | SR-005-R1: 9 images, 5 containers (1 active), 23 volumes, 109 build-cache entries | 11 images, 8 containers (4 active), 26 volumes, 140 build-cache entries | +2 images, +3 containers, +3 volumes, +31 cache entries | High for the displayed counts at each snapshot; no causation inferred. |
| Docker data VHDX file length | Storage investigation: 16,436,428,800 bytes (15.31 GiB); no intervening SR-005-R1 size retained | 19,079,888,896 bytes (17.77 GiB), read 2026-11-27 09:59 | +2,643,460,096 bytes (+2.461 GiB) vs storage investigation | High for file length at the two observations. File length is not physical allocation; intervening growth attribution is unknown. |
| Docker main VHDX file length | Storage investigation: 100,663,296 bytes (0.094 GiB) | 100,663,296 bytes (0.094 GiB) | 0 bytes | High for file length; physical allocation unknown. |
| Windows available physical memory | SR-005 did not record it. SR-005-R1 last reported 605,348 KiB; earlier SR-005-R1 samples varied from 532,812 to 890,784 KiB. | 859,586,560 bytes = 839,440 KiB (0.801 GiB), at 10:04 | +234,092 KiB vs the last SR-005-R1 value | Medium; exact point-in-time counters, but different sampling times. Current remains below 2 GiB and the 4.75 GiB plan precondition. |
| Docker-reported memory | SR-005: unavailable because Engine was unreachable. SR-005-R1: 3,868,856,320 bytes | 3,868,856,320 bytes (3.603 GiB) | 0 bytes | High for the two Docker `info` readings. This is Docker VM/engine capacity, not Windows available RAM. |
| Docker CPU allocation | SR-005: unavailable. SR-005-R1: 8 CPUs | 8 CPUs | 0 | High for Docker-reported limit. |

## Interpretation

- C: free space increased between the listed observations; the numbers do not identify which applications caused the changes.
- Docker CLI accounting and VHDX file length measure different things. Docker usage is not exact NTFS physical allocation; VHDX length is not allocated size.
- The data VHDX file length is larger by 2,643,460,096 bytes than in the storage investigation; the main VHDX length is unchanged. No historical physical-allocation figure exists.
- Host RAM and Docker VM memory are separate measurements. Do not add Docker `MemTotal` or Linux `MemAvailable` to Windows physical RAM.
- Docker images for the candidate PostgreSQL and Keycloak digests were present in the 10:02 image inventory. No pull was performed during this stage.
- The preexisting Docker data is not a cleanup target. No cache/image/volume cleanup is recommended by this comparison.
