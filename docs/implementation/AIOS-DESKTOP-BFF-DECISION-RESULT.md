# AIOS Desktop BFF Decision Update — Result

**Decision ID:** DEC-SEC002-16  
**Decision date:** 2026-11-24  
**Status:** Product Owner architecture decision recorded; Security and Engineering validation pending; documentation only

## Accepted decision

Desktop AIOS clients authenticate through their associated local Node.js Backend-for-Frontend. The local BFF is the desktop authentication and application-session boundary. Keycloak access and refresh tokens remain server-side and are never exposed to desktop application code. Desktop clients must not authenticate directly to cloud Keycloak or reuse another local installation's session. Independent local and cloud Keycloak instances and the prohibition on automatic identity synchronization remain in force.

This decision does not select a desktop shell, IPC/transport, sign-in/callback mechanism, local endpoint/port, per-install client-proof mechanism or OS-protected session-resume technology. It does not imply that browser cookie properties provide equivalent desktop-client security.

DEC-SEC002-15 remains in the register as historical and is marked superseded by DEC-SEC002-16; no decision ID was removed or reused.

## Changed files

- Updated [decisions.md](../sdd/features/production-identity-authorization/decisions.md), [spec.md](../sdd/features/production-identity-authorization/spec.md), [plan.md](../sdd/features/production-identity-authorization/plan.md), [tasks.md](../sdd/features/production-identity-authorization/tasks.md), [acceptance-tests.md](../sdd/features/production-identity-authorization/acceptance-tests.md), [threat-model.md](../sdd/features/production-identity-authorization/threat-model.md), and [approval-register.md](../sdd/features/production-identity-authorization/approval-register.md).
- Updated the [master roadmap](../sdd/08-roadmap/MASTER-ROADMAP.md), [dependency matrix](../sdd/08-roadmap/DEPENDENCY-MATRIX.md), [requirement traceability](../sdd/09-traceability/REQUIREMENT-TRACEABILITY.md), [security and privacy specification](../sdd/06-security/SECURITY-AND-PRIVACY.md), and [SDD index](../sdd/README.md).
- Added a dated historical clarification to [AIOS-IDENTITY-DECISION-UPDATE-RESULT.md](AIOS-IDENTITY-DECISION-UPDATE-RESULT.md), preserving its earlier status while pointing to this decision.
- Created this result report.

## Desktop requirements and verification added

Added FR-034 through FR-040 for the local BFF boundary, server-side provider-token handling, authenticated per-install communication, loopback and Host/Origin validation, browser-versus-native CSRF/request authentication, session establishment/restart/recovery, logout/expiry/revocation, and multi-install/local-cloud isolation.

Added AT-030 through AT-038 and TH-019 through TH-025 to cover:

- Unauthorized local process access and cross-install proof reuse.
- Malicious websites, Host/Origin/CORS validation and CSRF.
- Loopback-only endpoint exposure and DNS rebinding.
- Desktop session theft and provider-token exposure.
- Restart/resume, logout, expiry, provider/account revocation and recovery.
- Multiple local installations and local/cloud identity separation.

## Outstanding approvals and technology decisions

- **Security — PENDING:** Review the desktop threat model, local endpoint exposure, request authentication and anti-replay, browser origin/CSRF controls, session/token theft, restart/resume, logout/revocation and installation isolation.
- **Engineering — PENDING:** Validate the selected desktop shell's authenticated local IPC/transport, endpoint binding, callback/sign-in flow, session establishment/resume, secure storage and logout behavior.
- **Desktop technology choices remain open:** shell/platform; local IPC versus loopback transport; per-install pairing/proof mechanism; endpoint/port allocation; allowed browser origins; sign-in/callback mechanism; OS-protected session-resume mechanism; and supported OS combinations. No shell technology was selected.
- **Other existing approvals remain pending:** Keycloak security/operations, browser BFF controls, DBA role separation and Operations deployment/backup gates remain as recorded in the approval register.

The desktop authentication architecture is no longer an undecided Product Owner choice. The remaining technology decisions and specialist reviews still block desktop implementation and production access.

## Validation

- Decision IDs: **16 unique**, including DEC-SEC002-15 retained as superseded and DEC-SEC002-16 recorded as accepted.
- Requirements/tests/threats: **40 unique requirements, 38 unique acceptance tests, 25 unique threats**; all 40 requirements map to at least one test.
- Task IDs/dependencies: **21 unique tasks**; no unresolved task-ID references.
- Markdown: all relative links and fenced blocks validated across 14 changed or deliverable Markdown files.
- Mermaid: 10 diagrams passed static declaration/fence checks and were manually reviewed. No renderer was available, so rendering was not performed.
- Application builds, tests and desktop runtime checks: **not run**; no application source, runtime configuration, credentials or database schema was changed.

## Implementation readiness and stop gate

**Not ready for implementation.** Security and Engineering validation, desktop technology decisions, Product Owner review of this documentation, and the other applicable feature approvals remain outstanding. Stop after these documentation updates and wait for Product Owner review. Do not install Keycloak, implement authentication or start application feature development.
