# Service Boundaries

## Node.js API

Owns application flows, authentication layers, validation, request correlation, and primary HTTP entry points.

## Python AI Engine

Owns LLM provider calls, embeddings, inference, model loading, ML preprocessing, and orchestration support.

## PostgreSQL

Owns relational data such as users, conversations, messages, tasks, and memory records.

## Redis

Owns ephemeral caching, session coordination, and transient coordination state.

## Future tool layer

Will be introduced behind a permission engine and sandbox. It should not be available to the base orchestrator by default.

## Core design principle

Each component owns a clear responsibility and communicates through explicit contracts rather than ad-hoc integration.
