# Angular Frontend Foundation

```mermaid
flowchart TD
    Browser --> Shell[Angular Shell]
    Shell --> Router[Angular Router]
    Router --> Features[Feature Pages]
    Features --> Services[Typed Core Services]
    Services --> Interceptor[Request ID + Error Interceptor]
    Interceptor --> API[Node.js API]
    API --> Data[Sequelize / PostgreSQL]
```

## Structure

- `core`: public app configuration, API client, response contracts, request context, notifications, loading, theme, and error handling.
- `layout`: persistent shell with header, navigation, responsive sidebar, and content outlet.
- `features`: lazy dashboard, conversations, projects, settings, and not-found pages.
- `shared/ui`: focused primitives rather than a large component library.

## API boundary

All future application requests go through the typed `ApiClientService` and Angular `HttpClient`. The interceptor adds `X-Request-ID`, preserves response IDs, and converts common HTTP failures into safe user notifications. The browser does not call the Python AI engine or store secrets.

## Routes

- `/dashboard`
- `/conversations`
- `/projects`
- `/settings`
- `**` not-found fallback

Health and service readiness remain backend responsibilities; the frontend foundation does not invent backend records or fake AI responses.

## UI state

Loading uses a shared signal service. Notifications use a replaceable signal-backed toast abstraction. Feature pages distinguish empty/placeholder states from live data. Theme mode is `light`, `dark`, or `system` and is persisted only as a non-sensitive preference.

## Future AI workspace

The conversations page establishes the future three-column shape: thread list, conversation canvas/composer, and context panel. Streaming, providers, memory, tools, agents, and model selection are deliberately deferred.
