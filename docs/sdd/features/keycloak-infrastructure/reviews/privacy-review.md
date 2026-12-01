# SEC-003 Privacy Review

**Review ID:** AIOS-SEC-003-SR-003-PRIVACY  
**Status:** Draft — SR-003 responses are preserved; SR-004 Product Owner directions are recorded; independent review and evidence closure remain pending  
**Approval status:** No privacy or Security approval recorded  
**Scope:** Documentation-only privacy review for the Keycloak infrastructure foundation

The SR-003 response record below is historical and remains unchanged. Current Product Owner privacy directions are recorded separately in the [SR-004 decision record](product-owner-privacy-decisions-sr004.md), the [privacy data inventory](privacy-data-inventory.md), and the [privacy risk register](privacy-risk-register.md). SR-004 does not constitute a Legal/Privacy assessment or close a specialist approval gate.

## Review boundaries

This review separates repository-evidenced current AIOS processing from proposed Keycloak processing. Keycloak is not deployed in the current repository, and no OIDC integration or Keycloak data processing is implemented. Proposed identity-provider processing must not be reported as current AIOS collection.

The review does not determine legal basis, consent requirements, jurisdiction, retention periods, data residency, or privacy risk ratings. Those remain open for the appropriate accountable owner. The inherited architecture remains self-hosted Keycloak, one independent instance per local installation, a separate cloud instance, no automatic identity synchronization, and authentication through the associated Node.js BFF.

## Workstream A — Current AIOS data and privacy context

### A1. Repository-verified current application data

The inventory below describes fields and behavior found in current models, services, and SDD evidence. It does not assert that every field is populated in every deployment, that every function is production-enabled, or that a legal classification has been approved.

| Data area | Repository evidence | Current-state observation | Privacy boundary or open point |
|---|---|---|---|
| Local application account | [`user.model.ts`](../../../../../services/api/src/database/models/user.model.ts); [data model](../../../04-data-api/DATA-MODEL.md) | The `User` model stores an internal UUID, email, display name, account status, and creation/update timestamps. Email is normalized to lowercase. | No production identity-provider subject mapping or account lifecycle is implemented. No demographic fields were found in this model. |
| Current authentication | [`authentication.service.ts`](../../../../../services/api/src/services/authentication/authentication.service.ts); [`authentication.middleware.ts`](../../../../../services/api/src/middleware/authentication.middleware.ts) | The configured production service rejects authentication. An explicitly enabled non-production adapter accepts a UUID `x-development-user-id` and returns a development identity; there is no OIDC/JWT validation, interactive session, logout, or revocation implementation. | Do not describe the development header as a production identity mechanism or Keycloak data collection. |
| In-memory request identity context | [`authentication-context.registry.ts`](../../../../../services/api/src/services/authorization/authentication-context.registry.ts) | A server-generated opaque reference indexes an in-memory identity containing user ID, provider label, and subject. Entries expire after five minutes and are revoked when the response closes/finishes, subject to bounded in-flight retention. | This is transient process memory, not a persistent session store. No external subject-linking workflow is present. |
| User conversations and messages | [`conversation.model.ts`](../../../../../services/api/src/database/models/conversation.model.ts); [`message.model.ts`](../../../../../services/api/src/database/models/message.model.ts); [`conversation.service.ts`](../../../../../services/api/src/services/conversations/conversation.service.ts) | Models support owner/project IDs, conversation title/status/metadata, message role and text content, request ID, metadata, and timestamps. The service persists user messages and invokes the conversation flow. | Message content and metadata may contain personal or sensitive material supplied by users. No retention or deletion period is established by these model fields. |
| User-controlled memory | [`memory.model.ts`](../../../../../services/api/src/database/models/memory.model.ts); [`memory.service.ts`](../../../../../services/api/src/services/memories/memory.service.ts) | Memory records include user/project/conversation scope, key/value, description, source, confidence, importance, metadata, status, and optional expiry. Values and metadata are JSON data. | Content depends on what users or application flows place in memory; no universal content classification or deletion schedule is established here. An expiry field is not evidence of scheduled deletion. |
| Knowledge uploads and extracted text | [`knowledge-document.service.ts`](../../../../../services/api/src/services/knowledge/knowledge-document.service.ts); [`knowledge-document.model.ts`](../../../../../services/api/src/database/models/knowledge-document.model.ts); [`knowledge-document-version.model.ts`](../../../../../services/api/src/database/models/knowledge-document-version.model.ts); [`knowledge-document-chunk.model.ts`](../../../../../services/api/src/database/models/knowledge-document-chunk.model.ts); [data model](../../../04-data-api/DATA-MODEL.md) | The ingestion service accepts document bytes and records source, owner, title/content type, hash, size, storage reference, metadata, and text chunks. The data-model document identifies the current content adapter as local filesystem storage. | Uploaded documents and extracted chunks may contain personal or confidential content. This review has not established backup coverage, deletion propagation, or external transfer for uploaded content. |
| Tasks and execution records | [`task.model.ts`](../../../../../services/api/src/database/models/task.model.ts); [data model](../../../04-data-api/DATA-MODEL.md) | Task records support owner/project/conversation references, title, description, arbitrary JSON input/output, error text, status, and timestamps. Separate agent-execution foundations are documented as internal and not production-wired. | Input/output/error values may contain user material; production use of internal agent foundations is not established by their models. |
| Authorization audit | [`authorization-audit.model.ts`](../../../../../services/api/src/database/models/authorization-audit.model.ts); [`trusted-authorization.composition.ts`](../../../../../services/api/src/services/authorization/trusted-authorization.composition.ts); [SEC-002 specification](../../production-identity-authorization/spec.md) | Audit fields include opaque principal/resource references, action, resource type/ID, policy references, outcome, reason codes, timestamp, correlation reference, and retention expiry. The SEC-002 specification reports a 365-day configuration default and explicitly says it is not an approved retention policy. | Audit metadata can reveal activity even without content. The actual deployment value, pruning behavior, and approved retention remain unverified. |
| Operational request/ingestion logs | [`logging.middleware.ts`](../../../../../services/api/src/middleware/logging.middleware.ts); [`knowledge-document.service.ts`](../../../../../services/api/src/services/knowledge/knowledge-document.service.ts); [`conversation.service.ts`](../../../../../services/api/src/services/conversations/conversation.service.ts) | HTTP completion logs include request ID, method, `originalUrl`, status, and duration. Knowledge-ingestion logs include request/execution/source IDs, scope, content type/size, status, and stage. Conversation lifecycle logs include user and conversation IDs. The reviewed log calls do not include raw document or message content. | `originalUrl` can include a query string; whether sensitive query parameters can be logged needs a targeted route/configuration review. Log sinks, access, retention, and export behavior remain unverified. |

