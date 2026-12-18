from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from agritalk_ml.data.manifests import (
    AuditStatus,
    DatasetManifest,
    load_dataset_registry,
    require_training_approval,
)

REGISTRY = Path(__file__).parents[1] / "data/manifests/registry.json"


def manifest_data(**updates: object) -> dict[str, object]:
    value: dict[str, object] = {
        "dataset_id": "test-dataset",
        "version": "v1",
        "publisher": "Research Institute",
        "original_url": "https://example.org/dataset",
        "country": "Nigeria",
        "collection_context": "Field images captured in Nigerian farms during surveys.",
        "declared_images": 3,
        "declared_labeled_images": 3,
        "classes": ["healthy", "disease_a"],
        "class_counts": {"healthy": 2, "disease_a": 1},
        "file_structure": "A zip archive with one image directory and one CSV label file.",
        "annotation_method": "Two agronomists reviewed labels and resolved disagreements.",
        "license_status": "permission_granted",
        "training_use": "permitted",
        "commercial_use": "permitted",
        "redistribution": "restricted",
        "duplicate_risk": "Exact and perceptual duplicate checks are still required.",
        "audit_status": "approved",
        "approved_for_training": True,
        "notes": "Synthetic manifest for schema tests only.",
    }
    value.update(updates)
    return value


def test_loads_both_initial_candidates_as_not_approved() -> None:
    manifests = load_dataset_registry(REGISTRY)
    assert [item.dataset_id for item in manifests] == [
        "cassava-leaf-disease-classification-2020",
        "makerere-university-maize-image-dataset",
    ]
    assert all(not item.approved_for_training for item in manifests)
    assert manifests[0].audit_status is AuditStatus.BLOCKED_PENDING_PERMISSION


def test_rejects_approval_without_verified_rights_and_counts() -> None:
    with pytest.raises(ValidationError):
        DatasetManifest.model_validate(manifest_data(training_use="unknown"))
    with pytest.raises(ValidationError):
        DatasetManifest.model_validate(manifest_data(commercial_use="not_permitted"))
    with pytest.raises(ValidationError):
        DatasetManifest.model_validate(manifest_data(declared_labeled_images=None))
    with pytest.raises(ValidationError):
        DatasetManifest.model_validate(manifest_data(class_counts={"healthy": 1, "disease_a": 1}))


def test_candidates_cannot_enter_training() -> None:
    candidate = DatasetManifest.model_validate(
        manifest_data(
            audit_status="candidate_pending_archive_validation",
            approved_for_training=False,
            training_use="pending",
            commercial_use="pending",
        )
    )
    with pytest.raises(ValueError, match="not approved"):
        require_training_approval(candidate)


def test_registry_rejects_duplicate_dataset_ids(tmp_path: Path) -> None:
    entry = manifest_data(
        audit_status="candidate_pending_archive_validation",
        approved_for_training=False,
        training_use="pending",
        commercial_use="pending",
    )
    path = tmp_path / "registry.json"
    path.write_text(json.dumps({"schema_version": "1", "datasets": [entry, entry]}))
    with pytest.raises(ValueError, match="unique"):
        load_dataset_registry(path)
