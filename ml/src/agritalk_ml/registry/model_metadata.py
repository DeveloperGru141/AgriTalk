from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ModelStage(StrEnum):
    EXPERIMENTAL = "experimental"
    EVALUATED = "evaluated"
    PRODUCTION_APPROVED = "production_approved"


class ModelMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    model_id: str = Field(min_length=3, max_length=120)
    version: str = Field(min_length=1, max_length=80)
    crop: str = Field(pattern=r"^(cassava|maize|pepper)$")
    stage: ModelStage
    dataset_ids: list[str] = Field(min_length=1)
    dataset_versions: list[str] = Field(min_length=1)
    preprocessing_version: str = Field(min_length=1, max_length=80)
    artifact_uri: str | None = Field(default=None, max_length=2048)
    evaluation_report_uri: str | None = Field(default=None, max_length=2048)
    reviewer: str | None = Field(default=None, max_length=200)
    approved_at: datetime | None = None

    @model_validator(mode="after")
    def approval_requires_evidence(self) -> Self:
        if (
            self.stage in {ModelStage.EVALUATED, ModelStage.PRODUCTION_APPROVED}
            and not self.evaluation_report_uri
        ):
            raise ValueError("Evaluated models require an evaluation report URI.")
        if self.stage is ModelStage.PRODUCTION_APPROVED:
            if not self.artifact_uri or not self.reviewer or not self.approved_at:
                raise ValueError(
                    "Production approval requires artifact, reviewer, and approval timestamp."
                )
        return self


def may_serve_prediction(metadata: ModelMetadata) -> bool:
    return metadata.stage is ModelStage.PRODUCTION_APPROVED
