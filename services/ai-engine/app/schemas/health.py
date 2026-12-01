from pydantic import BaseModel, Field


class HealthData(BaseModel):
    status: str
    service: str = "ai-engine"
    model_count: int | None = None


class HealthResponse(BaseModel):
    success: bool = True
    data: HealthData
    request_id: str = Field(alias="requestId")

    model_config = {"populate_by_name": True}
