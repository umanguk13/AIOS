# SEC-003 SR-005-R1 database and infrastructure isolation

| Test ID | Requirement | Environment | Versions | Preconditions | Steps | Expected result | Actual result | Evidence | Status | Limitations |
|---|---|---|---|---|---|---|---|---|---|---|
| R1-ISO-01 | G database and credentials | Disposable environment, not created | KC 26.8.2 / PG 16.16 candidates | Authorized experiment and initialized database | Inspect actual target DB and role, use synthetic credentials, test denial of a separate DB | Dedicated test DB/login only; no AIOS DB or credential reuse | No steps executed | [DB tests](database-privilege-test-results-sr005-r1.md) | NOT_RUN | Names alone do not prove isolation; do not access the AIOS DB. |
| R1-ISO-02 | G network, volumes and port boundaries | Same | Same candidates | Authorized experiment; baseline inventory | Inspect actual container network attachments, mounts and published ports against baseline | Dedicated network and volumes; only intended loopback ports; no public management endpoint | No steps executed | [Inventory](docker-resource-inventory-sr005-r1.md) | NOT_RUN | Baseline is currently unavailable; no isolation claim is made. |
