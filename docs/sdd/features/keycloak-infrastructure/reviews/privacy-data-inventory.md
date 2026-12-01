# SEC-003 SR-004 — Privacy Data Inventory

**Inventory ID:** AIOS-SEC-003-SR-004-DATA  
**Status:** Product Owner directions recorded for proposed identity fields; independent review and implementation evidence pending  
**Boundary:** Keycloak is not deployed in the repository. Proposed identity-provider processing below is not current AIOS collection.

## Current AIOS processing evidenced in the repository

This summary is based on the [SR-003 repository-verified inventory](privacy-review.md) and its cited models/services. It describes source capabilities, not proof that every field is populated or every feature is production-enabled.

| Data area | Current data/behavior | Evidence and privacy note |
|---|---|---|
| Application account | Internal UUID, email, display name, account status, creation/update timestamps. | [`user.model.ts`](../../../../../services/api/src/database/models/user.model.ts); mutable email/display name are not suitable identity keys. |
| Authentication | Configured production authentication rejects requests; an explicitly enabled non-production adapter accepts a development UUID header. | [`authentication.service.ts`](../../../../../services/api/src/services/authentication/authentication.service.ts), [`authentication.middleware.ts`](../../../../../services/api/src/middleware/authentication.middleware.ts); no current OIDC/JWT callback integration. |
| In-memory identity context | Opaque server reference with user ID, provider label, and subject; short-lived process memory. | [`authentication-context.registry.ts`](../../../../../services/api/src/services/authorization/authentication-context.registry.ts); not a persistent session store. |
| Conversations and messages | Conversation metadata and user/assistant message text, roles, owner/project references, request IDs, timestamps. | [`conversation.model.ts`](../../../../../services/api/src/database/models/conversation.model.ts), [`message.model.ts`](../../../../../services/api/src/database/models/message.model.ts); content may contain personal or sensitive material. |
| User-controlled memory | User/project/conversation scope, key/value, description, source, confidence/importance, metadata, status, optional expiry. | [`memory.model.ts`](../../../../../services/api/src/database/models/memory.model.ts); optional expiry does not establish scheduled deletion. |
| Knowledge uploads | Source/title/type/hash/size/storage reference/metadata, uploaded bytes and extracted chunks. | [`knowledge-document.service.ts`](../../../../../services/api/src/services/knowledge/knowledge-document.service.ts), [`knowledge-document.model.ts`](../../../../../services/api/src/database/models/knowledge-document.model.ts), [`knowledge-document-chunk.model.ts`](../../../../../services/api/src/database/models/knowledge-document-chunk.model.ts); documents/chunks may contain sensitive content. |
| Tasks and execution records | Owner/project/conversation references, title/description, JSON input/output, error/status/timestamps. | [`task.model.ts`](../../../../../services/api/src/database/models/task.model.ts); values may contain user material. |
| Authorization audit | Opaque principal/resource references, action/outcome/reason, policies, timestamps and correlation references. | [`authorization-audit.model.ts`](../../../../../services/api/src/database/models/authorization-audit.model.ts); SEC-002's 365-day configuration default is not an approved retention policy. |
| Operational logs | Request method/URL/status/duration and selected lifecycle/ingestion metadata; `originalUrl` may contain query values. | [`logging.middleware.ts`](../../../../../services/api/src/middleware/logging.middleware.ts); sink, retention, access and sensitive-query exposure require verification. |

## Proposed Keycloak and BFF data (SR-004 Product Owner direction)

| Data category | Product Owner direction | Collection/flow status and validation needed |
|---|---|---|
| Identity key | Use the issuer-qualified Keycloak subject and map it to the AIOS internal user ID; do not duplicate the AIOS ID in Keycloak. | Not implemented. Validate subject stability, issuer/audience allowlists, and mapping behavior in the BFF contract. |
| Login identifier | Email is the selected login identifier. | Email is included only because it is required by this selected login flow. Validate the selected release and exact login flow. This does not approve email recovery or email delivery. |
| Email verification | Include verification state only when email is included. | Exact proofing, state transitions, and BFF claims remain unselected; independent review required. |
| Display name and business profile | Keep display name and AIOS business-profile data in AIOS; do not duplicate in Keycloak. | Product direction recorded; verify realm attributes, protocol mappers, and BFF claims exclude them unless separately approved. |
| Account state | Minimum enabled/disabled authentication state only. | Do not map richer AIOS business status without a separate decision and review. |
| Credentials/factors and authentication metadata | Store only what is necessary for authentication and minimum security metadata. | Exact factor configuration, event fields, claims, and access/retention are release-specific and require Security/Privacy review. No raw password, token, private key, or recovery code may enter the BFF/frontend/logs. |
| BFF session/token processing | Preserve the existing architecture: browser and desktop use the associated Node.js BFF; provider tokens remain server-side as required by the established design. | No OIDC implementation exists. Claim allowlist, token/session lifecycle, issuer/audience validation, and logout/revocation evidence are missing. |
| Telemetry and diagnostics | Local telemetry disabled by default with owner opt-in; minimized cloud operational telemetry; strict content/secret/query exclusions; local export owner-initiated with preview/redaction. | No telemetry or export implementation is authorized. Exact fields, sinks, access, retention, and log-output tests are missing. |
| Local/cloud separation | Independent local instances, separate cloud instance, no local/cloud linking, synchronization, or fallback. Local identity is not moved to cloud for recovery. | Binding architecture plus SR-004 product direction; no deployment or isolation test exists. |
| Backup and location | Local owner-controlled encrypted backup; cloud backup within a future approved region; no cross-region copy/access without separate direction/review. | No provider, region, destination, encryption/key custody, retention, or restore evidence is available. |

## Data minimization and lifecycle limits

- The selected email login flow entails storing an email address in Keycloak; this is limited to that purpose unless another decision is made. It does not imply email-based recovery, marketing, or disclosure to other recipients.
- AIOS business profile/content remains distinct from identity-provider account data. Closing a Keycloak account does not automatically delete conversations, memory, knowledge, tasks, audit records, or backups.
- Product Owner directions require immediate sign-in disablement/session revocation after confirmed closure, subsequent Keycloak deletion after closure checks, and separate AIOS deletion/export handling. No timing is set.
- Audit and backup retention schedules remain unapproved. No legal basis, consent requirement, jurisdiction, or compliance conclusion is established here.
- This inventory must be updated against the selected Keycloak release, realm/client configuration, BFF implementation, backup/monitoring setup, and actual deployment locations before independent review closure.

