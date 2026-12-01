# AIOS Personal Product Scope

**Document ID:** AIOS-SCOPE-001  
**Status:** Proposed baseline

## Approved direction

| Decision | Baseline |
|---|---|
| Initial product | AIOS Personal |
| Interfaces | Desktop + Web (web exists; desktop remains future) |
| Deployment | Local + Cloud hybrid (target architecture; not yet implemented as a product capability) |
| Audience | Personal-first, with commercial-ready shared-core architecture |
| Product architecture | Shared AIOS Core; future specialized products remain separate |

These are initial product decisions, not implementation claims. See [ADR-001](../../decisions/ADR-001-product-direction.md) and [Product Vision](../../product/PRODUCT-VISION.md). Revisit only with approved product evidence.

## In-scope capability domains

1. Personal Intelligence: Personal Assistant; Memory & Context Engine; AI Intelligence Engine.
2. Knowledge & Research: Knowledge Studio.
3. Agent Workforce & Execution: Agent Workforce; Skills & Tool Registry; Task Execution Engine; Computer & Browser Use.
4. Automation: Workflow Automation.
5. Desktop & Interaction: Desktop & Web Experience.
6. Platform & Trust: Security & Privacy; Integration & Platform Management.

Each domain's requirements and status are linked from [the module specifications](../03-modules/).

## Initial-release boundary

The first release is intended to provide a complete personal assistant experience, not merely a set of independent technical foundations. The repository does not yet satisfy that outcome. Product Owner approval is required to define what "complete" means for privacy controls, voice, desktop, local operation, synchronization, external integrations, and execution approvals.

Future product variants are not part of this release. Autonomous or unrestricted computer access, unsupervised high-impact actions, arbitrary shell access, provider-specific business logic, and JSONB similarity search are excluded.

## Delivery classification

Features are tracked as existing/verified, existing with limitations, remaining core, future enhancement, deferred, infrastructure blocked, or requiring product decision. The canonical current breakdown is [Implementation Status](../08-roadmap/IMPLEMENTATION-STATUS.md) and [Deferred Items](../08-roadmap/DEFERRED-ITEMS.md).
