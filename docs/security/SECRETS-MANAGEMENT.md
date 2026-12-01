# Secrets Management

## Principles

- No secrets are committed to the repository.
- Use `.env` files that remain local and ignored by Git.
- Do not allow the frontend to receive API keys or provider secrets.
- Keep provider-only configuration behind backend and AI service boundaries.

## Required practice

- Store values in environment variables.
- Validate configuration on startup.
- Log only sanitized metadata, not tokens or secrets.
- Keep provider-specific code behind abstraction layers.
