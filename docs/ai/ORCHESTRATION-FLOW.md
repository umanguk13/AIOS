# Orchestration Flow

The platform flow is structured as:

User -> UI -> API -> Orchestrator -> Context -> LLM Router -> LLM Provider -> Response -> Persistence

## Normalized stages

- request received
- context gathered
- memory checked
- RAG decided
- provider selected
- generation performed
- response validated
- memory candidates reviewed
- final response returned

## Non-goals for this phase

- browser automation
- shell execution
- deployment
- unrestricted filesystem access
- autonomous accounts or destructive operations
