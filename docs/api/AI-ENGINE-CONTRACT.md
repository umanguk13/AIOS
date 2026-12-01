# Node.js to Python AI Engine Contract

The internal service boundary is HTTP from Node.js to the Python AI Engine. The Python service accepts request correlation and optional application context without taking ownership of application persistence.

Future operation requests should follow this shape:

```json
{
  "requestId": "request-id",
  "userId": null,
  "projectId": null,
  "conversationId": null,
  "operation": "future-operation",
  "input": {},
  "metadata": {}
}
```

Responses should include the request ID, operation result, model/version metadata when applicable, latency, actual device, and safe error codes. No LLM provider, RAG, agent, or production inference operation is implemented by PROMPT-009R.
