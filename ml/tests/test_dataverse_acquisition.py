from __future__ import annotations

import hashlib
import io
from pathlib import Path
from typing import Any

import pytest

from agritalk_ml.data.acquisition import dataverse
from agritalk_ml.data.acquisition.dataverse import inventory_from_api_response


class FakeResponse:
    def __init__(self, payload: bytes, status: int, fail_after: int | None = None) -> None:
        self.payload = io.BytesIO(payload)
        self.status = status
        self.fail_after = fail_after
        self.reads = 0

    def __enter__(self) -> FakeResponse:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def read(self, size: int = -1) -> bytes:
        self.reads += 1
        if self.fail_after == self.reads:
            raise TimeoutError("simulated interrupted response")
        return self.payload.read(size)


def test_dataverse_inventory_captures_version_license_and_file_checksums() -> None:
    payload = {
        "data": {
            "id": 123,
            "latestVersion": {
                "versionNumber": 2,
                "releaseTime": "2022-10-05T09:50:57Z",
                "license": {"name": "CC0 1.0", "rightsIdentifier": "CC0-1.0"},
                "files": [
                    {
                        "dataFile": {
                            "id": 91,
                            "filename": "Maize_UG_Image_datasheet.pdf",
                            "filesize": 980490,
                            "md5": "abc123",
                            "contentType": "application/pdf",
                        }
                    }
                ],
            },
        },
    }
    result = inventory_from_api_response("doi:10.7910/DVN/LPGHKK", payload)
    assert result["license"]["rightsIdentifier"] == "CC0-1.0"
    assert result["files"][0]["filename"] == "Maize_UG_Image_datasheet.pdf"
    assert result["files"][0]["downloaded"] is False


def test_dataverse_inventory_rejects_missing_file_ids() -> None:
    payload = {"data": {"latestVersion": {"files": [{"dataFile": {"filename": "bad.rar"}}]}}}
    with pytest.raises(ValueError, match="incomplete"):
        inventory_from_api_response("doi:10.7910/DVN/LPGHKK", payload)


def test_dataverse_download_resumes_and_verifies_checksum(tmp_path: Path, monkeypatch: Any) -> None:
    requests: list[str | None] = []

    def open_url(request: Any, timeout: int) -> FakeResponse:
        requests.append(request.get_header("Range"))
        if len(requests) == 1:
            return FakeResponse(b"abc", 200, fail_after=2)
        return FakeResponse(b"def", 206)

    monkeypatch.setattr(dataverse.urllib.request, "urlopen", open_url)
    data = b"abcdef"
    destination = tmp_path / "archive.rar"
    sha256 = dataverse.download_file(
        123,
        destination,
        hashlib.md5(data, usedforsecurity=False).hexdigest(),
        len(data),
    )

    assert destination.read_bytes() == data
    assert sha256 == hashlib.sha256(data).hexdigest()
    assert requests == [None, "bytes=3-"]
