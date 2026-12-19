from __future__ import annotations

import hashlib
import json
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from agritalk_ml.inference.service import app_from_environment, create_app

ML_ROOT = Path(__file__).parents[2]
MODEL_ROOT = ML_ROOT / "models/crop-baselines"
SPLITS_ROOT = ML_ROOT / "data/splits/hf-crop-baselines"
SERVICE_TOKEN = "integration-service-token-that-is-at-least-32-characters"


@pytest.mark.parametrize("crop", ["cassava", "maize", "pepper"])
def test_real_checkpoint_predicts_from_locked_test_image_with_experimental_warning(
    crop: str,
) -> None:
    split = json.loads((SPLITS_ROOT / f"{crop}.json").read_text(encoding="utf-8"))
    row = next(item for item in split["rows"] if item["split"] == "test")
    image_path = ML_ROOT / row["path"]
    content = image_path.read_bytes()
    request_id = str(uuid4())
    app = create_app(model_root=MODEL_ROOT, service_token=SERVICE_TOKEN)

    with TestClient(app) as client:
        response = client.post(
            "/v1/vision/analyze",
            content=content,
            headers={
                "authorization": f"Bearer {SERVICE_TOKEN}",
                "content-type": "image/jpeg",
                "x-crop": crop,
                "x-image-sha256": hashlib.sha256(content).hexdigest(),
                "x-request-id": request_id,
            },
        )

    assert response.status_code == 200, response.text
    result = response.json()
    assert result["requestId"] == request_id
    assert result["status"] == "experimental_prediction"
    assert result["model"] == {
        "modelId": f"agritalk-{crop}-mobilenet-v3-small",
        "version": "0.1.0",
        "stage": "experimental",
    }
    assert 1 <= len(result["predictions"]) <= 3
    assert all(
        prediction["scoreType"] == "uncalibrated_model_score"
        for prediction in result["predictions"]
    )
    assert any("not a diagnosis" in item for item in result["limitations"])
    if crop == "pepper":
        assert any("no healthy class" in item for item in result["limitations"])


def test_default_service_root_loads_packaged_checkpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AGRITALK_MODEL_ROOT", raising=False)
    monkeypatch.setenv("AGRITALK_ML_SERVICE_TOKEN", SERVICE_TOKEN)
    split = json.loads((SPLITS_ROOT / "cassava.json").read_text(encoding="utf-8"))
    row = next(item for item in split["rows"] if item["split"] == "test")
    content = (ML_ROOT / row["path"]).read_bytes()

    with TestClient(app_from_environment()) as client:
        response = client.post(
            "/v1/vision/analyze",
            content=content,
            headers={
                "authorization": f"Bearer {SERVICE_TOKEN}",
                "content-type": "image/jpeg",
                "x-crop": "cassava",
                "x-image-sha256": hashlib.sha256(content).hexdigest(),
                "x-request-id": str(uuid4()),
            },
        )

    assert response.status_code == 200, response.text
    assert response.json()["status"] == "experimental_prediction"
