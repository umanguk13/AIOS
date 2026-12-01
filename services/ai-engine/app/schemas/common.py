from typing import Any

from pydantic import BaseModel, Field


class ErrorBody(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorResponse(BaseModel):
    success: bool = False
    error: ErrorBody
    request_id: str = Field(alias="requestId")

    model_config = {"populate_by_name": True}


class SuccessResponse(BaseModel):
    success: bool = True
    data: dict[str, Any]
    request_id: str = Field(alias="requestId")

    model_config = {"populate_by_name": True}
