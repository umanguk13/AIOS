# SEC-003 SR-005-R1.1 Docker resource preservation inventory

**Inventory snapshot:** 2026-11-27 about 10:02 UTC+05:30.  
**Mode:** Read-only. Existing resources were not started, stopped, renamed, attached, detached, or removed.

## Containers

| Container ID | Name | State at snapshot | Image reference | Published host ports | Compose project/service |
|---|---|---|---|---|---|
| `b8e13fac7eb64b2a87d19492097d84afdbde5804e4c7a2eeafd7c5285c232485` | `pantryloop-n1-redis-1` | Running, healthy | `redis:7-alpine` | `127.0.0.1:6379 -> 6379/tcp` | `pantryloop-n1` / `redis` |
| `65504a390cac0dd5e05aa8f4c021837aaf10af2bbf1a38bd608ac6d61939ebc6` | `pantryloop-n1-rabbitmq-1` | Running, healthy | `rabbitmq:4-management` | `127.0.0.1:5672 -> 5672/tcp`; `127.0.0.1:15672 -> 15672/tcp` | `pantryloop-n1` / `rabbitmq` |
| `bfebec72f167bd7a219b62a0d9c3ba829c60f0ec85e7611399b2a3327a604a3f` | `pantryloop-n1-postgres-1` | Running, healthy | `postgis/postgis:17-3.5` | `127.0.0.1:5433 -> 5432/tcp` | `pantryloop-n1` / `postgres` |
| `bc58326c315273a6e01c2c2341c1b34c4947e84c3f13d0541622f3926d514709` | `pl-ci-rmq` | Exited (255) | `rabbitmq:4-management` | `127.0.0.1:5673 -> 5672/tcp` | No Compose labels |
| `d99c3c318397b18ca39d4dd4c30c4799a18bfb3706698ba11a56956551342c44` | `aios-sec003-sr005-r1-20261126-keycloak-1` | Exited (255) | `quay.io/keycloak/keycloak:26.8.2@sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3` | `127.0.0.1:32774 -> 8080/tcp`; 8443/9000 not published | `aios-sec003-sr005-r1-20261126` / `keycloak` |
| `f99b9fc5f0cacdf6b73f8676e9d8e8c0aa4c1c0bd02a8b6c9c00b5ac17468fde` | `aios-sec003-sr005-r1-20261126-postgres-1` | Exited (255) | `postgres:16.16-alpine@sha256:9d9e487c1bd6413c52ccb3c02f46c8e37fa1e1d1a32a84519eb4e68d0ad1da30` | PostgreSQL 5432 not published | `aios-sec003-sr005-r1-20261126` / `postgres` |
| `0cdad430bb39a390fc86017cffe18573437070a3e39d39be3aa6f7d81bfde466` | `buildx_buildkit_default` | Running | `moby/buildkit:buildx-stable-1` | None | No Compose labels |
| `351f1cdc2693b24962897c7120657868d2988bfc95ad61b286f8d6462d391266` | `redis` | Exited (0) | `redis` | None | No Compose labels |

The user recognized the `aios-sec003-sr005-r1-20261126` project in SR-005-R1 and specifically directed that its containers, network and volume remain untouched. That instruction remains in force. The three running `pantryloop-n1` containers and their resources are also explicitly excluded. Names or labels are ownership clues, not authorization to modify anything.

## Networks

| Network ID | Name | Driver | Relevant labels / attachments |
|---|---|---|---|
| `dba52936f5c79efb222db32cd3aef6dfd49978cc90c9e7e2d586be50675199c2` | `aios-sec003-sr005-r1-20261126-net` | bridge | Compose project `aios-sec003-sr005-r1-20261126`, network `testnet`, `aios.sr005r1.disposable=true`; no active attachments shown |
| `41822ddfd8e472dad9600d18ce9cd0e99da2505bf5a0756e825c3f5b602dd10f` | `bridge` | bridge | Built-in |
| `ab7a620d6f1c2bea44bfe36ef1ff641cd84f6652ab4f8e7cf920724a9eca199a` | `host` | host | Built-in |
| `e8e2fe17a784f5d1b1b3ad42d852395e71fa94794286bdeee08dce2b25267b72` | `none` | null | Built-in |
| `4384dbc10f2d22d05cac1b9ad23cf81721ab783107889d4d481d6160a6f03ed9` | `pantryloop-n1_default` | bridge | Used by the three running `pantryloop-n1` services |

## Volumes

