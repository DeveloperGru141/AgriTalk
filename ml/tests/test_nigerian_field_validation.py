from __future__ import annotations

import pytest
from pydantic import ValidationError

from agritalk_ml.data.validation.nigerian_field import (
    NigerianFieldRecord,
    validate_nigerian_field_set,
)


def record(*, suffix: str = "1", **updates: str) -> NigerianFieldRecord:
    crop = updates.get("crop", "cassava")
    value = {
        "record_id": f"field-record-{suffix}",
        "image_sha256": suffix.zfill(64),
        "crop": crop,
        "source_label": "mosaic",
        "class_id": f"ng_field.{crop}.mosaic",
        "source_id": "nigeria-validation-2026-01",
        "group_id": f"farm-group-{suffix}",
        "state": "Oyo",
        "consent_record_id": f"consent-ref-{suffix}",
        "consent_status": "documented",
        "annotation_reviewer_id": f"reviewer-ref-{suffix}",
        "annotation_status": "verified",
        "usage_rights": "validation_only",
        "split": "external_test",
    }
    value.update(updates)
    return NigerianFieldRecord.model_validate(value)


def test_nigerian_field_set_is_reported_separately_by_crop_and_class() -> None:
    rows = [record(), record(suffix="2"), record(suffix="3", crop="maize")]
    rows[2] = rows[2].model_copy(update={"class_id": "ng_field.maize.streak_virus"})

    assert validate_nigerian_field_set(rows) == {
        "cassava": {"ng_field.cassava.mosaic": 2},
        "maize": {"ng_field.maize.streak_virus": 1},
    }


@pytest.mark.parametrize(
    ("field", "value", "message"),
    [
        ("consent_status", "pending", "consent must be documented"),
        ("annotation_status", "unreviewed", "labels must be verified"),
        ("usage_rights", "training_allowed", "validation-only rights"),
        ("split", "train", "external test set"),
        ("crop", "cashew", "outside the four-crop scope"),
        ("class_id", "ng_field.maize.mosaic", "source- and crop-scoped"),
    ],
)
def test_nigerian_field_record_rejects_unsafe_or_out_of_scope_metadata(
    field: str, value: str, message: str
) -> None:
    with pytest.raises(ValidationError, match=message):
        record(**{field: value})


def test_nigerian_field_set_rejects_exact_duplicate_images() -> None:
    with pytest.raises(ValueError, match="exact duplicate"):
        validate_nigerian_field_set([record(), record()])


def test_nigerian_field_set_rejects_training_image_or_group_overlap() -> None:
    row = record()
    with pytest.raises(ValueError, match="overlaps a training image"):
        validate_nigerian_field_set([row], training_image_hashes={row.image_sha256})
    with pytest.raises(ValueError, match="overlaps a training group"):
        validate_nigerian_field_set([row], training_group_ids={row.group_id})
