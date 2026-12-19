from __future__ import annotations

from enum import StrEnum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ContractModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=lambda name: "".join(
            [name.split("_")[0], *(part.title() for part in name.split("_")[1:])]
        ),
        populate_by_name=True,
        extra="forbid",
    )


class VisionCrop(StrEnum):
    CASSAVA = "cassava"
    MAIZE = "maize"
    PEPPER = "pepper"


class VisionRequestMetadata(ContractModel):
    contract_version: Literal["1"] = "1"
    request_id: UUID
    crop: VisionCrop
    image_sha256: str = Field(pattern=r"^[a-fA-F0-9]{64}$")


class InferenceStatus(StrEnum):
    PREDICTION_AVAILABLE = "prediction_available"
    EXPERIMENTAL_PREDICTION = "experimental_prediction"
    ABSTAINED = "abstained"
    UNSUPPORTED_CROP = "unsupported_crop"
    POOR_IMAGE_QUALITY = "poor_image_quality"


class ImageQualityStatus(StrEnum):
    ACCEPTABLE = "acceptable"
    UNCERTAIN = "uncertain"
    POOR = "poor"


class ModelStage(StrEnum):
    EXPERIMENTAL = "experimental"
    EVALUATED = "evaluated"
    PRODUCTION_APPROVED = "production_approved"


class ModelIdentity(ContractModel):
    model_id: str = Field(min_length=2, max_length=120)
    version: str = Field(min_length=1, max_length=80)
    stage: ModelStage


class ImageQuality(ContractModel):
    status: ImageQualityStatus
    reasons: list[str] = Field(default_factory=list, max_length=20)


class Prediction(ContractModel):
    label: str = Field(min_length=1, max_length=120)
    score: float = Field(ge=0, le=1)
    score_type: Literal["uncalibrated_model_score", "calibrated_score"]


class VisionAnalysisResponse(ContractModel):
    contract_version: Literal["1"] = "1"
    request_id: UUID
    status: InferenceStatus
    model: ModelIdentity | None
    image_quality: ImageQuality
    predictions: list[Prediction] = Field(default_factory=list, max_length=10)
    limitations: list[str] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def enforce_abstention_and_model_approval(self) -> VisionAnalysisResponse:
        if self.status in {
            InferenceStatus.PREDICTION_AVAILABLE,
            InferenceStatus.EXPERIMENTAL_PREDICTION,
        }:
            expected_stage = (
                ModelStage.PRODUCTION_APPROVED
                if self.status is InferenceStatus.PREDICTION_AVAILABLE
                else ModelStage.EXPERIMENTAL
            )
            if not self.model or self.model.stage is not expected_stage:
                raise ValueError(f"Predictions require a {expected_stage.value} model.")
            if self.image_quality.status is not ImageQualityStatus.ACCEPTABLE:
                raise ValueError("Predictions require acceptable image quality.")
            if not self.predictions:
                raise ValueError("prediction_available requires at least one prediction.")
            if self.status is InferenceStatus.EXPERIMENTAL_PREDICTION and not self.limitations:
                raise ValueError("Experimental predictions require an explicit limitation.")
        else:
            if self.predictions:
                raise ValueError("Abstention and unsupported statuses cannot include predictions.")
            if not self.limitations:
                raise ValueError("Non-prediction outcomes must explain their limitation.")
        if (
            self.status is InferenceStatus.POOR_IMAGE_QUALITY
            and self.image_quality.status is not ImageQualityStatus.POOR
        ):
            raise ValueError("poor_image_quality status requires poor quality metadata.")
        return self


class VisionErrorCode(StrEnum):
    UNAUTHORIZED = "unauthorized"
    INVALID_REQUEST = "invalid_request"
    UNSUPPORTED_MEDIA_TYPE = "unsupported_media_type"
    IMAGE_TOO_LARGE = "image_too_large"
    IMAGE_INTEGRITY_FAILED = "image_integrity_failed"
    MODEL_UNAVAILABLE = "model_unavailable"
    INFERENCE_FAILED = "inference_failed"
    RATE_LIMITED = "rate_limited"


class VisionErrorResponse(ContractModel):
    contract_version: Literal["1"] = "1"
    request_id: UUID | None = None
    error: VisionErrorCode
