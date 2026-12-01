# SR-005-R1 recovery and inventory evidence

Observed 2026-11-26 after the user confirmed Docker Desktop was ready. Sanitized command output; container environment variables, command lines, logs, mounted host paths and credentials were not collected.

```text
docker context show: desktop-linux
docker version: client 29.8.1; server 29.8.1; OS linux; architecture amd64
docker info: OSType=linux; OperatingSystem=Docker Desktop; Architecture=x86_64
             NCPU=8; MemTotal=3868856320 bytes
docker compose version: v5.5.1
Docker Desktop product version: 4.93.0.240920
```

Engine information and resource lists succeeded. One first `docker ps` formatting attempt failed due to a template quoting error; a subsequent command succeeded:

| Container ID | Name | Image | Ports | Status |
|---|---|---|---|---|
| bc58326c3152 | pl-ci-rmq | rabbitmq:4-management | 127.0.0.1:5673 to 5672/tcp; other ports not published | Exited (255) |
| d99c3c318397 | aios-sec003-sr005-r1-20261126-keycloak-1 | quay.io/keycloak/keycloak:26.8.2 | 127.0.0.1:32774 to 8080/tcp; other ports not published | Exited (255) |
| f99b9fc5f0ca | aios-sec003-sr005-r1-20261126-postgres-1 | postgres:16.16-alpine | 5432/tcp not published | Exited (255) |
| 0cdad430bb39 | buildx_buildkit_default | moby/buildkit:buildx-stable-1 | none | Up |
| 351f1cdc2693 | redis | redis | none | Exited (0) |

`docker network ls` showed `aios-sec003-sr005-r1-20261126-net`, `bridge`, `host` and `none`. Network inspection showed the first is a bridge labeled Compose project `aios-sec003-sr005-r1-20261126`, Compose network `testnet`, and `aios.sr005r1.disposable=true`. Its displayed active attachments were empty.

`docker volume ls` showed 23 volumes, including `aios-sec003-sr005-r1-20261126-pgdata`, `buildx_buildkit_default_state`, `pantryloop_postgres-data`, `pantryloop_rabbitmq-data`, `pantryloop_redis-data`, `restaurant_051r_acceptance_pgdata_20261004`, `restaurant_prompt050_postgres_data`, and 16 hash-named volumes. Inspection showed the SR-005-R1-like volume labeled with the same Compose project, Compose volume `pgdata`, and `aios.sr005r1.disposable=true`.

Read-only inspection of the two similarly named containers showed the same Compose project and `keycloak`/`postgres` service labels; their configured networks include the similarly named network and the PostgreSQL container has the similarly named volume. Image references are respectively:

- `quay.io/keycloak/keycloak:26.8.2@sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7f682cfc725b9f7ea2b336eaba38b3`
- `postgres:16.16-alpine@sha256:9d9e487c1bd6413c52ccb3c02f46c8e37fa1e1d1a32a84519eb4e68d0ad1da30`

The images were already present in the local image inventory, with these digests; their presence does not establish provenance or the outcome of any prior test. Other local images included RabbitMQ, Redis, PostgreSQL 18, PostGIS, BuildKit and a browser test image. No image was pulled by this session.

`docker system df`: 9 images (5 active, 7.282 GB), 5 containers (1 active, 176.6 MB), 23 volumes (3 active, 1.248 GB), 109 build-cache entries (9.367 GB). One running BuildKit container used 28.44 MiB according to `docker stats --no-stream`. Host available memory readings were 890784 KiB and then 727312 KiB; Docker reports 3868856320 bytes total capacity, not current available daemon memory. C: free 51223683072 bytes; D: free 258602229760 bytes. These are point-in-time figures and do not establish sufficient headroom for Keycloak.

The preexisting SR-005-R1-like resources belong to an unknown prior or concurrent activity, not this session. Labels and names do not establish permission to reuse, restart, inspect contents of, or remove them.

## Follow-up after user clarification

The user stated that the existing project is recognized and inactive and asked that it be left untouched. This is a user assertion; its prior purpose and any prior experiment results were not verified.

On recheck, Windows `FreePhysicalMemory` was 532812 KiB and then 811892 KiB. The already-running `docker-desktop` WSL environment reported `MemTotal: 3778180 kB`, `MemFree: 1686412 kB`, `MemAvailable: 3084208 kB`, and `SwapFree: 1048576 kB`. Linux available memory is not equivalent to independent additional host memory; the low Windows free memory leaves host pressure uncertain. Existing BuildKit usage was 28.69 MiB. Host TCP inspection also showed wildcard port 5432 listening; no process was altered. These are point-in-time observations.

After another user-requested recheck, Windows `FreePhysicalMemory` was 605348 KiB; the running Linux VM reported `MemFree: 2845512 kB`, `MemAvailable: 3129604 kB`, and `SwapFree: 1048576 kB`. The active BuildKit container reported 12.66 MiB. The conservative 2 GiB Windows-available-memory planning target communicated to the user was not met. This is a risk threshold for this shared host, not a vendor minimum or a proof that the test would fail.
