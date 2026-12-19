from pathlib import Path

import pytest
from pydantic import ValidationError

from agritalk_ml.registry.snapshots import (
    compare_snapshots,
    sha256_file,
    write_evaluation_snapshot,
)


def write_snapshot(tmp_path: Path, *, name: str, f1: float = 0.7, split_hash: str = "b" * 64):
    artifact = tmp_path / f"{name}.bin"
    artifact.write_bytes(f"model {name}".encode())
    return write_evaluation_snapshot(
        artifact_path=artifact,
        snapshot_path=tmp_path / f"{name}.json",
        model_id="maize-experimental",
        version=name,
        crop="maize",
        architecture="small-cnn",
        dataset_id="maize-external",
        dataset_version="v1",
        dataset_archive_sha256="a" * 64,
        split_manifest_sha256=split_hash,
        preprocessing_version="rgb-224-v1",
        seed=42,
        evaluation_metrics={"macro_f1": f1, "accuracy": f1},
    )


def test_snapshot_records_artifact_dataset_split_and_metrics(tmp_path: Path) -> None:
    snapshot = write_snapshot(tmp_path, name="v1")
    assert snapshot.artifact_sha256 == sha256_file(tmp_path / "v1.bin")
    assert snapshot.split_manifest_sha256 == "b" * 64
    assert snapshot.evaluation_metrics["macro_f1"] == 0.7
    assert (tmp_path / "v1.json").exists()


def test_snapshot_is_immutable_and_requires_artifact(tmp_path: Path) -> None:
    write_snapshot(tmp_path, name="v1")
    with pytest.raises(FileExistsError, match="immutable"):
        write_evaluation_snapshot(
            artifact_path=tmp_path / "v1.bin",
            snapshot_path=tmp_path / "v1.json",
            model_id="maize-experimental",
            version="v1",
            crop="maize",
            architecture="small-cnn",
            dataset_id="maize-external",
            dataset_version="v1",
            dataset_archive_sha256="a" * 64,
            split_manifest_sha256="b" * 64,
            preprocessing_version="rgb-224-v1",
            seed=43,
            evaluation_metrics={"macro_f1": 0.72},
        )
    with pytest.raises(FileNotFoundError, match="artifact"):
        write_evaluation_snapshot(
            artifact_path=tmp_path / "missing.bin",
            snapshot_path=tmp_path / "new.json",
            model_id="maize-experimental",
            version="v2",
            crop="maize",
            architecture="small-cnn",
            dataset_id="maize-external",
            dataset_version="v1",
            dataset_archive_sha256="a" * 64,
            split_manifest_sha256="b" * 64,
            preprocessing_version="rgb-224-v1",
            seed=42,
            evaluation_metrics={"macro_f1": 0.72},
        )


def test_comparison_requires_same_locked_data_and_split(tmp_path: Path) -> None:
    baseline = write_snapshot(tmp_path, name="v1", f1=0.7)
    candidate = write_snapshot(tmp_path, name="v2", f1=0.75)
    assert compare_snapshots(baseline, candidate, metric="macro_f1", direction="maximize") == {
        "metric": "macro_f1",
        "baseline": 0.7,
        "candidate": 0.75,
        "delta": pytest.approx(0.05),
        "winner": "candidate",
    }
    other_split = write_snapshot(tmp_path, name="v3", split_hash="c" * 64)
    with pytest.raises(ValueError, match="same locked split"):
        compare_snapshots(baseline, other_split, metric="macro_f1", direction="maximize")
    with pytest.raises(ValueError, match="missing"):
        compare_snapshots(baseline, candidate, metric="precision", direction="maximize")


def test_snapshot_rejects_malformed_hashes(tmp_path: Path) -> None:
    artifact = tmp_path / "model.bin"
    artifact.write_bytes(b"artifact")
    with pytest.raises(ValidationError):
        write_evaluation_snapshot(
            artifact_path=artifact,
            snapshot_path=tmp_path / "bad.json",
            model_id="maize-experimental",
            version="v1",
            crop="maize",
            architecture="small-cnn",
            dataset_id="maize-external",
            dataset_version="v1",
            dataset_archive_sha256="bad",
            split_manifest_sha256="b" * 64,
            preprocessing_version="rgb-224-v1",
            seed=42,
            evaluation_metrics={"macro_f1": 0.2},
        )
