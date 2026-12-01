# AIOS Spec-Driven Development Process

**Document ID:** AIOS-SDD-PROCESS-001  
**Status:** Proposed; repository currently has no Spec Kit configuration

## Discovery

No GitHub Spec Kit config, constitution/specify/plan/tasks feature directories, or equivalent SDD workflow was found. Existing `docs/` architecture documents, ADRs, prompt contracts, implementation prompts, result reports, and tests are valuable evidence but do not yet provide a single approved feature lifecycle or requirement-to-test traceability system. This baseline does not install tooling or modify global development environments.

## Lifecycle and gates

1. **Product requirement:** identify user value, persona, success measure, scope, and product owner.
2. **Specify:** create uniquely identified functional/non-functional requirements, journeys, rules, permissions, failure cases, and measurable acceptance criteria.
3. **Clarify:** resolve ambiguity and record decisions; do not invent policy or scope.
4. **Plan:** describe components, contracts, data/migrations, security boundaries, alternatives, risks, rollout, and observability.
5. **Tasks:** decompose into small ordered tasks with prerequisite links and independently verifiable outcomes.
6. **Approve:** Product Owner approves scope/requirements; engineering owner approves design; security owner approves trust boundary/high-impact behavior. Stop for unresolved required approvals.
7. **Implement:** change only approved tasks and preserve out-of-scope behavior. Docs-only tasks must not alter runtime code.
8. **Verify:** run focused tests, typecheck/build/lint, migration/integration checks where applicable, security/regression review, and every acceptance criterion. Report commands and exact results; distinguish skipped/blocked tests.
9. **Close:** update spec status, source/test links, traceability, technical debt/deferred work, and result report. Reconcile inconsistencies.

## Mandatory stop gates

- Principal, ownership, approval, or side-effect policy is unspecified.
- A database migration cannot be verified or the required infrastructure is blocked.
- A capability would exceed the approved scope or create irreversible behavior.
- A test is skipped/blocked but is required for acceptance.
- The only evidence is an old prompt/report or a documentation claim.
- Requesting action would change credentials, roles, permissions, or infrastructure outside the approved task.

## Artifact lifecycle

Each feature uses the templates in this folder: specification, technical plan, tasks, acceptance tests, and result report. Use repository ADR records for durable decisions. Keep existing product/architecture documents authoritative where they cover the feature; link instead of copying. Create GitHub Spec Kit configuration only after the Product Owner approves exact scope and tool setup.

## Review responsibilities

Product Owner: value, scope, roadmap, acceptance. Engineering owner: architecture, contracts, tasks, implementation/test status. Security owner: threat model, authorization, privacy, approvals, secrets, audit. Reviewer: diff and regression. A single person may fill roles only when explicitly designated; automated checks do not replace required human approval.
