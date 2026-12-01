# SEC-003 SR-005 — Keycloak/PostgreSQL Compatibility Evidence

**Evidence ID:** AIOS-SEC-003-SR-005-COMPAT  
**Source check date:** 2026-11-26  
**Status:** Candidate compatibility evidence only; no production baseline selected or approved.

## Candidate versions and evidence

| Component | Candidate | Evidence and support | Image / digest evidence | Decision |
|---|---|---|---|---|
| Keycloak | `26.8.2`, current upstream release observed on 2026-11-26. The official download page identifies `26.8.2`; GitHub's official Keycloak release API reports tag `26.8.2`, published 2026-11-05. | Current official [database matrix](https://www.keycloak.org/server/db) lists PostgreSQL 18 as tested and supports 18.x, 17.x, 16.x, 15.x, and 14.x. The official [supported configurations](https://www.keycloak.org/server/supported-configurations) says the official container image uses OpenJDK 21; supported JDKs are 17, 21, and 25. The image contains its JVM; the host need not supply Java. | Official Quay tag endpoint listed `quay.io/keycloak/keycloak:26.8.2` with multi-platform manifest-list digest `sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3` on 2026-11-26. Six child manifests were present; platform-specific digest/provenance/SBOM/signature were not independently inspected. | Candidate only. Exact platform digest, provenance, image scan, extensions, release notes, and support-owner review remain necessary. |
| PostgreSQL | `16.16` as a candidate matching the existing Compose major line. PostgreSQL's official versioning page lists 16.16 as current and supported through 2028-11-09. | Keycloak 26.8.2's current matrix supports PostgreSQL 16.x. PostgreSQL's official [versioning policy](https://www.postgresql.org/support/versioning/) recommends current minor releases. | Docker Hub's official `library/postgres` tag API identified Linux/amd64 image digest `sha256:9d9e487c1bd6413c52ccb3c02f46c8e37fa1e1d1a32a84519eb4e68d0ad1da30` for both `16.16-alpine` and the existing floating `16-alpine` tag when queried on 2026-11-26. This is a platform digest, not evidence that the local machine pulled or runs it. | Candidate only. Verify target OS/architecture and image provenance and approve a digest before deployment. Do not use floating `postgres:16-alpine` as a production baseline. |

The candidate pair `Keycloak 26.8.2 + PostgreSQL 16.16` lies within the currently published Keycloak database support range. PostgreSQL 18.x is also within that matrix, while PostgreSQL 19.0 (released 2026-11-19 per PostgreSQL versioning) is **not** in the Keycloak 26.8.2 support list and is not recommended as a pairing from this evidence. A future Keycloak matrix may change; re-check before any deployment.

## Runtime and connection notes

- The Keycloak image bundles OpenJDK 21. Java support is therefore an image/runtime compatibility matter; do not infer a requirement to install host Java from the docs.
- Keycloak uses JDBC for PostgreSQL and includes its PostgreSQL driver. The official [database guide](https://www.keycloak.org/server/db) documents DB host/name/username/password and an optional schema configuration; its examples warn against exposing passwords on a command line.
- Use a private Keycloak-to-PostgreSQL path, dedicated database and service role, verified TLS across trust boundaries, and a tested connection-pool/timeout profile. No actual TLS, pool, or network values have been validated here.
- Startup/schema-upgrade behavior is version-sensitive. Keycloak performs its own schema lifecycle, and the documentation does not establish a generic DML-only account or a separately supported migrator for this project. The exact startup and upgrade privileges must be observed against the selected image on a disposable DB.
- Keycloak's [upgrade guide](https://www.keycloak.org/docs/latest/upgrading/index.html) requires reviewing migration changes and the supported upgrade path before upgrading. An image-only downgrade is not a recovery procedure; preserve a compatible database backup and rehearse restore.
- PostgreSQL 16 major upgrades require `pg_upgrade` or dump/reload, per the PostgreSQL vendor versioning guidance. Minor updates do not require dump/restore, but review release notes and backup first.

## Digest and production selection boundary

Registry metadata confirms that immutable manifest digests are available for the candidate tags. A tag's presence or digest is not a provenance review, vulnerability assessment, approval, or proof that the image is present locally. The repository currently uses `postgres:16-alpine` without a digest and has no Keycloak image reference. No file or image was changed or pulled.

## Sources

- [Keycloak downloads](https://www.keycloak.org/downloads)
- [Keycloak database configuration/support matrix](https://www.keycloak.org/server/db)
- [Keycloak supported configurations](https://www.keycloak.org/server/supported-configurations)
- [Keycloak containers](https://www.keycloak.org/server/containers)
- [Keycloak upgrading](https://www.keycloak.org/docs/latest/upgrading/index.html)
- [PostgreSQL versioning](https://www.postgresql.org/support/versioning/)
- [Official Keycloak Quay tag metadata](https://quay.io/api/v1/repository/keycloak/keycloak/tag/?specificTag=26.8.2)
- [Official PostgreSQL Docker Hub tag metadata](https://hub.docker.com/v2/repositories/library/postgres/tags/16.16-alpine/)

All source pages and registry metadata are live/current and may change. Record retrieval date; revalidate exact versions, support, digest, and platform when a release proposal is prepared.
