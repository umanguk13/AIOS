# AI Architecture

## Layered design

The AI architecture is intentionally layered so the system can evolve from a basic LLM gateway to a multi-provider orchestration stack.

```mermaid
flowchart LR
    A[User Request] --> B[Orchestrator]
    B --> C[Memory Retrieval]
    B --> D[Knowledge / RAG]
    B --> E[LLM Router]
    E --> F[Provider A]
    E --> G[Provider B]
    B --> H[Response Validation]
```

## Responsibilities

- Orchestrator: coordinates request analysis, context, memory, retrieval, and response validation
- LLM router: selects provider/model based on deterministic rules
- Memory: persists long-term facts and project-relevant context
- RAG: retrieves semantic context for grounded responses
- Providers: isolate OpenAI, Gemini, or local model-specific logic

The provider-neutral LLM foundation now lives in the Node service under `services/api/src/services/llm`. It currently registers only an in-memory deterministic test provider; real providers begin in PROMPT-013R.

## Design constraints

- Models are behind interfaces.
- Application code must never couple directly to SDK-specific response types.
- Future ML and agent capabilities fit into this layer without reworking the entire stack.
