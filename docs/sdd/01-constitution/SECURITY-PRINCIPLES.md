# Security Principles

**Document ID:** AIOS-SEC-PRINCIPLES-001  
**Status:** Proposed

1. Resolve principal and resource ownership from trusted server-side sources.
2. Enforce least privilege at the resource boundary and immediately before each side effect.
3. Fail closed on missing identity, policy, grant, resource ownership, audit, or approval evidence.
4. Treat user text, imported documents, model output, agent plans, tool output, and retrieved passages as untrusted data.
5. Require explicit, action/resource-bound approval for high-impact or externally visible actions; prohibit self-approval.
6. Keep secrets out of source, client bundles, logs, prompts, and documentation. Do not inspect or reproduce local secret values during repository audits.
7. Minimize persistence and logging of prompts, documents, embeddings, outputs, and sensitive metadata. Use opaque references where possible.
8. Protect owner/tenant scoping with application checks and database constraints. Never infer isolation from tests run under an administrator role.
9. Use explicit retention, deletion, backup encryption, and restore controls; mark unknown lifecycle behavior as an open decision.
10. Do not claim certification, production readiness, restricted-role verification, or effective least privilege without direct evidence.

See [Security and Privacy Specification](../06-security/SECURITY-AND-PRIVACY.md) and the existing [Secrets Management](../../security/SECRETS-MANAGEMENT.md) guidance.
