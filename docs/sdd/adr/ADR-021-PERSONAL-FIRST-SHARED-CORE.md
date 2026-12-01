# ADR-021: Personal-First Product and Shared-Core Baseline

- **Status:** Accepted as the product baseline supplied for this SDD milestone; target capabilities are not thereby implemented.
- **Date:** 2026-11-23
- **Decision owners:** Product Owner approval is required to revise this baseline.
- **Related requirements:** AIOS-PR-001 through AIOS-PR-012
- **Related modules:** All 12 AIOS Personal modules

## Context

The repository's historical product vision describes a personal AI assistant foundation for technical users and intentionally limited early scope. The current SDD baseline establishes a later product strategy: complete personal AIOS first; support desktop and web; target local+cloud hybrid deployment; design a shared AIOS Core for future separately specialized commercial products. Current source contains a web application and no desktop or complete hybrid deployment implementation.

## Decision

Treat AIOS Personal as the first product. Keep shared core capabilities separate from future specialized products. Treat desktop+web and local+cloud hybrid as approved product direction, not as current feature status. Future products (Professional, Knowledge, Learning, Business, Executive, Finance, Creator, Travel, Home, Wellness, Enterprise) remain strategic opportunities and are not initial-release scope.

Preserve the established Angular/TypeScript, Node.js/TypeScript, Python/FastAPI, Sequelize, PostgreSQL, REST, and Docker technology baseline in this documentation milestone. No stack change is authorized by this ADR.

## Alternatives

- Continue with a technical-user foundation only and defer full Personal product scope.
- Implement all specialized products in the initial release.
- Build a desktop-only or cloud-only product.
- Change the technology stack before product requirements are baselined.

## Consequences

- Product requirements and roadmap must cover all 12 approved modules while clearly classifying current gaps.
- Desktop and local/cloud work need new architecture and security decisions before implementation.
- Commercial readiness is a design constraint, not permission to add enterprise complexity to the Personal release.
- Product metrics, initial-release definition, identity provider, data locality, and privacy lifecycle still require explicit decisions.
- Existing ADR-001 remains valid historical context; this ADR records the approved baseline refinement without rewriting the prior decision.

## Evidence and implementation status

This decision is based on the finalized product decisions supplied with the SDD baseline request. Existing [ADR-001](../../decisions/ADR-001-product-direction.md), [Product Vision](../../product/PRODUCT-VISION.md), and current source inventory are related evidence. Acceptance of strategy does not claim desktop, cloud hybrid, or future products have been implemented.
