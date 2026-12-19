from __future__ import annotations

from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from agritalk_ml.evaluation.metrics import classification_metrics
from agritalk_ml.registry.model_metadata import ModelMetadata, ModelStage, may_serve_prediction
from agritalk_ml.training.config import TrainingConfig
from agritalk_ml.training.transfer import validate_imagefolder_splits


def test_training_config_requires_reproducible_valid_settings() -> None:
    config = TrainingConfig(
        experiment_name="cassava-baseline",
        random_seed=42,
        dataset_id="cassava-data",
        dataset_version="v1",
        model_architecture="resnet18",
        image_size=224,
        batch_size=16,
        epochs=5,
        learning_rate=0.001,
    )
    assert config.random_seed == 42
    with pytest.raises(ValidationError):
        TrainingConfig(**{**config.model_dump(), "random_seed": -1})
    with pytest.raises(ValidationError):
        TrainingConfig(**{**config.model_dump(), "learning_rate": 0})


def test_transfer_training_rejects_missing_or_misaligned_split_classes(tmp_path) -> None:
    root = tmp_path / "images"
    for split in ("train", "validation", "test"):
        for label in ("healthy", "blight"):
            folder = root / "cassava" / split / label
            folder.mkdir(parents=True)
            (folder / "sample.jpg").write_bytes(b"test")
    assert validate_imagefolder_splits(root, "cassava")["train"] == ["blight", "healthy"]
    (root / "cassava" / "test" / "blight" / "sample.jpg").unlink()
    with pytest.raises(ValueError, match="no images"):
        validate_imagefolder_splits(root, "cassava")


def test_classification_report_returns_confusion_and_per_class_metrics() -> None:
    result = classification_metrics(
        ["healthy", "healthy", "blight", "blight"],
        ["healthy", "blight", "blight", "blight"],
        ["healthy", "blight"],
    )
    assert result["confusion_matrix"] == [[1, 1], [0, 2]]
    assert result["accuracy"] == 0.75
    assert result["per_class"]["healthy"]["recall"] == 0.5
    assert result["per_class"]["blight"]["precision"] == pytest.approx(2 / 3)
    assert result["sample_count"] == 4


def test_metrics_reject_invalid_labels_and_lengths() -> None:
    with pytest.raises(ValueError, match="equal non-zero"):
        classification_metrics(["healthy"], [], ["healthy"])
    with pytest.raises(ValueError, match="missing"):
        classification_metrics(["healthy"], ["other"], ["healthy"])
    with pytest.raises(ValueError, match="unique"):
        classification_metrics(["healthy"], ["healthy"], ["healthy", "healthy"])


def model_data(**updates: object) -> dict[str, object]:
    value: dict[str, object] = {
        "model_id": "cassava-leaf-model",
        "version": "0.1.0",
        "crop": "cassava",
        "stage": "experimental",
        "dataset_ids": ["cassava-data"],
        "dataset_versions": ["v1"],
        "preprocessing_version": "rgb-v1",
    }
    value.update(updates)
    return value


def test_model_registry_requires_reports_and_approval_metadata() -> None:
    experimental = ModelMetadata.model_validate(model_data())
    assert not may_serve_prediction(experimental)
    with pytest.raises(ValidationError):
        ModelMetadata.model_validate(model_data(stage="evaluated"))
    evaluated = ModelMetadata.model_validate(
        model_data(
            stage="evaluated",
            evaluation_report_uri="reports/run-1.json",
        )
    )
    assert not may_serve_prediction(evaluated)
    with pytest.raises(ValidationError):
        ModelMetadata.model_validate(
            model_data(
                stage="production_approved",
                evaluation_report_uri="reports/run-1.json",
            )
        )
    approved = ModelMetadata.model_validate(
        model_data(
            stage="production_approved",
            evaluation_report_uri="reports/run-1.json",
            artifact_uri="artifacts/cassava/0.1.0",
            reviewer="agronomy-reviewer",
            approved_at=datetime.now(UTC),
        )
    )
    assert approved.stage is ModelStage.PRODUCTION_APPROVED
    assert may_serve_prediction(approved)
