from __future__ import annotations

import hashlib
import json
import os
import tempfile
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class EvaluationSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    schema_version: Literal["1"] = "1"
    model_id: str = Field(min_length=3, max_length=120)
    version: str = Field(min_length=1, max_length=80)
    crop: Literal["cassava", "maize", "pepper"]
    architecture: str = Field(min_length=3, max_length=120)
    dataset_id: str = Field(min_length=3, max_length=120)
    dataset_version: str = Field(min_length=1, max_length=120)
    dataset_archive_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    split_manifest_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    artifact_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    preprocessing_version: str = Field(min_length=1, max_length=80)
    seed: int = Field(ge=0, le=2**32 - 1)
    evaluation_metrics: dict[str, float]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for block in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def write_evaluation_snapshot(
    *,
    artifact_path: Path,
    snapshot_path: Path,
    model_id: str,
    version: str,
    crop: Literal["cassava", "maize", "pepper"],
    architecture: str,
    dataset_id: str,
    dataset_version: str,
    dataset_archive_sha256: str,
    split_manifest_sha256: str,
    preprocessing_version: str,
    seed: int,
    evaluation_metrics: dict[str, float],
) -> EvaluationSnapshot:
    if not artifact_path.is_file():
        raise FileNotFoundError("Model artifact does not exist.")
    snapshot = EvaluationSnapshot(
        model_id=model_id,
        version=version,
        crop=crop,
        architecture=architecture,
        dataset_id=dataset_id,
        dataset_version=dataset_version,
        dataset_archive_sha256=dataset_archive_sha256,
        split_manifest_sha256=split_manifest_sha256,
        artifact_sha256=sha256_file(artifact_path),
        preprocessing_version=preprocessing_version,
        seed=seed,
        evaluation_metrics=evaluation_metrics,
    )
    _write_immutable_json(snapshot_path, snapshot.model_dump(mode="json"))
    return snapshot


def compare_snapshots(
    baseline: EvaluationSnapshot,
    candidate: EvaluationSnapshot,
    *,
    metric: str,
    direction: Literal["maximize", "minimize"],
) -> dict[str, float | str]:
    if baseline.dataset_archive_sha256 != candidate.dataset_archive_sha256:
        raise ValueError("Snapshots must use the same dataset archive to compare tuning runs.")
    if baseline.split_manifest_sha256 != candidate.split_manifest_sha256:
        raise ValueError("Snapshots must use the same locked split to compare tuning runs.")
    if metric not in baseline.evaluation_metrics or metric not in candidate.evaluation_metrics:
        raise ValueError(f"Metric '{metric}' is missing from a snapshot.")
    baseline_value = baseline.evaluation_metrics[metric]
    candidate_value = candidate.evaluation_metrics[metric]
    delta = candidate_value - baseline_value
    winner = "candidate" if (delta > 0 if direction == "maximize" else delta < 0) else "baseline"
    return {
        "metric": metric,
        "baseline": baseline_value,
        "candidate": candidate_value,
        "delta": delta,
        "winner": winner,
    }


def _write_immutable_json(path: Path, value: dict[str, object]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(value, sort_keys=True, indent=2, allow_nan=False) + "\n"
    if path.exists():
        if path.read_text(encoding="utf-8") == payload:
            return
        raise FileExistsError("Snapshot paths are immutable; choose a new versioned path.")
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as file:
        temporary_path = Path(file.name)
        file.write(payload)
        file.flush()
        os.fsync(file.fileno())
    try:
        temporary_path.replace(path)
    except BaseException:
        temporary_path.unlink(missing_ok=True)
        raise
