from __future__ import annotations

import argparse
import hashlib
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[5]
ML_ROOT = PROJECT_ROOT / "ml"
DATASET_ID = "Project-AgML/crop_pest_disease_classification"
RAW_DATA_REVISION = "362ddaeb3704c7edbaec23421b484b50a4d085d6"
API_ROOT = "https://huggingface.co/api/datasets"


def download_ccmt_raw_mirror() -> dict[str, Any]:
    """Download only the raw-config Parquet files, never the augmented config."""
    headers = {"User-Agent": "AgriTalk-ML-Acquisition/0.1"}
    tree_url = f"{API_ROOT}/{DATASET_ID}/tree/{RAW_DATA_REVISION}?recursive=true&expand=false"
    tree = _fetch_json(tree_url, headers)
    files = [
        entry
        for entry in tree
        if isinstance(entry, dict)
        and str(entry.get("path", "")).startswith("raw/")
        and str(entry.get("path", "")).endswith(".parquet")
    ]
    if not files or any("augmented/" in str(file.get("path")) for file in files):
        raise ValueError("Hugging Face raw-config files could not be identified safely.")

    raw_root = ML_ROOT / "data/raw/ghana-ccmt-hf-mirror/parquet"
    inventory: dict[str, Any] = {
        "dataset_id": DATASET_ID,
        "dataset_revision": RAW_DATA_REVISION,
        "source_doi": "10.17632/bwh3zbpkpv.1",
        "source_license": "CC BY 4.0 declared on the original Mendeley record",
        "acquired_at": datetime.now(UTC).isoformat(),
        "configuration": "raw only; augmented configuration excluded",
        "files": [],
    }
    for entry in sorted(files, key=lambda item: str(item["path"])):
        relative = str(entry["path"])
        destination = raw_root / Path(relative).name
        encoded_path = urllib.parse.quote(relative, safe="/")
        url = (
            f"https://huggingface.co/datasets/{DATASET_ID}/resolve/"
            f"{RAW_DATA_REVISION}/{encoded_path}"
        )
        expected_size = entry.get("size")
        digest, size = _download(
            url,
            destination,
            headers,
            expected_size=expected_size if isinstance(expected_size, int) else None,
            expected_sha256=_sha256_from_oid(entry.get("oid")),
        )
        inventory["files"].append(
            {
                "repository_path": relative,
                "local_path": str(destination.relative_to(ML_ROOT)),
                "size_bytes": size,
                "sha256": digest,
                "git_oid": entry.get("oid"),
            }
        )

    inventory_path = ML_ROOT / "reports/ghana-ccmt-hf-raw-acquisition.json"
    inventory_path.parent.mkdir(parents=True, exist_ok=True)
    inventory_path.write_text(json.dumps(inventory, indent=2, ensure_ascii=False) + "\n")
    return inventory


def main() -> None:
    argparse.ArgumentParser(
        description="Download only the Ghana CCMT raw mirror shards."
    ).parse_args()
    inventory = download_ccmt_raw_mirror()
    print(f"Downloaded {len(inventory['files'])} raw Parquet shards; augmented data was excluded.")


def _fetch_json(url: str, headers: dict[str, str]) -> Any:
    request = urllib.request.Request(url, headers={**headers, "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def _download(
    url: str,
    destination: Path,
    headers: dict[str, str],
    *,
    expected_size: int | None = None,
    expected_sha256: str | None = None,
) -> tuple[str, int]:
    destination.parent.mkdir(parents=True, exist_ok=True)
    if (
        expected_size is not None
        and expected_sha256 is not None
        and destination.is_file()
        and destination.stat().st_size == expected_size
    ):
        existing_hash = _sha256_file(destination)
        if existing_hash == expected_sha256:
            return existing_hash, expected_size
        destination.unlink()
    temporary = destination.with_name(f".{destination.name}.partial")
    if (
        temporary.exists()
        and expected_size is not None
        and temporary.stat().st_size > expected_size
    ):
        temporary.unlink()
    with temporary.open("ab") as output:
        attempts = 0
        while expected_size is None or output.tell() < expected_size:
            current_size = output.tell()
            request_headers = headers
            if current_size:
                request_headers = {**headers, "Range": f"bytes={current_size}-"}
            ranged_request = urllib.request.Request(url, headers=request_headers)
            try:
                with urllib.request.urlopen(ranged_request, timeout=1200) as response:
                    if current_size and getattr(response, "status", 200) != 206:
                        output.seek(0)
                        output.truncate()
                        current_size = 0
                    while block := response.read(1024 * 1024):
                        output.write(block)
                output.flush()
                if expected_size is None or output.tell() >= expected_size:
                    break
                if output.tell() == current_size:
                    raise OSError("Hugging Face download made no progress.")
            except (TimeoutError, urllib.error.URLError, OSError):
                attempts += 1
                if attempts >= 8:
                    raise
        size = output.tell()
        if expected_size is not None and size != expected_size:
            raise ValueError(
                f"Downloaded {size} bytes; expected {expected_size} bytes "
                "from the pinned repository revision."
            )
        digest = _sha256_file(temporary)
        if expected_sha256 is not None and digest != expected_sha256:
            temporary.unlink(missing_ok=True)
            raise ValueError("Downloaded shard SHA-256 differs from the pinned repository object.")
        os.replace(temporary, destination)
    return digest, size


def _sha256_from_oid(oid: Any) -> str | None:
    if not isinstance(oid, str):
        return None
    digest = oid.removeprefix("sha256:")
    if len(digest) != 64 or any(character not in "0123456789abcdef" for character in digest):
        return None
    return digest


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        while block := source.read(1024 * 1024):
            digest.update(block)
    return digest.hexdigest()


if __name__ == "__main__":
    main()
