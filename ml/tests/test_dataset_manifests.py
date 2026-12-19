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


def test_loads_dataset_audit_candidates_without_approving_training() -> None:
    manifests = load_dataset_registry(REGISTRY)
    ids = {item.dataset_id for item in manifests}
    assert {
        "cassava-leaf-disease-classification-2020",
        "makerere-university-maize-image-dataset",
        "maize-imagery-dataset-tanzania",
        "nigeria-crop-disease-dataset-v2-hf",
        "corn-leaf-disease-classification-mendeley",
        "ghana-ccmt-crop-pest-disease-raw",
        "makerere-university-cassava-image-dataset",
        "plantvillage-original-github",
        "cassava-leaf-disease-mendeley-2021",
        "corn-leaf-disease-mendeley-2025",
        "hf-inria-cassava-leaf-disease-tamil-nadu",
        "hf-inria-maize-leaf-disease",
        "hf-project-agml-pepper-disease-pest",
        "pepper-bell-leaf-disease-mendeley-2026",
    } <= ids
    assert all(not item.approved_for_training for item in manifests)
    pepper_hf = next(
        item for item in manifests if item.dataset_id == "hf-project-agml-pepper-disease-pest"
    )
    assert pepper_hf.declared_labeled_images == 26_377
    assert sum(pepper_hf.class_counts.values()) == 26_377
    assert "healthy" not in pepper_hf.class_counts
    pepper_healthy_candidate = next(
        item for item in manifests if item.dataset_id == "pepper-bell-leaf-disease-mendeley-2026"
    )
    assert "healthy" in pepper_healthy_candidate.class_counts
    assert all(count is None for count in pepper_healthy_candidate.class_counts.values())
    makerere_cassava = next(
        item for item in manifests if item.dataset_id == "makerere-university-cassava-image-dataset"
    )
    assert makerere_cassava.audit_status is AuditStatus.BLOCKED_PENDING_LICENSE_CLARIFICATION
    assert makerere_cassava.declared_labeled_images == 15_000
    cassava = next(
        item for item in manifests if item.dataset_id == "cassava-leaf-disease-classification-2020"
    )
    assert cassava.audit_status is AuditStatus.BLOCKED_PENDING_PERMISSION
    maize_external = next(
        item for item in manifests if item.dataset_id == "maize-imagery-dataset-tanzania"
    )
    assert sum(maize_external.class_counts.values()) == 9356
    rejected = next(
        item for item in manifests if item.dataset_id == "nigeria-crop-disease-dataset-v2-hf"
    )
    assert rejected.audit_status is AuditStatus.REJECTED
    quick_candidate = next(
        item for item in manifests if item.dataset_id == "cassava-leaf-disease-mendeley-2021"
    )
    assert quick_candidate.audit_status is AuditStatus.CANDIDATE_PENDING_ARCHIVE_VALIDATION
    assert quick_candidate.declared_labeled_images is None
    assert not quick_candidate.approved_for_training
    maize_smoke_candidate = next(
        item for item in manifests if item.dataset_id == "corn-leaf-disease-mendeley-2025"
    )
    assert maize_smoke_candidate.declared_images == 1079
    assert maize_smoke_candidate.declared_labeled_images is None
    assert not maize_smoke_candidate.approved_for_training
    cassava_hf = next(
        item for item in manifests if item.dataset_id == "hf-inria-cassava-leaf-disease-tamil-nadu"
    )
    assert cassava_hf.declared_labeled_images == 228
    assert sum(cassava_hf.class_counts.values()) == 228
    assert not cassava_hf.approved_for_training
    maize_hf = next(item for item in manifests if item.dataset_id == "hf-inria-maize-leaf-disease")
    assert maize_hf.declared_labeled_images == 12_395
    assert sum(maize_hf.class_counts.values()) == 12_395
    assert not maize_hf.approved_for_training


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
