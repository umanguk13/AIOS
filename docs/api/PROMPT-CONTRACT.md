# Prompt Contract

## Prompt Definition

Prompt definitions are JSON assets loaded from the configured prompt root. IDs are stable dotted lowercase strings; categories and tags are open descriptive strings. Versions use semantic `MAJOR.MINOR.PATCH` syntax and one definition may have at most one active version.

```ts
interface PromptDefinition {
  id: string;
  name: string;
  description?: string;
  category?: string;
  tags?: string[];
  variables: PromptVariable[];
  versions: PromptVersion[];
  activeVersion?: string;
  enabled: boolean;
  metadata?: Record<string, unknown>;
}

interface PromptVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'json';
  required: boolean;
  description?: string;
  defaultValue?: unknown;
}

interface PromptVersion {
  version: string;
  status: 'draft' | 'active' | 'deprecated' | 'archived';
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  variables: PromptVariable[];
  metadata?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
  checksum?: string;
}
```

Checksums are generated during registry validation. A supplied checksum must match the normalized canonical definition. Version timestamps and runtime values do not affect it.

## Internal APIs

`PromptManager` exposes registration, retrieval, listing, validation, activation, and rendering. `render(promptId, variables?, version?)` uses the active version when version is omitted. Explicit versions are resolved exactly; archived versions cannot be rendered. A disabled prompt cannot be rendered. Deprecated versions remain explicitly renderable for reproducibility.

```ts
const rendered = promptManager.render('coding.default', {
  language: 'TypeScript',
  task: 'Review this function'
});

const response = await llmService.generateFromPrompt({
  promptId: 'coding.default',
  variables: { language: 'TypeScript', task: 'Review this function' },
  operation: 'coding'
});
```

`generateFromPrompt()` accepts optional version, request/user/project/conversation IDs, operation, provider/model overrides, generation parameters, routing preferences, and metadata. It renders normalized messages and delegates to `LLMService.generate()`; routing and fallback behavior are unchanged. Prompt category does not implicitly select a route.

Rendered prompts contain prompt ID, version, normalized messages, checksum, and variable names used. Runtime values and prompt bodies are not logged. LLM response metadata carries prompt ID, version, and checksum for reproducibility.

## Validation and Errors

- `PROMPT_NOT_FOUND`, `PROMPT_DISABLED`
- `PROMPT_VERSION_NOT_FOUND`, `PROMPT_VERSION_ARCHIVED`, `PROMPT_VERSION_DEPRECATED`, `PROMPT_NO_ACTIVE_VERSION`
- `PROMPT_VARIABLE_MISSING`, `PROMPT_VARIABLE_INVALID`, `PROMPT_UNKNOWN_VARIABLE`, `PROMPT_TEMPLATE_INVALID`
- `PROMPT_SCHEMA_INVALID`, `PROMPT_LOAD_FAILED`, `PROMPT_PATH_INVALID`, `PROMPT_SIZE_LIMIT_EXCEEDED`

Variables use only `{{variableName}}`. Missing required values, invalid types, and extra input keys fail; optional omitted values use a declared default or empty text. Escaped `\\{{name}}` renders literal braces. Inserted values are never recursively interpreted.

## Configuration and Security

`PROMPT_ROOT_DIR` defaults to `../../prompts` relative to the API process working directory. JSON assets are recursively discovered; symbolic links are rejected and prompt IDs are never converted into paths. Prompt metadata must be JSON-safe and cannot use secret-like field names. Limits are configurable through the four `PROMPT_MAX_*` settings. There are no public prompt-management routes, database tables, or prompt UI in this phase.
