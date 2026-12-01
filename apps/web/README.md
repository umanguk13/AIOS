# AIOS Web

The Angular frontend foundation for AIOS. It provides a responsive workspace shell, typed API boundary, request correlation, safe error handling, theme preference, notifications, loading state, and feature route placeholders.

## Development

From the repository root:

```bash
npm install
npm run dev:web
```

Or from this directory:

```bash
npm start
```

The app runs on the Angular development server and uses `/api` as the public API base URL. Angular never calls the Python AI engine directly.

## Build and tests

```bash
npm run build
npm run test
npm run lint
```

`test` uses Vitest for lightweight contract tests. The Angular build is the strict template/type compiler gate.

## Architecture

- `src/app/core`: configuration, typed API client, request IDs, interceptors, errors, loading, notifications, and theme.
- `src/app/layout`: responsive shell, navigation, header, and content outlet.
- `src/app/features`: dashboard, conversations, projects, settings, and not-found routes.
- `src/app/shared/ui`: small reusable status, empty-state, and toast primitives.
- `src/environments`: public, non-secret environment configuration.

The conversation UI is intentionally a structural placeholder. It does not call an AI provider, stream messages, store memory, or access Python directly.

## Public configuration

`API_BASE_URL` is represented by the Angular environment `apiBaseUrl`. It is public browser configuration. Do not add API keys, database credentials, JWT secrets, or provider secrets to Angular environments.

## Theme and accessibility

The shell supports light, dark, and system modes with local preference persistence. Navigation uses semantic links, buttons have accessible labels, focus states are visible, and the layout adapts for mobile widths.