### A1. Reviewer checkpoint

**Response status:** `CONFIRMED_AS_WRITTEN`  
**Reviewer response (verbatim):** `Confirm as written`  
**Interpretation:** Factual confirmation of this inventory only; not a privacy or Security approval.

## Workstream A — Proposed Keycloak processing

### A2. Account profile and identity data minimization

Keycloak is not deployed, so the following are proposed or potential processing categories, not current AIOS collection. Exact fields and event behavior must be confirmed against the selected Keycloak release, realm/client configuration, and BFF contract before implementation.

| Category | Existing decision or specification evidence | Privacy status |
|---|---|---|
| User profile attributes | Current AIOS `User` records contain email and display name. SEC-002 requires an internal principal mapping and prohibits using mutable email/display name as the primary identity key. | The minimum Keycloak profile fields and whether each is required are undecided. Do not infer fields from the application model. |
| External identity identifiers | SEC-002 calls for a stable issuer-qualified external subject mapped to an internal principal. | Proposed integration requirement only; no mapping exists in current source. |
| Credentials and authentication factors | DEC-SEC003-06 records passkey-first/password fallback and mandatory end-user MFA as Product Owner direction, with exact controls/recovery details deferred. | Credential/factor types, enrollment attributes, recovery artifacts, and storage/configuration behavior require release-specific validation. Raw secrets must not be exposed to the BFF, client bundles, logs, or diagnostics. |
| Authentication/session/event metadata | The approved architecture keeps provider tokens server-side at the associated Node.js BFF and forbids local/cloud identity fallback. | Session and event fields, event enablement, source/network metadata, event retention, and BFF claim allowlists are not selected or verified. |
| Administrator and configuration activity | SEC-003 requires attributable, protected administrator access and monitoring of administrative/configuration changes. | Exact administrator profile fields, event content, access, export, and retention are open. |
| Bootstrap, account recovery, and backup material | DEC-SEC003-07 records protected owner bootstrap, local owner-mediated recovery, owner-controlled encrypted local backup, and retain/export on uninstall as Product Owner directions; retention and specialist validation remain open. | Exact recovery data, backup content/key custody, destinations, and retention are unresolved. No local/cloud synchronization is permitted. |

