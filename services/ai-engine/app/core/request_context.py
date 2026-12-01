from contextvars import ContextVar, Token
from dataclasses import dataclass


@dataclass(frozen=True)
class AIRequestContext:
    request_id: str
    execution_id: str | None = None
    user_id: str | None = None
    project_id: str | None = None
    conversation_id: str | None = None


_request_context: ContextVar[AIRequestContext | None] = ContextVar(
    "ai_request_context", default=None
)


def set_request_context(context: AIRequestContext) -> Token[AIRequestContext | None]:
    return _request_context.set(context)


def reset_request_context(token: Token[AIRequestContext | None]) -> None:
    _request_context.reset(token)


def get_request_context() -> AIRequestContext | None:
    return _request_context.get()