Docker volumes do not have a separate volume ID in `docker volume ls`; names are listed exactly.

```text
5e798eab60c3d1343f750116b92299dc358285f22aa8caeaab8fadf505402e9f
9a35013ed80b9518afa4b40d56f06ffb032cdc06940671bf9bf2daa70a32d0b1
16bc4afb1639ca4b4c4ac49879647d69ef3165ab59591aa33eb71290181b59dc
62f6b3193d9fca82a08af3507e07272222d27c5e151e65f62f3ab4046b60ea66
40438b698cab37fc1f13eb77e5168b49abb20e88d64e7d5204e2161061aee62c
7355467e441c05bad36c1b4d84dcc81a870e53b4c7e4a7c50e5ff0cee3dc314b
82352501687c11b8aa946a7b6ca70ba3be76d2431e36f54dc65c69a5b89e787e
aios-sec003-sr005-r1-20261126-pgdata
b2512392ecf4e90fc6d10f5ac9721ad1d88b7b69bc9924c1f29d7c7a1decfb55
b3158568dd18ed6bebaa1168fc326d1897bf8454e43ee0d794cf7bfe4b7a2024
be26adef61d6eaa46f61868e01f438d5cf8eefe84f57a378623f3d7f6b867778
buildx_buildkit_default_state
c9c814df82b09e551e4f3bb24810d3d1ed4c328a2d74c6001c33e82f90584d2b
c39abc3ba63edbd88ee5d660e5a179d8deff61ca185303fbf66b7f17ff8922e6
e6e29db26247528a43fbcd624fa1e93ff642021592999f098a9b53f44b1e2e02
e08ef1ae97e2f7df135a8af2a6606d216f0d6bf90fc418ccfee397451f0d0598
e966278f27c698a9f2360a493714363e54314aba1693b108f9b336d1a66aa56e
ff205a8061de2b12914135f8e54914fdd191018942201866f0d4c1deb9a3c69d
pantryloop-n1_postgres-data
pantryloop-n1_rabbitmq-data
pantryloop-n1_redis-data
pantryloop_postgres-data
pantryloop_rabbitmq-data
pantryloop_redis-data
restaurant_051r_acceptance_pgdata_20261004
restaurant_prompt050_postgres_data
```

The hexadecimal volume names above are copied from the read-only CLI inventory; all 26 names are preserved exactly as observed. The specifically recognized test volume `aios-sec003-sr005-r1-20261126-pgdata` had labels identifying Compose project `aios-sec003-sr005-r1-20261126`, volume `pgdata`, and `aios.sr005r1.disposable=true`. The `pantryloop-n1` service volumes are separate named volumes under that active project.

## Images and relevant digests

At the snapshot, 11 image references were listed. The relevant candidates were already present:

| Candidate | Local image size (rounded CLI display) | Digest observed |
|---|---:|---|
| `quay.io/keycloak/keycloak` (untagged locally; container used `26.8.2`) | 750 MB | `sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3` |
| `postgres` (untagged locally; container used `16.16-alpine`) | 420 MB | `sha256:9d9e487c1bd6413c52ccb3c02f46c8e37fa1e1d1a32a84519eb4e68d0ad1da30` |

Other local repositories included `pantryloop/ai-intelligence-service:dev`, `pantryloop/api-gateway:dev`, RabbitMQ, Redis, PostgreSQL 18, PostGIS, BuildKit and a browser test image. Current image-list digest evidence is summarized here; image presence is not provenance verification or approval.

## Proposed-name and port conflict check

At the snapshot, none of these proposed names appeared in container, network or volume inventory:

- Project: `aios-sec003-kc-validation-r1-202611`
- Containers: `aios-sec003-kc-validation-r1-202611-postgres`, `aios-sec003-kc-validation-r1-202611-keycloak`
- Network: `aios-sec003-kc-validation-r1-202611-net`
- Volume: `aios-sec003-kc-validation-r1-202611-pgdata`

Host port 18080 had no listening socket and no Docker published-port mapping at the snapshot; a prior temporary loopback bind probe also succeeded. The probe briefly opened and closed a local listener and left no persistent socket. This is not a reservation. Recheck all names, the port and memory immediately before any future resource creation. PostgreSQL will have no host port. No existing network or volume will be attached.

## Preservation statement

No inventory command altered Docker resources. No AIOS Compose file, existing service, image, volume, network, credential, or database was changed. Do not use any of the listed preexisting names as experimental resources.
