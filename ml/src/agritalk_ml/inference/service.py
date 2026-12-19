from __future__ import annotations

import hashlib
import hmac
import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any
from uuid import UUID

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from PIL import Image, UnidentifiedImageError

from agritalk_ml.contracts.vision_v1 import (
    ImageQuality,
    ImageQualityStatus,
    InferenceStatus,
    ModelIdentity,
    ModelStage,
    Prediction,
    VisionAnalysisResponse,
    VisionCrop,
    VisionErrorCode,
    VisionErrorResponse,
)

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MEDIA_TYPES = {"image/jpeg", "image/png", "image/webp"}
MODEL_IDS = {
    "cassava": "agritalk-cassava-mobilenet-v3-small",
    "maize": "agritalk-maize-mobilenet-v3-small",
    "pepper": "agritalk-pepper-mobilenet-v3-small",
}
EXPERIMENTAL_LIMITATION = (
    "Experimental prototype score only. It is not a diagnosis or treatment recommendation; "
    "confirm symptoms with a qualified local agricultural adviser."
)


class LoadedModel:
    def __init__(self, model: Any, classes: list[str], transform: Any) -> None:
        self.model = model
        self.classes = classes
        self.transform = transform


def create_app(*, model_root: Path, service_token: str) -> FastAPI:
    if len(service_token) < 32:
        raise ValueError("Vision inference service tokens must be at least 32 characters.")
    app = FastAPI(title="AgriTalk experimental vision inference", docs_url=None, redoc_url=None)

    @app.post("/v1/vision/analyze", response_model=VisionAnalysisResponse)
    async def analyze(request: Request) -> VisionAnalysisResponse | JSONResponse:
        request_id = _request_id(request.headers.get("x-request-id"))
        authorization = request.headers.get("authorization", "")
        supplied_token = authorization.removeprefix("Bearer ")
        if not hmac.compare_digest(supplied_token.encode(), service_token.encode()):
            return _error(401, request_id, VisionErrorCode.UNAUTHORIZED)

        crop_value = request.headers.get("x-crop", "")
        try:
            crop = VisionCrop(crop_value).value
        except ValueError:
            return _unsupported(request_id, crop_value)

        media_type = request.headers.get("content-type", "").split(";", 1)[0].lower()
        if media_type not in MEDIA_TYPES:
            return _error(415, request_id, VisionErrorCode.UNSUPPORTED_MEDIA_TYPE)

        body = await request.body()
        if len(body) > MAX_IMAGE_BYTES:
            return _error(413, request_id, VisionErrorCode.IMAGE_TOO_LARGE)
        if not body:
            return _error(400, request_id, VisionErrorCode.INVALID_REQUEST)

        expected_hash = request.headers.get("x-image-sha256", "")
        actual_hash = hashlib.sha256(body).hexdigest()
        if not hmac.compare_digest(actual_hash, expected_hash.lower()):
            return _error(422, request_id, VisionErrorCode.IMAGE_INTEGRITY_FAILED)

        try:
            from io import BytesIO

            with Image.open(BytesIO(body)) as image:
                image.verify()
            with Image.open(BytesIO(body)) as image:
                rgb = image.convert("RGB")
                width, height = rgb.size
        except (UnidentifiedImageError, OSError, ValueError):
            return _error(400, request_id, VisionErrorCode.INVALID_REQUEST)
        if width < 224 or height < 224:
            return VisionAnalysisResponse(
                request_id=request_id,
                status=InferenceStatus.POOR_IMAGE_QUALITY,
                model=None,
                image_quality=ImageQuality(
                    status=ImageQualityStatus.POOR,
                    reasons=["image_resolution_below_224_pixels"],
                ),
                predictions=[],
                limitations=["The image is too small for this experimental image model."],
            )

        try:
            loaded = _load_model(model_root, crop)
            tensor = loaded.transform(rgb).unsqueeze(0)
        except FileNotFoundError:
            return _error(503, request_id, VisionErrorCode.MODEL_UNAVAILABLE)
        except Exception:
            return _error(500, request_id, VisionErrorCode.INFERENCE_FAILED)

        try:
            import torch

            loaded.model.eval()
            with torch.inference_mode():
                scores = torch.softmax(loaded.model(tensor), dim=1)[0]
            order = scores.argsort(descending=True)[: min(3, len(loaded.classes))].tolist()
            predictions = [
                Prediction(
                    label=loaded.classes[index],
                    score=float(scores[index]),
                    score_type="uncalibrated_model_score",
                )
                for index in order
            ]
        except Exception:
            return _error(500, request_id, VisionErrorCode.INFERENCE_FAILED)

        limitations = [EXPERIMENTAL_LIMITATION]
        if crop == "pepper":
            limitations.append(
                "Pepper training data has no healthy class, so this model cannot assess "
                "whether a pepper plant is healthy."
            )
        return VisionAnalysisResponse(
            request_id=request_id,
            status=InferenceStatus.EXPERIMENTAL_PREDICTION,
            model=ModelIdentity(
                model_id=MODEL_IDS[crop], version="0.1.0", stage=ModelStage.EXPERIMENTAL
            ),
            image_quality=ImageQuality(
                status=ImageQualityStatus.ACCEPTABLE,
                reasons=["decoded_rgb_image_at_least_224_pixels; focus_not_assessed"],
            ),
            predictions=predictions,
            limitations=limitations,
        )

    return app