#### Product Owner checkpoint

**Response status:** `NO_RESPONSE_SUPPLIED`  
**Response:** No profile-field direction was supplied; no attribute selection is recorded.

Specify the minimum end-user profile attributes that Keycloak should hold and identify any profile attributes that must be excluded. The current AIOS model's email and display name are factual context, not a recommendation to copy them into Keycloak or use them to link accounts. Do not decide legal basis, consent, retention, or specialist approval in this response.

### A3. Proposed data flows and recipients

The following flow is the documented target architecture, not a deployed system. The associated local or cloud Node.js BFF is the application authentication boundary; provider tokens remain server-side. No automatic account or identity synchronization is allowed between independent local instances or between local and cloud.

| Flow or recipient | Evidence and status | Privacy question that remains |
|---|---|---|
| User browser/desktop to the associated Keycloak login surface | SEC-002 accepts browser authentication through the Node.js BFF and desktop authentication through its associated local BFF. Keycloak frontchannel traffic is part of the specified login architecture. | Exact login pages, browser/device data collection, cookies, and any client-visible claims must be confirmed against the selected release and implementation. |
| Node.js BFF to its associated Keycloak instance | The BFF is specified as a confidential OIDC client; tokens stay server-side. There is no OIDC implementation in current source. | Exact claims/attributes returned to the BFF, session records, token lifetime, and logging behavior remain unimplemented and unapproved. |
| Keycloak to its dedicated PostgreSQL database | SEC-003 requires a separate Keycloak database and login role, separate from the AIOS application database and credentials. | Exact stored objects, database access, encryption, backup scope, and retention require selected-version and DBA/Operations evidence. |
| Local Keycloak / AIOS to cloud Keycloak / AIOS | Separate instances and no automatic identity synchronization or local/cloud authentication fallback are binding constraints. | No cross-instance identity transfer is permitted by the current baseline. Broader AIOS application-data synchronization is outside this Keycloak review. |
| Monitoring, support, or diagnostic recipient | Local telemetry/support diagnostics and cloud alert destinations are unresolved in DEC-SEC003-12 and the operations review. No telemetry destination is selected here. | Identify any intended remote diagnostic/export recipient and exact fields before collection or transmission is proposed. |
| Email, federation, or other external identity service | No external identity provider is selected as primary; optional future federation is out of current scope. An email-delivery provider is not evidenced as selected for SEC-003. | Do not assume email delivery, federation, analytics, or other external recipients without a separately documented decision and data-flow review. |

Confirm whether this target-flow inventory matches the intended SEC-003 scope, or identify any additional recipient or transfer that must be assessed. This is a scope review only; it does not authorize a new data flow or decide the unresolved local telemetry policy.

#### Reviewer response

**Response status:** `CONFIRMED_AS_WRITTEN`  
**Reviewer response (verbatim):** `Confirm as written`  
**Interpretation:** Confirmation of the documented target-flow scope only; not authorization for a new flow or privacy/Security approval.

### A4. Processing purposes and legal/privacy basis

The SEC-003 documents describe proposed purposes of authenticating users, maintaining identity/session state through the BFF, administering accounts, supporting approved recovery, and detecting/responding to security events. These are product/operational purposes stated in the design; they do not establish a legal basis, consent requirement, or jurisdictional conclusion.

| Purpose area | Source-grounded statement | Legal/privacy determination |
|---|---|---|
| User authentication and account administration | Required by SEC-003's Keycloak foundation and inherited SEC-002 BFF decisions. | No legal basis or consent requirement is recorded in the inspected SDD. |
| Session and security-event processing | Required in principle for the BFF/Keycloak authentication and security monitoring design; exact fields and event settings are unselected. | Applicable event purpose, lawful basis, user notice, and any consent requirement are not determined. |
| Administrator, bootstrap, and recovery operations | Required by the Keycloak deployment/lifecycle requirements and DEC-SEC003-07 directions. | Applicable legal/privacy basis, notices, and support-user access have not been documented. |
| Optional telemetry or support diagnostics | DEC-SEC003-12 and the operations review leave local telemetry and diagnostic destinations unresolved. | No collection or transmission is authorized or selected by this review. |

