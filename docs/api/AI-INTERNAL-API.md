# AI Internal API

## Purpose

This internal API supports communication between the Node.js API gateway and the Python AI Engine. The browser and Angular frontend never communicate directly with the AI service.

## Endpoint

### `POST /internal/ai/health`

Returns status for the AI engine.

### `POST /internal/ai/generate`

Accepts a normalized AI request and returns a normalized AI response.

## Example payload

```json
{
  "requestId": "uuid",
  "userId": "user-123",
  "conversationId": "conversation-456",
  "input": "Explain autoencoders.",
  "context": {
    "project": "ai-platform"
  }
}
```

## Response

```json
{
  "requestId": "uuid",
  "status": "success",
  "output": "Autoencoders compress input data...",
  "metadata": {
    "provider": "mock"
  }
}
```

## Security notes

- The path is internal-only and must not be exposed publicly.
- Requests include correlation IDs.
- Provider secrets remain in the Python AI engine and are never sent to the frontend.
