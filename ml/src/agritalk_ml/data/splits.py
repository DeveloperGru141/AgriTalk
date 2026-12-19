from __future__ import annotations

import hashlib
from collections import Counter
from collections.abc import Mapping
from typing import Literal

SplitName = Literal["train", "validation", "test"]
SplitAssignment = dict[str, SplitName]


def assign_group_splits(
    group_ids: list[str],
    *,
    seed: int,
    train_ratio: float = 0.8,
    validation_ratio: float = 0.1,
) -> SplitAssignment:
    """Assign whole duplicate groups by stable hash so related images cannot cross splits."""
    if not group_ids or any(not item.strip() for item in group_ids):
        raise ValueError("group_ids must contain non-empty values.")
    if not 0 < train_ratio < 1 or not 0 < validation_ratio < 1:
        raise ValueError("split ratios must be between zero and one.")
    test_ratio = 1 - train_ratio - validation_ratio
    if test_ratio <= 0:
        raise ValueError("train and validation ratios must sum to less than one.")
    unique = set(group_ids)
    assignments: SplitAssignment = {}
    for group in unique:
        digest = hashlib.sha256(f"{seed}:{group}".encode()).digest()
        point = int.from_bytes(digest[:8], "big") / 2**64
        if point < train_ratio:
            assignments[group] = "train"
        elif point < train_ratio + validation_ratio:
            assignments[group] = "validation"
        else:
            assignments[group] = "test"
    return assignments


def validate_split_isolation(
    split_groups: Mapping[str, set[str]],
) -> dict[str, int]:
    required = {"train", "validation", "test"}
    if set(split_groups) != required:
        raise ValueError("split_groups must contain train, validation, and test.")
    names = list(split_groups)
    for index, left in enumerate(names):
        for right in names[index + 1 :]:
            overlap = split_groups[left] & split_groups[right]
            if overlap:
                raise ValueError(f"Duplicate groups leak across {left} and {right}.")
    counts = Counter(group for groups in split_groups.values() for group in groups)
    if any(count != 1 for count in counts.values()):
        raise ValueError("Every duplicate group must appear in exactly one split.")
    return {name: len(split_groups[name]) for name in names}
