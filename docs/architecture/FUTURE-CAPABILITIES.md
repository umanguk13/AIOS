# Future Capabilities

## Multi-modal future stack

The architecture is prepared for future support across:

- LLM reasoning
- vision and image input
- voice interaction
- neural network inference
- task planning and execution
- desktop automation
- browser automation
- code assistance and repo interaction

## Planned evolution

1. LLM routing and provider failover
2. Memory scoring and retrieval augmentation
3. Embeddings-based document search
4. Intent classification and task complexity models
5. Agent planning and task decomposition
6. Tool registry and approval engine
7. Browser, terminal, and file execution sandboxes
8. Voice and desktop automation

## Extension strategy

Each new capability should be introduced behind an interface or bounded service so that it can be inserted without rewriting the UI or the API gateway.
