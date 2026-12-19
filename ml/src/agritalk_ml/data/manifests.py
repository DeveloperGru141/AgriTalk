from __future__ import annotations

from enum import StrEnum
from pathlib import Path
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator


class AuditStatus(StrEnum):
    BLOCKED_PENDING_PERMISSION = "blocked_pending_permission"
    BLOCKED_PENDING_LICENSE_CLARIFICATION = "blocked_pending_license_clarification"
    CANDIDATE_PENDING_ARCHIVE_VALIDATION = "candidate_pending_archive_validation"
    APPROVED = "approved"
    REJECTED = "rejected"


class DatasetManifest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    dataset_id: str = Field(min_length=3, max_length=120, pattern=r"^[a-z0-9][a-z0-9-]+$")
    version: str = Field(min_length=1, max_length=120)
    publisher: str = Field(min_length=2, max_length=300)
    original_url: HttpUrl
    country: str = Field(min_length=2, max_length=120)
    collection_context: str = Field(min_length=10, max_length=2000)
    declared_images: int | None = Field(default=None, ge=0)
    declared_labeled_images: int | None = Field(default=None, ge=0)
    classes: list[str] = Field(min_length=1, max_length=100)
    class_counts: dict[str, int | None]
    file_structure: str = Field(min_length=10, max_length=2000)
    annotation_method: str = Field(min_length=10, max_length=2000)
    license_status: str = Field(min_length=3, max_length=120)
    training_use: str = Field(min_length=3, max_length=200)
    commercial_use: str = Field(min_length=3, max_length=200)
    redistribution: str = Field(min_length=3, max_length=200)
    duplicate_risk: str = Field(min_length=10, max_length=2000)
    audit_status: AuditStatus
    approved_for_training: bool
    notes: str = Field(min_length=3, max_length=2000)

    @model_validator(mode="after")
    def approval_requires_audited_rights_and_counts(self) -> Self:
        if self.approved_for_training and self.audit_status is not AuditStatus.APPROVED:
            raise ValueError("Training approval requires audit_status='approved'.")
        if set(self.class_counts) != set(self.classes):
            raise ValueError("class_counts must have exactly the same keys as classes.")
        known_counts = list(self.class_counts.values())
        if all(count is not None for count in known_counts):
            total = sum(count for count in known_counts if count is not None)
            if self.declared_labeled_images is not None and total != self.declared_labeled_images:
                raise ValueError("Class counts must sum to declared_labeled_images.")
        if self.audit_status is AuditStatus.APPROVED:
            if self.declared_labeled_images is None or any(count is None for count in known_counts):
                raise ValueError("Approved manifests require verified image and class counts.")
            if not self.approved_for_training or self.training_use != "permitted":
                raise ValueError("Approved audits must explicitly permit training use.")
            if self.commercial_use != "permitted":
                raise ValueError("Agritalk training requires verified commercial-use rights.")
            if "pending" in self.license_status or "unknown" in self.license_status:
                raise ValueError("Approved manifests cannot have unresolved license status.")
        return self


def load_dataset_registry(path: Path) -> list[DatasetManifest]:
    import json

    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict) or raw.get("schema_version") != "1":
        raise ValueError("Unsupported or invalid dataset registry schema version.")
    datasets = raw.get("datasets")
    if not isinstance(datasets, list):
        raise ValueError("Dataset registry must contain a datasets array.")
    manifests = [DatasetManifest.model_validate(item) for item in datasets]
    ids = [manifest.dataset_id for manifest in manifests]
    if len(ids) != len(set(ids)):
        raise ValueError("Dataset IDs must be unique.")
    return manifests


def require_training_approval(manifest: DatasetManifest) -> None:
    if not manifest.approved_for_training or manifest.audit_status is not AuditStatus.APPROVED:
        raise ValueError(f"Dataset '{manifest.dataset_id}' is not approved for training.")
