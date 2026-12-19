from __future__ import annotations

import hashlib
import io
from pathlib import Path
from typing import Any

from agritalk_ml.data.acquisition import huggingface


class FakeResponse:
    def __init__(self, payload: bytes, status: int) -> None:
        self.payload = io.BytesIO(payload)
        self.status = status

    def __enter__(self) -> FakeResponse:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def read(self, size: int = -1) -> bytes:
        return self.payload.read(size)


def test_download_resumes_a_short_http_response(tmp_path: Path, monkeypatch: Any) -> None:
    requests: list[str | None] = []

    def open_url(request: Any, timeout: int) -> FakeResponse:
        requests.append(request.get_header("Range"))
        return FakeResponse(b"abc", 200) if len(requests) == 1 else FakeResponse(b"def", 206)

    monkeypatch.setattr(huggingface.urllib.request, "urlopen", open_url)
    destination = tmp_path / "shard.parquet"
    digest, size = huggingface._download(
        "https://example.org/shard.parquet",
        destination,
        {"User-Agent": "test"},
        expected_size=6,
        expected_sha256=hashlib.sha256(b"abcdef").hexdigest(),
    )

    assert destination.read_bytes() == b"abcdef"
    assert size == 6
    assert digest == hashlib.sha256(b"abcdef").hexdigest()
    assert requests == [None, "bytes=3-"]


def test_raw_acquisition_is_revision_pinned_and_excludes_augmentation(
    tmp_path: Path, monkeypatch: Any
) -> None:
    revision = huggingface.RAW_DATA_REVISION
    responses = [
        [
            {"path": "raw/train-00000-of-00001.parquet", "size": 3, "oid": "raw-oid"},
            {"path": "augmented/train-00000-of-00001.parquet", "size": 9},
        ],
    ]
    monkeypatch.setattr(huggingface, "ML_ROOT", tmp_path)
    requested_tree_urls: list[str] = []

    def fetch_tree(url: str, headers: dict[str, str]) -> Any:
        requested_tree_urls.append(url)
        return responses.pop(0)

    monkeypatch.setattr(huggingface, "_fetch_json", fetch_tree)
    downloads: list[tuple[str, int | None, str | None]] = []

    def fake_download(
        url: str,
        destination: Path,
        headers: dict[str, str],
        *,
        expected_size: int | None = None,
        expected_sha256: str | None = None,
    ) -> tuple[str, int]:
        downloads.append((url, expected_size, expected_sha256))
        return "f" * 64, 3

    monkeypatch.setattr(huggingface, "_download", fake_download)
    inventory = huggingface.download_ccmt_raw_mirror()

    assert len(inventory["files"]) == 1
    assert inventory["dataset_revision"] == revision
    assert requested_tree_urls == [
        f"{huggingface.API_ROOT}/{huggingface.DATASET_ID}/tree/{revision}"
        "?recursive=true&expand=false"
    ]
    assert downloads == [
        (
            f"https://huggingface.co/datasets/{huggingface.DATASET_ID}/resolve/"
            f"{revision}/raw/train-00000-of-00001.parquet",
            3,
            None,
        )
    ]
