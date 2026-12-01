# AIOS Glossary

**Document ID:** AIOS-GLOSSARY-001  
**Status:** Draft

| Term | Definition |
|---|---|
| AIOS Core | Shared provider-neutral platform capabilities intended to support AIOS Personal and separately scoped future products. |
| Agent | A versioned, bounded capability participant; the label does not itself authorize actions. |
| Approval | A trusted user decision bound to a specific action/resource/intended use; not a standing grant. |
| Capability | A validated operation and schema a component declares it can perform. A declaration is not permission. |
| Context | Information assembled for a request from authorized conversation, memory, project, or knowledge sources. |
| Embedding | Numeric representation produced by an embedding model. Stored vectors do not imply similarity retrieval is implemented. |
| Grant | Trusted, scoped, time-bounded authorization input evaluated by the authorization service. |
| Knowledge source/document/version/chunk | Logical ownership/scope boundary, ingested content identity, immutable content snapshot, and processed text segment respectively. |
| LLM gateway | Provider-neutral request, routing, execution, and normalized-response boundary in the Node API. |
| Local/cloud hybrid | A deployment mode with explicit placement and transfer rules for data and computation; this is a target, not a current repository capability. |
| Memory | User-designated retained information, distinct from conversation history, with explicit scope and lifecycle. |
| Plan | Proposed, validated task decomposition. A plan is not authorization or an execution token. |
| pgvector | PostgreSQL extension for vector data and similarity operations. It is not available in the documented current database environment. |
| Principal | Trusted identity resolved by the platform; never a caller-provided identity claim. |
| RAG | Retrieval-augmented generation; requires real retrieval and source provenance, not merely contracts or stored chunks. |
| SDD | Spec-Driven Development: approved requirements and specifications drive planning, implementation, verification, and closure. |
| Side effect | A state change or external action, including file, application, account, financial, or communication operations. |