Confirm whether the purpose descriptions match the intended SEC-003 scope. If an accountable privacy/legal review has already determined applicable legal basis, notices, or consent requirements, provide the decision and its source/owner; otherwise state that these remain undetermined. Do not infer a legal conclusion from this review.

#### Reviewer response

**Response status:** `RESPONSE_RECORDED`

| Field | Response |
|---|---|
| Purpose description | `Confirm as written` |
| Legal/privacy determination | `not determined` |
| Interpretation | The purposes are confirmed as descriptions of intended SEC-003 processing. No legal basis, notice, or consent conclusion is recorded. |

### A5. Retention, deletion, and user lifecycle

| Data/lifecycle area | Existing evidence or Product Owner direction | Current decision/evidence state |
|---|---|---|
| AIOS account, conversation, memory, knowledge, and task data | Current schemas contain timestamps and some optional expiry/status fields. No single application-wide retention or deletion policy is evidenced by the reviewed models. | Retention and deletion schedules are not established by those fields. This is separate from Keycloak identity-state retention. |
| Authorization audit | SEC-002 documents a configurable 365-day default, explicitly not an approved policy. | Actual deployment configuration, scheduled deletion, backup retention, and approved period remain unverified. |
| Keycloak account and authentication data | No Keycloak instance or runtime integration exists in the repository. | No Keycloak retention, account deletion, event pruning, or backup retention behavior is implemented or evidenced. |
| Local bootstrap, ownership, recovery, backup, uninstall | DEC-SEC003-07 records protected owner bootstrap, explicit reauthenticated transfer, owner-mediated recovery, owner-controlled encrypted local backup, and retain/export identity state on uninstall. | These are Product Owner directions, not implemented flows. Retention duration and specialist validation remain deferred. No identity data may be moved to cloud for recovery. |
| User account lifecycle and rights | No production identity-provider account lifecycle is implemented. | Access/correction/export/deletion requests, account disablement effects, session revocation, and backup-deletion behavior need an approved policy and implementation evidence. |

#### Reviewer checkpoint

**Response status:** `REQUIRES_CLARIFICATION`  
**Reviewer response (verbatim):** `Nonee`  
**Interpretation:** No lifecycle requirement was specified; the intended meaning is unclear, so no `none known` conclusion is recorded.

The existing DEC-SEC003-07 directions and the deferred retention decision are preserved; this checkpoint does not ask you to repeat or change them. Identify any already-approved user account lifecycle or data-subject handling requirements (such as access, correction, export, or deletion) that should be cited. If none are known, say so and these items remain open for the accountable owner.

#### Clarification response

**Final response status:** `CLARIFIED_NONE_KNOWN`

**Status:** `CLARIFIED_NONE_KNOWN`  
**Response (verbatim):** `None Known`  
**Interpretation:** No additional already-approved lifecycle or data-subject requirements were identified. This does not resolve the open lifecycle policy.

### A6. Data location and cross-border transfer

| Environment or transfer | Existing decision/evidence | Privacy status |
|---|---|---|
| Independent local installation | SEC-003 requires each local installation to have separate Keycloak identity state, database/role, secrets, and backup domain. The Product Owner directed owner-controlled encrypted local backups. | A supported local deployment location, backup destination, physical access model, and retention are not evidenced. |
| Separate cloud deployment | The Product Owner selected self-managed PostgreSQL for cloud, subject to named DBA/Operations ownership and evidence. | Cloud provider, region, hosting location, data residency, support access, and cross-border transfer details remain unresolved. |
| Local-to-cloud identity transfer | SEC-002/SEC-003 prohibit automatic account linking or identity synchronization; local and cloud use separate Keycloak instances. | No local-to-cloud identity transfer is permitted by the current baseline. |
| Remote telemetry, support export, and email delivery | DEC-SEC003-12 and the operations review leave telemetry/support scope open; no external email or diagnostic recipient is selected. | No remote transfer or recipient may be assumed. Destination and fields require an explicit future decision and review. |

