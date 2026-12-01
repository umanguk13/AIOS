# PROMPT-015R Result

## Status

Completed

## Routing Architecture

- Routing engine: `LLMRoutingEngine` in `services/api/src/services/llm/router/llm-routing-engine.ts`; called once by `LLMService` before provider execution.
- Routing policy: `LLMRoutingPolicy` filters candidates and applies a bounded deterministic score.
- Candidate generation: Filters enabled profiles by explicit provider/model, actual provider and model capabilities, estimated context size, and requested output limit.
- Provider/model catalog: In-memory profiles generated from the authoritative defaults and configured provider model defaults; optional `LLM_ROUTING_CONFIG` JSON adds/overrides profiles and operation routes. Startup validation rejects malformed or unsafe configuration.

## Routing Rules

- Explicit provider: Restricts eligible candidates and cannot be silently replaced; unknown providers return `LLM_PROVIDER_NOT_FOUND`.
- Explicit model: Resolved against the configured catalog and preserved without rewriting; unknown or provider-incompatible models return `LLM_MODEL_NOT_FOUND`.
- Capability filtering: Requires chat plus requested capabilities in both the profile and actual provider. No compatible route returns `LLM_UNSUPPORTED_CAPABILITY` before provider execution.
- Context filtering: Estimates input tokens as `ceil(total message characters / 4)` and checks input estimate plus requested output against configured `contextWindow`; excess returns `LLM_CONTEXT_LIMIT_EXCEEDED`.
- Output filtering: Rejects explicit `maxTokens` above profile `maxOutputTokens` with `LLM_OUTPUT_LIMIT_EXCEEDED`; no silent clamp.
- Operation routing: Uses explicit `request.operation` or string `metadata.operation`; configured operation routes are deterministic. Unknown operations use preferences/default routing.
- Preference routing: Supports quality, latency, and cost priority plus preferred provider/model, using only configured qualitative tiers.
- Default routing: Uses existing `LLM_DEFAULT_PROVIDER` and `LLM_DEFAULT_MODEL`; no duplicate default environment settings were introduced.

## Rule Precedence

1. Request and preference validation.
2. Explicit provider/model constraints.
3. Capability, context, and output candidate filters.
4. Explicit routing preferences when configured profile data makes them effective.
5. Exact configured operation rule.
6. Authoritative default route.

## Scoring

- Scoring approach: Deterministic policy score, bounded to 0–100; it does not represent model quality or real-world price.
- Factors: Preferred model +30; preferred provider +25; operation match +15; default route +5; best configured qualitative tier +25 and next tier +12.
- Tie-breaking: Preserves catalog configuration order; no time, randomness, or external state is used.

## Provider Integration

- OpenAI: Existing provider remains behind the normalized interface; mocked route-through-service coverage and provider adapter regression tests pass.
- Anthropic: Existing provider remains behind the normalized interface; mocked route-through-service coverage and provider adapter regression tests pass.
- Test: Deterministic provider remains registered and covered; routing failures are verified to make zero provider calls.

## Fallback Integration

- Routing/fallback separation: `LLMRoutingEngine` selects once; `LLMProviderRouter` executes and owns fallback.
- Maximum fallback attempts: One secondary provider attempt, preserving PROMPT-014R bounds.
- Loop prevention: Integration test confirms timeout fallback does not re-enter routing.
- Regression status: Timeout, rate-limit, authentication, invalid-request, disabled fallback, and bounded dual-failure paths pass.

## Performance

- Routing latency: Local in-memory computation only. The <10 ms target was not independently benchmarked under load.
- Database dependency: None.
- Redis dependency: None.
- Python dependency: None.
- External LLM dependency: None for routing; provider calls occur only after a route is selected.

## Security

- Secrets: Routing modules import no provider SDKs and do not access provider API keys; credentials remain provider configuration only.
- Logging: Structured route logs include request ID, operation, selected provider/model, rule ID, candidate count, and routing latency. No prompts, responses, or credentials are logged.
- Frontend isolation: No Angular routing logic or provider SDK exposure was added; the request contract remains provider-neutral.

## Tests

- Routing unit: PASS, 11 focused routing-engine tests.
- Determinism: PASS for selected provider/model, score list, rule ID, and reason; elapsed latency is naturally variable.
- Capability: PASS, including no provider call when no candidate meets a capability.
- Context: PASS.
- Overrides: PASS for provider/model and operation interaction.
- Scoring: PASS for qualitative preferences and deterministic scores.
- Tie-breaking: PASS using configuration order.
- Provider regression: PASS for OpenAI, Anthropic, and deterministic test provider suites.
- Fallback regression: PASS, including timeout, rate limit, invalid request, and authentication boundaries.
- Typecheck: PASS, `npm run typecheck`.
- Lint: PASS, `npm run lint` (configured web build lint gate).
- Build: PASS, `npm run build`.
- Full tests: PASS, 39 passed and 1 optional database integration test skipped; repository smoke test passed.

## Live Verification

- Attempted: No.
- Result: No live provider calls were made; provider behavior was verified using mocks and deterministic tests.

LIVE PROVIDER VERIFICATION: NOT RUN

Reason: Live provider credentials were not needed or used; avoiding unrequested external calls and cost.

## Files Changed

- `services/api/src/services/llm/router/llm-routing-engine.ts`
- `services/api/src/services/llm/router/llm-routing-policy.ts`
- `services/api/src/services/llm/router/llm-routing-rules.ts`
- `services/api/src/services/llm/router/llm-routing.types.ts`
- `services/api/src/services/llm/router/llm-routing-engine.test.ts`
- `services/api/src/services/llm/llm.service.ts`
- `services/api/src/services/llm/llm.factory.ts`
- `services/api/src/services/llm/llm.types.ts`
- `services/api/src/services/llm/llm.errors.ts`
- `services/api/src/services/llm/llm.router.test.ts`
- `services/api/src/config/env.ts`
- `services/api/src/errors/app-error.ts`
- `services/api/src/services/ai-engine/ai-engine.client.test.ts`
- `.env.example`

## Documentation

- Added `docs/architecture/LLM-ROUTING-ARCHITECTURE.md`.
- Updated `docs/architecture/LLM-PROVIDER-ARCHITECTURE.md`.
- Updated `docs/api/LLM-CONTRACT.md`.

## Defects Fixed

- `LLMService` response validation previously required the selected primary provider ID, which would reject a valid response returned by the configured fallback provider. It now validates the returned provider against the registry.
- Default-model catalog generation now guarantees the authoritative configured default is represented and startup rejects invalid/ambiguous catalog or route configuration.

## Known Issues

- Character-based token estimation is approximate and may differ from provider tokenization.
- Cost, latency, and quality are qualitative configuration values, not measured provider rankings.
- The routing latency target has not been load-tested, and live provider verification was not run.
- Existing provider capabilities remain conservative; unsupported capabilities cannot be routed until adapters implement them.

## Final Assessment

Intelligent routing is complete for deterministic, configuration-driven selection. Candidate filtering, overrides, preferences, operation rules, context/output protection, safe observability, and fallback separation are implemented and covered without adding database, Redis, Python, or LLM dependencies. The system is ready for the next phase after review.

## Ready for PROMPT-016R

YES