@lru_cache(maxsize=3)
def _load_model(model_root: Path, crop: str) -> LoadedModel:
    import torch
    from torch import nn
    from torchvision import models

    artifact_dir = model_root / crop / "0.1.0"
    checkpoint = artifact_dir / "best_state.pt"
    classes_path = artifact_dir / "classes.json"
    snapshot_path = artifact_dir / "snapshot.json"
    if not checkpoint.is_file() or not classes_path.is_file() or not snapshot_path.is_file():
        raise FileNotFoundError(f"No model artifact registered for {crop}.")
    snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))
    if snapshot.get("crop") != crop or snapshot.get("version") != "0.1.0":
        raise ValueError("Model snapshot does not match the requested crop/version.")
    if snapshot.get("artifact_sha256") != _sha256_file(checkpoint):
        raise ValueError("Model artifact checksum does not match its immutable snapshot.")
    classes = json.loads(classes_path.read_text(encoding="utf-8"))
    if (
        not isinstance(classes, list)
        or not classes
        or not all(isinstance(item, str) for item in classes)
    ):
        raise ValueError("Model class metadata is invalid.")
    model = models.mobilenet_v3_small(weights=None)
    model.classifier[-1] = nn.Linear(model.classifier[-1].in_features, len(classes))
    model.load_state_dict(torch.load(checkpoint, map_location="cpu", weights_only=True))
    model.cpu().eval()
    transform = models.MobileNet_V3_Small_Weights.DEFAULT.transforms()
    return LoadedModel(model, classes, transform)


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as artifact:
        for block in iter(lambda: artifact.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def _request_id(value: str | None) -> UUID:
    try:
        return UUID(value or "")
    except ValueError:
        return UUID(int=0)


def _unsupported(request_id: UUID, crop: str) -> JSONResponse:
    response = VisionAnalysisResponse(
        request_id=request_id,
        status=InferenceStatus.UNSUPPORTED_CROP,
        model=None,
        image_quality=ImageQuality(status=ImageQualityStatus.UNCERTAIN, reasons=[]),
        predictions=[],
        limitations=[f"No image model is available for crop '{crop[:40]}'."],
    )
    return JSONResponse(response.model_dump(mode="json", by_alias=True), status_code=200)


def _error(status_code: int, request_id: UUID, code: VisionErrorCode) -> JSONResponse:
    error = VisionErrorResponse(request_id=request_id, error=code)
    return JSONResponse(error.model_dump(mode="json", by_alias=True), status_code=status_code)


def app_from_environment() -> FastAPI:
    default_model_root = Path(__file__).resolve().parents[3] / "models/crop-baselines"
    model_root = Path(os.environ.get("AGRITALK_MODEL_ROOT", str(default_model_root)))
    token = os.environ.get("AGRITALK_ML_SERVICE_TOKEN", "")
    if len(token) < 32:
        raise RuntimeError("AGRITALK_ML_SERVICE_TOKEN must be at least 32 characters.")
    return create_app(model_root=model_root, service_token=token)
