# System Architecture

```mermaid
flowchart TD
    U[User] --> UI[Angular Frontend]
    UI --> API[Node.js API]
    API --> ORCH[AI Orchestrator]
    ORCH --> LLM[LLM Gateway]
    ORCH --> MEM[Memory]
    ORCH --> RAG[RAG/Knowledge]
    LLM --> P1[OpenAI / Gemini / Local]
    MEM --> PG[(PostgreSQL)]
    MEM --> REDIS[(Redis)]
    RAG --> PG
```

## Architectural summary

The Angular app stays presentation-focused and does not talk to providers or AI-specific infrastructure directly. The Node.js API is the primary access point for application requests. The Python AI Engine owns AI and ML-specific processing, while PostgreSQL and Redis handle storage and coordination.

## Boundaries

- UI boundary: app shell, routing, and presentation logic
- API boundary: validation, auth hooks, request correlation, service orchestration
- AI boundary: model loading, embeddings, LLM calls, and inference
- Data boundary: persistent relational data and caching
- Security boundary: provider secrets and tool permissions remain off the frontend
