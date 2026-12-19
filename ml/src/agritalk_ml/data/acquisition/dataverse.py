from __future__ import annotations

import argparse
import hashlib
import http.client
import json
import os
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

HARVARD_API = "https://dataverse.harvard.edu/api"
DATASETS = {
    "makerere-cassava": "doi:10.7910/DVN/T4RB0B",
    "makerere-maize": "doi:10.7910/DVN/LPGHKK",
}
PROJECT_ROOT = Path(__file__).resolve().parents[5]
ML_ROOT = PROJECT_ROOT / "ml"


def inventory_from_api_response(doi: str, payload: dict[str, Any]) -> dict[str, Any]:
    data = payload.get("data")
    if not isinstance(data, dict):
        raise ValueError("Dataverse response is missing its data object.")
    version = data.get("latestVersion")
    if not isinstance(version, dict):
        raise ValueError("Dataverse response is missing latestVersion.")
    license_data = version.get("license") or {}
    files = []
    for wrapped in version.get("files", []):
        file_data = wrapped.get("dataFile") or {}
        files.append(
            {
                "file_id": file_data.get("id"),
                "filename": file_data.get("filename"),
                "size_bytes": file_data.get("filesize"),
                "md5": file_data.get("md5"),
                "content_type": file_data.get("contentType"),
                "downloaded": False,
            }
        )
    if not files or any(not item["file_id"] or not item["filename"] for item in files):
        raise ValueError("Dataverse file inventory is incomplete.")
    return {
        "persistent_id": doi,
        "dataset_id": data.get("id"),
        "version": version.get("versionNumber"),
        "release_time": version.get("releaseTime"),
        "license": license_data,
        "files": files,
    }


def fetch_json(url: str) -> dict[str, Any]:
    request = urllib.request.Request(
        url,
        headers={"Accept": "application/json", "User-Agent": "AgriTalk-ML-Acquisition/0.1"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        value = json.load(response)
    if not isinstance(value, dict):
        raise ValueError("Expected a JSON object from Dataverse.")
    return value


def download_file(
    file_id: int,
    destination: Path,
    expected_md5: str,
    expected_size: int,
) -> str:
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.is_file() and destination.stat().st_size == expected_size:
        if _md5(destination) == expected_md5:
            return _sha256(destination)
        destination.unlink()

    partial = destination.with_name(f".{destination.name}.partial")
    if partial.exists() and partial.stat().st_size > expected_size:
        partial.unlink()
    with partial.open("ab") as output:
        attempts = 0
        while output.tell() < expected_size:
            offset = output.tell()
            headers = {"User-Agent": "AgriTalk-ML-Acquisition/0.1"}
            if offset:
                headers["Range"] = f"bytes={offset}-"
            request = urllib.request.Request(
                f"{HARVARD_API}/access/datafile/{file_id}",
                headers=headers,
            )
            try:
                with urllib.request.urlopen(request, timeout=1200) as response:
                    if offset and getattr(response, "status", 200) != 206:
                        output.seek(0)
                        output.truncate()
                    while block := response.read(1024 * 1024):
                        output.write(block)
                output.flush()
                if output.tell() == offset:
                    raise OSError("Dataverse download made no progress.")
            except (TimeoutError, http.client.IncompleteRead, urllib.error.URLError, OSError):
                attempts += 1
                if attempts >= 8:
                    raise
    if partial.stat().st_size != expected_size:
        raise ValueError(
            f"Downloaded {partial.stat().st_size} bytes; expected {expected_size} "
            f"for {destination.name}."
        )
    if _md5(partial) != expected_md5:
        partial.unlink()
        raise ValueError(f"Dataverse checksum mismatch for {destination.name}.")
    os.replace(partial, destination)
    return _sha256(destination)


def _md5(path: Path) -> str:
    digest = hashlib.md5(usedforsecurity=False)
    with path.open("rb") as source:
        while block := source.read(1024 * 1024):
            digest.update(block)
    return digest.hexdigest()


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        while block := source.read(1024 * 1024):
            digest.update(block)
    return digest.hexdigest()


def build_inventory(
    *,
    download_datasheets: bool = False,
    download_archives: bool = False,
) -> dict[str, Any]:
    report: dict[str, Any] = {
        "schema_version": "1",
        "retrieved_at": datetime.now(UTC).isoformat(),
        "source": "Harvard Dataverse public API",
        "datasets": {},
    }
    for name, doi in DATASETS.items():
        url = f"{HARVARD_API}/datasets/:persistentId/?persistentId={doi}"
        inventory = inventory_from_api_response(doi, fetch_json(url))
        selected = [
            item
            for item in inventory["files"]
            if (download_datasheets and str(item["filename"]).lower().endswith(".pdf"))
            or (download_archives and str(item["filename"]).lower().endswith(".rar"))
        ]

        def fetch(
            item: dict[str, Any],
            dataset_name: str = name,
        ) -> tuple[dict[str, Any], str, str]:
            filename = str(item["filename"])
            target = ML_ROOT / "data/raw" / dataset_name / "source" / filename
            sha256 = download_file(
                int(item["file_id"]),
                target,
                str(item["md5"]),
                int(item["size_bytes"]),
            )
            return item, sha256, str(target.relative_to(ML_ROOT))

        with ThreadPoolExecutor(max_workers=2) as executor:
            for item, sha256, local_path in executor.map(fetch, selected):
                item["sha256"] = sha256
                item["local_path"] = local_path
                item["downloaded"] = True
        report["datasets"][name] = inventory
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Inventory Makerere files in Harvard Dataverse.")
    parser.add_argument("--download-datasheets", action="store_true")
    parser.add_argument("--download-archives", action="store_true")
    args = parser.parse_args()
    report = build_inventory(
        download_datasheets=args.download_datasheets,
        download_archives=args.download_archives,
    )
    destination = ML_ROOT / "reports/dataset-acquisition-inventory.json"
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(f"Wrote source inventory: {destination.relative_to(ML_ROOT)}")


if __name__ == "__main__":
    main()
