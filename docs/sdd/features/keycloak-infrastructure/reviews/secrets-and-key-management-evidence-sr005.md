# SEC-003 SR-005 — Secrets and Cryptographic Key Management Evidence

**Evidence ID:** AIOS-SEC-003-SR-005-SECRETS  
**Status:** Current repository inventory complete; operational facility and controls remain unverified.

## Current evidence

| Secret/key class | Repository evidence | Current status / required evidence |
|---|---|---|
| Local development environment | `.env` is ignored; `.env.example` describes environment variables and placeholders. API uses dotenv and environment-driven DB/provider config. The real `.env` value contents were not opened or copied. | Local developer convention only. Not evidence of encrypted storage, access audit, rotation, or production suitability. |
| Production secret facility | `docs/security/SECRETS-MANAGEMENT.md` generically says environment variables and local ignored `.env`; no concrete vault/secret manager or workload identity is selected. | Blocker for production; select local and cloud facility, owner, ACL, audit, recovery, and rotation. |
| Keycloak bootstrap admin | No Keycloak service/config exists. | No credential created. Define one-time protected bootstrap, delivery, removal, break-glass recovery and audit without printing values. |
| Keycloak DB credentials | No Keycloak database/role exists. Existing `DB_USER`/`DB_PASSWORD` are AIOS values. | Require distinct per-instance credential, scoped to only its DB, with tested startup/upgrade rotation. Never reuse AIOS/runtime/migration/test/admin credentials. |
| OIDC client credentials | No BFF client or OIDC integration exists. | Use unique server-side confidential-client credential per instance/environment; rotate/revoke and never deliver to Angular/desktop. |
| Realm signing keys | No Keycloak realm exists. | Key material will be managed by the selected Keycloak release; evidence needed for unique per-instance keys, storage protection, rotation/overlap, backup restore, and revocation. |
| TLS keys/certificates | No Keycloak proxy or certificate config exists. | Define issuance, private key custody, expiry alerts, renewal, trust-chain and revocation behavior. |
| Backup encryption keys | No backup destination or process exists. | Define separate key custody, access separation, recovery escrow, rotation, and loss/compromise plan; do not store keys beside backups. |

## Required controls/evidence

- Separate development/test/staging/production and each local/cloud instance: distinct secrets, identities, access policies, and rotation events.
- Deliver only to the component that needs each secret; do not bake into images, source, Compose literals, frontend bundles, command-line arguments, logs, reports, or exports.
- Record secret owner, purpose/scope, access approver, access audit, last/next rotation, overlap/revocation procedure, recovery method, and expiry.
- Test missing, malformed, revoked, rotated, and inaccessible secret references. Startup must fail explicitly; no empty/default fallback.
- Test Keycloak DB credential rotation and BFF client credential overlap/revocation on isolated test systems; prove no cross-install credential reuse.
- Establish signing-key rollover and JWKS cache behavior; preserve keys only in protected encrypted instance backups, with recovery access separated from ordinary operators.
- Review redaction in logs, host environment, container inspect output, test output, and diagnostic bundles. Never capture live secret values as evidence.

## Status

No secret values were read, created, or changed. No Keycloak account, DB credential, OIDC client secret, signing key, TLS key, or backup-encryption key was created. Facility choice and independent Security/Operations approval remain open.
