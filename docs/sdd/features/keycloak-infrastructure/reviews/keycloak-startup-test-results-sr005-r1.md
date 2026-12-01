# SEC-003 SR-005-R1 Keycloak test results

No Keycloak container, realm, user or administrator exists as a result of this review. All scenarios below are not run. Admin credentials and tokens must not be captured in evidence.

| Test ID | Requirement | Environment | Versions | Preconditions | Steps | Expected result | Actual result | Evidence | Status | Limitations |
|---|---|---|---|---|---|---|---|---|---|---|
| R1-KC-01 | F1 startup/readiness | Authorized isolated containers, not created | KC 26.8.2, PG 16.16, Java 21 candidates | Ready Docker, safe inventory, authorization and dedicated DB | Start Keycloak, observe DB initialization, readiness and sanitized logs | PostgreSQL connectivity and readiness succeed without fatal startup errors | No steps executed | [Design](isolated-environment-design-sr005-r1.md) | NOT_RUN | Startup would not establish production readiness. |
| R1-KC-02 | F2 administrative access | Same | Same candidates | R1-KC-01 | Authenticate synthetic administrator via loopback; check host exposure | Admin works on intended loopback only; management not publicly exposed | No steps executed | [Design](isolated-environment-design-sr005-r1.md) | NOT_RUN | No production TLS or security claim. |
| R1-KC-03 | F3 realm isolation | Same | Same candidates | R1-KC-02 | Create synthetic realm and account; verify realm state and separation from master | Realm and account exist separately from master | No steps executed | [Design](isolated-environment-design-sr005-r1.md) | NOT_RUN | No real users or AIOS integration. |
| R1-KC-04 | F4 restart/persistence | Same | Same candidates | R1-KC-03 | Restart only test Keycloak; recheck readiness, realm and account | Realm and account persist in dedicated PostgreSQL | No steps executed | [Design](isolated-environment-design-sr005-r1.md) | NOT_RUN | Restart is not backup/restore or upgrade verification. |
| R1-KC-05 | F5 shutdown | Same | Same candidates | Authorized experiment | Stop only disposable project | Existing infrastructure untouched | No steps executed | [Cleanup](cleanup-verification-sr005-r1.md) | NOT_RUN | No container has been started. |
