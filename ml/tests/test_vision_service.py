from __future__ import annotations

import hashlib
from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image

from agritalk_ml.inference.service import create_app

SERVICE_TOKEN = "test-service-token-that-is-at-least-32-characters"
REQUEST_ID = "b5a8732e-64b4-4e32-9e48-04028cae20f2"


def png_bytes(size: tuple[int, int] = (256, 256)) -> bytes:
    image = Image.new("RGB", size, color=(50, 90, 130))
    output = BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def headers(image: bytes, crop: str = "cassava") -> dict[str, str]:
    return {
        "authorization": f"Bearer {SERVICE_TOKEN}",
        "content-type": "image/png",
        "x-crop": crop,
        "x-image-sha256": hashlib.sha256(image).hexdigest(),
        "x-request-id": REQUEST_ID,
    }


def test_service_authenticates_and_checks_hash_before_model_access(tmp_path) -> None:
    client = TestClient(create_app(model_root=tmp_path, service_token=SERVICE_TOKEN))
    body = png_bytes()
    unauthorized = client.post(
        "/v1/vision/analyze",
        content=body,
        headers={**headers(body), "authorization": "Bearer wrong"},
    )
    assert unauthorized.status_code == 401
    assert unauthorized.json()["error"] == "unauthorized"

    corrupted = client.post(
        "/v1/vision/analyze", content=body, headers={**headers(body), "x-image-sha256": "0" * 64}
    )
    assert corrupted.status_code == 422
    assert corrupted.json()["error"] == "image_integrity_failed"


def test_service_rejects_bad_media_and_returns_explicit_resolution_abstention(tmp_path) -> None:
    client = TestClient(create_app(model_root=tmp_path, service_token=SERVICE_TOKEN))
    body = png_bytes((100, 100))
    poor = client.post("/v1/vision/analyze", content=body, headers=headers(body))
    assert poor.status_code == 200
    assert poor.json()["status"] == "poor_image_quality"
    assert poor.json()["predictions"] == []

    bad_type = client.post(
        "/v1/vision/analyze", content=body, headers={**headers(body), "content-type": "image/gif"}
    )
    assert bad_type.status_code == 415


def test_service_rejects_weak_service_token(tmp_path) -> None:
    try:
        create_app(model_root=tmp_path, service_token="weak")
    except ValueError as error:
        assert "32 characters" in str(error)
    else:
        raise AssertionError("Weak service token was accepted.")
