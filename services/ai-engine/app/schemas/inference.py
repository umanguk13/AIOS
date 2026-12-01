from typing import Annotated, Any

from pydantic import BaseModel, Field, field_validator


class InferenceInput(BaseModel):
    numbers: list[float] = Field(min_length=1, max_length=1000)

    @field_validator("numbers")
    @classmethod
    def validate_numbers(cls, values: list[float]) -> list[float]:
        if not all(value == value and abs(value) != float("inf") for value in values):
            raise ValueError("numbers must contain finite values")
        return values


class InferenceRequest(BaseModel):
    request_id: Annotated[
        str,
        Field(
            alias="requestId",
            min_length=1,
            max_length=128,
            pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$",
        ),
    ]
    user_id: Annotated[str | None, Field(alias="userId", max_length=128)] = None
    project_id: Annotated[str | None, Field(alias="projectId", max_length=128)] = None
    conversation_id: Annotated[
        str | None, Field(alias="conversationId", max_length=128)
    ] = None
    operation: str = Field(min_length=1, max_length=64)
    input: InferenceInput
    metadata: dict[str, Any] = Field(default_factory=dict)

    model_config = {"populate_by_name": True}


class ModelInfo(BaseModel):
    name: str
    version: str


class InferenceData(BaseModel):
    operation: str
    output: dict[str, Any]
    model: ModelInfo
    latency_ms: float = Field(alias="latencyMs")
    device: str

    model_config = {"populate_by_name": True}


class InferenceResponse(BaseModel):
    success: bool = True
    data: InferenceData
    request_id: str = Field(alias="requestId")

    model_config = {"populate_by_name": True}


class NeuralModelInferenceRequest(BaseModel):
    model_id: Annotated[
        str,
        Field(
            alias="modelId",
            min_length=1,
            max_length=128,
            pattern=r"^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$",
        ),
    ]
    input: dict[str, Any]
    operation: str = Field(min_length=1, max_length=32, pattern=r"^[a-z_]+$")
    request_id: Annotated[
        str,
        Field(
            alias="requestId",
            min_length=1,
            max_length=128,
            pattern=r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$",
        ),
    ]
    execution_id: Annotated[
        str,
        Field(
            alias="executionId",
            min_length=1,
            max_length=128,
            pattern=r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$",
        ),
    ]

    model_config = {"populate_by_name": True, "extra": "forbid"}


class ModelDescriptorResponse(BaseModel):
    model_id: str = Field(alias="modelId")
    version: str
    display_name: str = Field(alias="displayName")
    model_type: str = Field(alias="modelType")
    task_type: str = Field(alias="taskType")
    framework: str
    input_schema: dict[str, Any] = Field(alias="inputSchema")
    output_schema: dict[str, Any] = Field(alias="outputSchema")
    capabilities: list[str]
    deterministic: bool
    status: str
    max_input_bytes: int = Field(alias="maxInputBytes")
    max_output_bytes: int = Field(alias="maxOutputBytes")
    timeout_ms: int = Field(alias="timeoutMs")

    model_config = {"populate_by_name": True}


class NeuralModelInferenceData(BaseModel):
    model_id: str = Field(alias="modelId")
    model_version: str = Field(alias="modelVersion")
    result: dict[str, Any]
    metadata: dict[str, Any]

    model_config = {"populate_by_name": True}


class NeuralModelInferenceResponse(BaseModel):
    success: bool = True
    data: NeuralModelInferenceData
    request_id: str = Field(alias="requestId")

    model_config = {"populate_by_name": True}


class NeuralModelDescriptorEnvelope(BaseModel):
    success: bool = True
    data: ModelDescriptorResponse
    request_id: str = Field(alias="requestId")

    model_config = {"populate_by_name": True}


class NeuralModelCatalogEnvelope(BaseModel):
    success: bool = True
    data: list[ModelDescriptorResponse]
    request_id: str = Field(alias="requestId")

    model_config = {"populate_by_name": True}