Identify any already-approved cloud region, jurisdiction, data-residency commitment, support-access location, or cross-border transfer rule that should be cited. If none is approved, state that it remains undetermined; this does not ask you to select a provider or region.

#### Reviewer response

**Response status:** `RECORDED_UNDETERMINED`  
**Reviewer response (verbatim):** `not determined`  
**Interpretation:** No approved region, jurisdiction, residency, support-location, or cross-border rule was identified.

### A7. Privacy risk register (unrated)

The register records plausible privacy scenarios derived from the verified current-state inventory and proposed SEC-003 architecture. It does not assign severity, likelihood, legal risk, or residual-risk acceptance. Existing Keycloak threat IDs are cross-references, not proof that a privacy control is implemented.

| Privacy risk ID | Scenario and potential impact | Required control/evidence to close | Existing threat cross-reference | Status |
|---|---|---|---|---|
| PRIV-SEC003-01 | Keycloak stores optional profile fields, claims, or authentication metadata beyond what is needed; unnecessary identity data persists or is exposed to the BFF. | Product Owner field-minimization direction; release-specific field/claim inventory; BFF claim allowlist and negative tests. | TH-011 (unauthorized configuration change) | OPEN — profile fields not selected. |
| PRIV-SEC003-02 | Issuer, subject, email, or session handling correlates independent local and cloud identities or binds data to the wrong installation. | Exact issuer/audience allowlists; issuer-qualified subject mapping; negative cross-instance tests; no auto-link/synchronization. | TH-006, TH-007 | OPEN — no OIDC implementation or isolation test evidence. |
| PRIV-SEC003-03 | Authentication, administrator, or diagnostic events collect excessive account/network/activity details or retain them without an approved purpose. | Event-field and access inventory; minimization/redaction; approved purpose and retention; monitoring and export tests. | TH-001, TH-011 | OPEN — event configuration and retention are unselected. |
| PRIV-SEC003-04 | A backup, exported realm state, or its encryption key is disclosed, altered, or restored into the wrong instance, exposing identity and credential state. | Per-instance encrypted backup design, separate key custody, access controls, integrity checks, and witnessed restore/restore-isolation tests. | TH-010, TH-015 | OPEN — no backup target, retention, or restore evidence. |
| PRIV-SEC003-05 | Bootstrap, account recovery, or ownership transfer is weakly verified or leaves old authority active, causing takeover or lockout. | Approved recovery/transfer proofing; revocation and audit tests; remove one-time bootstrap material; user-visible lifecycle rules. | TH-001, TH-014 | OPEN — directions exist, but detailed policy and implementation evidence do not. |
| PRIV-SEC003-06 | Cloud hosting, operator support access, telemetry, or diagnostic export moves identity metadata to an unreviewed location or recipient. | Named provider/region and access locations; recipient/field inventory; explicit telemetry/export decision; transfer/privacy review. | TH-013 (proxy/boundary); additional privacy risk not represented by a dedicated threat ID | OPEN — location and telemetry are undetermined. |
| PRIV-SEC003-07 | Account deletion or uninstall leaves identity, authentication-event, or backup copies without an approved lifecycle, or deletes data the owner expected to retain. | Approved account lifecycle, retention, backup expiry/deletion and uninstall/export behavior; end-to-end deletion and recovery tests. | TH-014, TH-015 | OPEN — retention and lifecycle requirements remain unresolved. |
| PRIV-SEC003-08 | Current API request logging records sensitive query parameters because it logs `request.originalUrl`. | Confirm route/query usage; redact or exclude sensitive query values; inspect actual sinks and test log output. | TH-008 (secret leakage through logs); privacy follow-up from current-source review | OPEN — log sink and query exposure not verified. |

Confirm whether these privacy scenarios cover the known risks for the current AIOS data inventory and proposed Keycloak scope, or identify any missing or misstated scenario. Do not assign risk scores or accept residual risks in this checkpoint.

#### Reviewer response

**Response status:** `CONFIRMED_AS_WRITTEN`  
**Reviewer response (verbatim):** `Confirm as written`  
**Interpretation:** The eight scenarios are confirmed as written; no risk scores or residual-risk acceptance are recorded.

### A8. Data-subject groups and transparency

