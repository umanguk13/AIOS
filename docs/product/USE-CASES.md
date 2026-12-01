# Use Cases

## Primary use case

A technical user wants an assistant that can understand project context, persist useful facts, reason over code and documents, and help plan and execute work under consented guardrails.

## Core scenarios

### Conversation
- Ask product, architecture, or implementation questions.
- Maintain context in a project-specific conversation thread.
- Continue a thread across sessions.

### LLM interaction
- Route requests to providers based on task type and model needs.
- Support future streaming, structured output, and reasoning modes.

### Memory
- Save preferred language, architecture choices, and project constraints.
- Recall relevant facts across sessions.
- Keep memory separate from raw chat history.

### Knowledge and RAG
- Retrieve project docs, notes, and relevant context.
- Support embeddings and vector search for semantically relevant retrieval.

### Agents and tools
- Decompose tasks and plan execution steps.
- Prepare tool execution behind permission controls.

### Neural and computer vision
- Add specialized models for intent, complexity estimation, anomaly detection, and vision tasks.

### Voice and automation
- Support future voice-enabled workflows and controlled desktop automation.

## Functional acceptance focus

The initial product must be useful to a technical user without trying to become a general-purpose autonomous worker.
