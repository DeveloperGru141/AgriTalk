from __future__ import annotations

from collections import Counter
from collections.abc import Iterable

from pydantic import BaseModel, ConfigDict, Field, model_validator

NIGERIAN_CROPS = {"cassava", "maize", "pepper"}


class NigerianFieldRecord(BaseModel):
    """Privacy-minimized metadata for a consented, independently held-out field image."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    record_id: str = Field(min_length=8, max_length=100)
    image_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    crop: str = Field(min_length=3, max_length=40)
    source_label: str = Field(min_length=1, max_length=120)
    class_id: str = Field(min_length=3, max_length=160)
    source_id: str = Field(min_length=3, max_length=120)
    group_id: str = Field(min_length=8, max_length=120)
    state: str | None = Field(default=None, min_length=2, max_length=80)
    consent_record_id: str = Field(min_length=8, max_length=120)
    consent_status: str
    annotation_reviewer_id: str = Field(min_length=8, max_length=120)
    annotation_status: str
    usage_rights: str
    split: str

    @model_validator(mode="after")
    def require_external_validation_evidence(self) -> NigerianFieldRecord:
        if self.crop not in NIGERIAN_CROPS:
            raise ValueError("Nigerian field validation crop is outside the four-crop scope.")
        if not self.class_id.startswith(f"ng_field.{self.crop}."):
            raise ValueError("Nigerian field class IDs must be source- and crop-scoped.")
        if self.consent_status != "documented":
            raise ValueError("Nigerian field image consent must be documented before evaluation.")
        if self.annotation_status != "verified":
            raise ValueError("Nigerian field labels must be verified before evaluation.")
        if self.usage_rights != "validation_only":
            raise ValueError("Nigerian field records must have documented validation-only rights.")
        if self.split != "external_test":
            raise ValueError("Nigerian field records must remain in the external test set.")
        return self


def validate_nigerian_field_set(
    records: Iterable[NigerianFieldRecord],
    *,
    training_image_hashes: set[str] | None = None,
    training_group_ids: set[str] | None = None,
) -> dict[str, dict[str, int]]:
    """Validate consented field records and reject overlaps with any training source."""
    rows = list(records)
    if not rows:
        raise ValueError("Nigerian external validation set must not be empty.")

    hashes = [record.image_sha256 for record in rows]
    if len(hashes) != len(set(hashes)):
        raise ValueError("Nigerian external validation contains exact duplicate images.")

    training_image_hashes = training_image_hashes or set()
    training_group_ids = training_group_ids or set()
    if set(hashes) & training_image_hashes:
        raise ValueError("Nigerian external validation overlaps a training image.")
    if {record.group_id for record in rows} & training_group_ids:
        raise ValueError("Nigerian external validation overlaps a training group.")

    counts: dict[str, Counter[str]] = {}
    for record in rows:
        counts.setdefault(record.crop, Counter())[record.class_id] += 1
    return {crop: dict(sorted(labels.items())) for crop, labels in sorted(counts.items())}