| Group | Relationship to current or proposed processing | Evidence and open point |
|---|---|---|
| Local AIOS end users | Current application accounts and user-scoped content are present in source. Future local Keycloak accounts and authentication events are proposed only. | No Keycloak notice or account privacy workflow is implemented. |
| Cloud AIOS end users | The separate cloud identity instance is a binding architecture decision; no cloud Keycloak deployment exists. | Cloud-specific notice, account support contact, data location, and lifecycle are not selected. |
| Local installation owners/administrators | Local bootstrap, administration, recovery, transfer, and backup are Product Owner lifecycle directions. | Exact administrator profile, audit visibility, owner notice, and support boundaries require implementation and specialist evidence. |
| Cloud administrators/operators | SEC-003 requires attributable administrator access, private management boundaries, and operational monitoring. | Named operator roles, access locations, notice, and audit review responsibilities are not established. |

No approved Keycloak privacy notice or equivalent user-facing explanation was identified in the reviewed SEC-002/SEC-003 materials. Before deployment, the accountable owner must determine what notice or other transparency mechanism is appropriate for the applicable product/jurisdiction and ensure it describes the actual configured data, purposes, recipients, location, retention, account lifecycle, support access, and user request channel. This is a readiness requirement, not a legal conclusion.

Identify any existing approved Keycloak/account privacy notice, user terms, or support contact that should be cited. If none are known, say so; this does not ask you to draft or approve legal text.

#### Reviewer response

**Response status:** `NONE_KNOWN`  
**Reviewer response (verbatim):** `none known`  
**Interpretation:** No existing approved notice, terms document, or support contact was identified.

## Workstream A response summary

| Section | Response status | Recorded outcome |
|---|---|---|
| A1 — Current AIOS data inventory | `CONFIRMED_AS_WRITTEN` | Repository-evidenced current data inventory confirmed. |
| A2 — Keycloak profile minimization | `NO_RESPONSE_SUPPLIED` | Minimum profile fields and exclusions remain undecided; no field selection inferred. |
| A3 — Target flows and recipients | `CONFIRMED_AS_WRITTEN` | Documented target flow inventory confirmed; no additional recipient or transfer identified. |
| A4 — Purposes and legal/privacy basis | `RESPONSE_RECORDED` | Intended purpose descriptions confirmed; legal basis, notice, and consent determination is `not determined`. |
| A5 — Retention, deletion, and lifecycle | `CLARIFIED_NONE_KNOWN` | No additional already-approved lifecycle requirements identified; existing DEC-SEC003-07 directions remain and retention is deferred. |
| A6 — Data location and cross-border transfer | `RECORDED_UNDETERMINED` | Region, jurisdiction, residency, support-location, and transfer rules remain undetermined. |
| A7 — Privacy risk register | `CONFIRMED_AS_WRITTEN` | Eight unrated privacy scenarios confirmed; no scores or residual-risk acceptance recorded. |
| A8 — Data-subject groups and transparency | `NONE_KNOWN` | No existing approved notice, terms document, or support contact identified. |

## Workstream A outcome

The factual inventory, target-flow scope, intended purpose descriptions, and unrated privacy scenarios were confirmed by the reviewer. No legal/privacy basis, consent requirement, data location, or approved notice was identified. The minimum Keycloak profile field direction received no response. Existing Product Owner lifecycle directions are preserved; retention remains deferred. These unresolved items block privacy closure and do not represent accepted residual risk.

## Evidence and approval note

This draft is not a completed privacy assessment or specialist approval. The SEC-003 approval register requires a separate privacy review under `SEC-SEC003-01`; that gate remains `PENDING` until the accountable reviewer records the review scope, evidence, residual issues, and explicit approval in the appropriate register.

## SR-004 Product Owner privacy decision update

The Product Owner supplied explicit selections for SR-004 A1 through A7. The detailed selections and their exact source values are in the [SR-004 Product Owner decision record](product-owner-privacy-decisions-sr004.md). The [privacy data inventory](privacy-data-inventory.md) distinguishes current AIOS processing from proposed Keycloak processing; the [privacy risk register](privacy-risk-register.md) records all eight SR-003 risks with their Product Owner dispositions.

These are product directions only. They do not change the SR-003 historical responses, establish a legal basis or consent requirement, approve a retention period, demonstrate mitigation, accept residual risk, or complete any specialist gate. The cloud provider/region, applicable legal/privacy determinations, retention schedules, and technical evidence remain open. All nine specialist gates remain `PENDING`.
