# Technical Plan Template

**Plan ID:** `AIOS-PLAN-<AREA>-NNN`  
**Status:** Draft | Proposed | Accepted | Implemented  
**Related specification:**  

## Design and boundaries
Current architecture, target components, trust boundaries, dependency direction, and what remains unwired.

## Contracts and data
API request/response/errors; entity ownership/lifecycle; migration UP/DOWN; transaction and idempotency behavior; compatibility and rollout.

## Authorization and privacy
Trusted principal/resource resolution, grants, approval, audit, secrets, data minimization, retention, prompt-injection handling.

## Failure and operations
Timeouts, retries, cancellation, recovery, limits, observability, feature flags, rollout, rollback.

## Alternatives and decisions
Include tradeoffs and link ADRs; do not record historical decisions that did not occur.

## Verification plan
Tests, typecheck/build/lint, migration/integration, security review, acceptance checks, required infrastructure and stop criteria.
