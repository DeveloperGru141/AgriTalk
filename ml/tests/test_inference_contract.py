from __future__ import annotations

from uuid import UUID

import pytest
from pydantic import ValidationError

from agritalk_ml.contracts.vision_v1 import (
    ImageQualityStatus,
    InferenceStatus,
    ModelStage,
    VisionAnalysisResponse,
    VisionCrop,
    VisionErrorCode,
    VisionErrorResponse,
    VisionRequestMetadata,
)

REQUEST_ID = UUID("b5a8732e-64b4-4e32-9e48-04028cae20f2")


def test_request_metadata_recognizes_the_three_prototype_crops_and_validates_hash() -> None:
    assert {crop.value for crop in VisionCrop} == {
        "cassava",
        "maize",
        "pepper",
    }
    request = VisionRequestMetadata.model_validate(
        {
            "contractVersion": "1",
            "requestId": str(REQUEST_ID),
            "crop": "cassava",
            "imageSha256": "a" * 64,
        }
    )
    assert request.request_id == REQUEST_ID
    for crop in VisionCrop:
        assert (
            VisionRequestMetadata.model_validate(
                {
                    "contractVersion": "1",
                    "requestId": str(REQUEST_ID),
                    "crop": crop.value,
                    "imageSha256": "a" * 64,
                }
            ).crop
            is crop
        )
    with pytest.raises(ValidationError):
        VisionRequestMetadata.model_validate(
            {
                "contractVersion": "1",
                "requestId": str(REQUEST_ID),
                "crop": "maize",
                "imageSha256": "bad",
            }
        )


def test_predictions_require_production_approved_model_and_acceptable_quality() -> None:
    response = VisionAnalysisResponse.model_validate(
        {
            "contractVersion": "1",
            "requestId": str(REQUEST_ID),
            "status": "prediction_available",
            "model": {
                "modelId": "cassava-leaf-model",
                "version": "0.1.0",
                "stage": "production_approved",
            },
            "imageQuality": {"status": "acceptable", "reasons": []},
            "predictions": [
                {
                    "label": "cassava_mosaic_disease",
                    "score": 0.7,
                    "scoreType": "uncalibrated_model_score",
                }
            ],
            "limitations": [],
        }
    )
    assert response.status is InferenceStatus.PREDICTION_AVAILABLE
    assert response.model and response.model.stage is ModelStage.PRODUCTION_APPROVED

    invalid = response.model_dump(by_alias=True)
    invalid["model"]["stage"] = "evaluated"
    with pytest.raises(ValidationError):
        VisionAnalysisResponse.model_validate(invalid)
    invalid = response.model_dump(by_alias=True)
    invalid["imageQuality"]["status"] = "uncertain"
    with pytest.raises(ValidationError):
        VisionAnalysisResponse.model_validate(invalid)


def test_experimental_model_results_must_be_flagged_with_limitations() -> None:
    result = VisionAnalysisResponse.model_validate(
        {
            "contractVersion": "1",
            "requestId": str(REQUEST_ID),
            "status": "experimental_prediction",
            "model": {
                "modelId": "agritalk-pepper-mobilenet-v3-small",
                "version": "0.1.0",
                "stage": "experimental",
            },
            "imageQuality": {"status": "acceptable", "reasons": ["focus_not_assessed"]},
            "predictions": [
                {"label": "rust", "score": 0.64, "scoreType": "uncalibrated_model_score"}
            ],
            "limitations": ["Experimental output only."],
        }
    )
    assert result.status is InferenceStatus.EXPERIMENTAL_PREDICTION
    invalid = result.model_dump(by_alias=True)
    invalid["limitations"] = []
    with pytest.raises(ValidationError):
        VisionAnalysisResponse.model_validate(invalid)


def test_abstention_requires_reason_and_never_returns_predictions() -> None:
    abstained = VisionAnalysisResponse.model_validate(
        {
            "contractVersion": "1",
            "requestId": str(REQUEST_ID),
            "status": "abstained",
            "model": {"modelId": "maize-screen", "version": "0.1.0", "stage": "evaluated"},
            "imageQuality": {"status": "uncertain", "reasons": ["low contrast"]},
            "predictions": [],
            "limitations": ["Evidence is insufficient."],
        }
    )
    assert abstained.image_quality.status is ImageQualityStatus.UNCERTAIN
    base = abstained.model_dump(by_alias=True)
    base["predictions"] = [{"label": "msv", "score": 0.8, "scoreType": "uncalibrated_model_score"}]
    with pytest.raises(ValidationError):
        VisionAnalysisResponse.model_validate(base)
    base = abstained.model_dump(by_alias=True)
    base["limitations"] = []
    with pytest.raises(ValidationError):
        VisionAnalysisResponse.model_validate(base)


def test_poor_quality_status_and_error_codes_are_explicit() -> None:
    poor = VisionAnalysisResponse.model_validate(
        {
            "contractVersion": "1",
            "requestId": str(REQUEST_ID),
            "status": "poor_image_quality",
            "model": None,
            "imageQuality": {"status": "poor", "reasons": ["blur"]},
            "predictions": [],
            "limitations": ["Retake the photo in focus."],
        }
    )
    assert poor.image_quality.status is ImageQualityStatus.POOR
    error = VisionErrorResponse.model_validate(
        {
            "contractVersion": "1",
            "requestId": str(REQUEST_ID),
            "error": "model_unavailable",
        }
    )
    assert error.error is VisionErrorCode.MODEL_UNAVAILABLE
    with pytest.raises(ValidationError):
        VisionErrorResponse.model_validate(
            {
                "contractVersion": "1",
                "requestId": str(REQUEST_ID),
                "error": "made_up_error",
            }
        )
