# Clarification Lifecycle (PROMPT-031)

## Boundary

Clarification extends the authenticated `POST /api/v1/ai/orchestrate` conversation flow.
It is not an agent runtime or an approval mechanism. The endpoint still produces
conversation messages only. No neural, embedding, tool, computer, financial, or
file action is executed because clarification was answered. Task understanding
remains advisory; the existing deterministic capability policy remains authoritative.
PROMPT-027R is parked. No retrieval, RAG, pgvector, or schema work is included.

## Behavior

| Understanding result | Behavior |
|---|---|
| Clear request | Existing bounded conversational generation and persistence. |
| One or several questions | Persist the user message and a distinct clarification assistant message; do not run chat generation or load optional memory. |
| Unavailable context | Ask for the referent and a complete revised request; do not search other conversations or invent context. Users must supply relevant non-secret content when necessary. |
| Unknown intent | Ask the user to restate the intended task. |
| Provider failure, timeout, or invalid structured output | Preserve explicit warning codes and persist safe clarification questions instead of generating an assumed answer. An orchestration deadline or cancellation still terminates the request. |
| Sensitive request | Clarify the action and target, explicitly state that an answer is not authorization. There is no public action execution/approval mechanism in this chat endpoint. Any future execution boundary must independently authorize and approve actions. |

Questions are bounded and checked for secret-seeking wording. The trusted provider
instruction forbids soliciting secrets. Fixed UI/backend notices tell users not
to include passwords, API keys, tokens, or other secrets. Answers remain untrusted
user messages and cannot become system prompts or trusted capability hints.

## API and persistence

Request:

```json
{
  "conversationId": "owned-conversation-uuid",
  "content": "Explain Python functions in Markdown.",
  "clarificationId": "idempotency-key-of-question-turn"
}
```

`clarificationId` is optional, uses the existing bounded safe-key syntax, and
references the question turn's idempotency key, not a user-selected context or
authorization token. `Idempotency-Key` identifies the new answer turn; retries
reuse that answer key and identical content/reference. Unknown request fields,
client identity, routing controls, and provider/model controls remain rejected.

The response retains the PROMPT-030 shape. A question turn's assistant message
has server-owned metadata:

```json
{
  "inReplyToMessageId": "original-user-message-uuid",
  "clarification": {
    "schemaVersion": "1.0",
    "id": "idempotency-key-of-question-turn",
    "questions": ["Which programming language should the example use?"],
    "expiresAt": "2026-10-25T13:00:00.000Z"
  }
}
```

An answer user message stores only `clarificationReplyTo` plus the existing
internal content hash. The original request, answers, and questions are already
messages; no duplicate conversation snapshot, mutable pending flag, understanding
result, separate table, or migration is needed. Existing JSONB **message metadata**
is reused, not JSONB vector storage. Conversation metadata supplied by users is
not a source of trusted pending state.

Pending status is derived from the current message sequence. A new answer cannot
silently omit its clarification reference and fall back to ordinary generation;
both the service and write transaction reject unlinked input while clarification
is pending or an answer is incomplete. This also protects the legacy message
endpoint, which does not accept continuation fields. The UI offers a new
conversation to abandon/restart without guessing about the old one.
Historical questions remain visible, but only the latest assistant question is
offered as pending.

## Validation and concurrency

1. Authenticate and load the owned current conversation, including existing project ownership checks.
2. For continuation, load the referenced user/assistant pair only within that conversation.
3. Require valid question metadata and exact assistant-to-user linkage.
4. For a new answer require that the referenced question is current and unexpired.
   Questions expire 30 minutes after creation. Same-key retries of an already
   completed pair can replay after expiry; failed/incomplete answers still require
   unexpired pending context.
5. Recheck inside the existing conversation-service queue before writing.
6. In the short database write transaction, lock the owner-scoped conversation
   row and compare the latest message with the expected question. Recheck expiry
   before accepting the answer. A second distinct answer cannot consume the same
   pending question. Question persistence similarly requires its user message to
   remain current. Owner and active status are checked on message writes.
7. Message writes use strictly increasing per-conversation `createdAt` values
   while holding the row lock, preventing same-millisecond UUID ordering from
   making adjacent question/answer turns inconsistent with history pagination.

The existing unique conversation/request-key/role constraint and winner recovery
remain authoritative for idempotent pairs. Reusing a key with a different answer
**or clarification reference** is a conflict. Across processes, duplicate provider
calls for the *same* key remain possible under the pre-existing convention;
exactly-once generation is not claimed. Database locks cover short writes only,
never provider calls.

Missing, expired, superseded, cyclic, malformed, or excessively long context
returns the standard sanitized error envelope asking the user to start again
and restate the complete request. Up to five linked clarification turns are
reconstructed. Reconstruction plus the answer must fit half the configured
conversation character budget; required context must also fit normal prompt and
token budgets or fail explicitly rather than being silently dropped.

## Continuation and safety

Users answer all questions together through the existing composer, preferably
with a complete revised request rather than an isolated slot value. Understanding
analyzes that revised request; the optional understanding provider also receives
the authorized linked requests/questions as explicitly untrusted reference data.
Evidence rules still require extracted values to occur in the current answer,
not guessed values from missing material. Deterministic understanding remains
lightweight and is not a general multi-turn slot-filling model.

Chat generation receives the linked original requests/questions and current answer
in a required **user-role** message. A fixed trusted system instruction states
that this is conversation only, not action execution or authorization; unlike
optional memory it is included in the required prompt budget. If further questions
remain, another question turn is persisted with a link to the previous one.

Understanding and continuation reads observe the orchestration deadline and abort
signal. Pre-aborted callers terminate before new writes. Database cancellation
remains best-effort. A provider failure can leave a persisted user message without
an assistant, as before; the same answer key can retry without duplicating it.
No private prompt, answer, provider output, or secret is added to logs.

## Angular

The existing conversations page, previously a placeholder, now uses the existing
conversation and orchestrator API services. It lists/selects owned conversations,
loads bounded history with older-message pagination, creates fresh threads, and
submits through the existing orchestration endpoint. Authentication is unchanged;
no development identity is invented or injected by the UI.

Question cards render an ordered list with a distinct heading and secret/approval
notices. Plain Angular interpolation escapes untrusted text; HTML is not rendered.
The same editable composer handles ordinary messages and clarification answers.
Loading disables duplicate sends and thread switching. Inline errors preserve
draft/context; retry reuses the captured request and idempotency key. Cancellation
unsubscribes the request and warns that persistence may already have completed.
Starting fresh creates a new conversation. Layout wraps on desktop/mobile.

Pending questions survive history reload. Unsaved drafts and retry keys remain
in component memory only; after navigation/reload of an interrupted turn, start
fresh if no consistent pending question can be recovered. Production authentication
still requires the repository's existing injected identity provider; this milestone
does not add a login flow or bypass the default-deny boundary.

## Validation

Deterministic API fixtures cover lifecycle, ownership, idempotency, malformed or
expired context, provider errors, injection-like answers, sensitive requests, and
existing orchestration behavior. Repository tests verify transaction ordering,
owner locks, stale/expired guards, and monotonic timestamps without a live database.
Angular tests cover template compilation and component interactions. Browser
checks use mocked API envelopes rather than external providers. Optional live
PostgreSQL integration remains separately gated by `RUN_DB_INTEGRATION=true`.

The shared package now exports a runtime metadata validator. API dev, build, and
test lifecycle scripts build it first. When using a direct Node/tsx test runner,
run `npm --workspace @aios/shared-types run build` first and use the API workspace
as the working directory (the existing prompt loader resolves paths there).
