import pytest

from agritalk_ml.data.splits import assign_group_splits, validate_split_isolation


def test_duplicate_groups_get_stable_single_split_assignment() -> None:
    groups = ["same-1", "same-1", "same-2", "same-3", "same-4"]
    first = assign_group_splits(groups, seed=17)
    second = assign_group_splits(groups, seed=17)
    assert first == second
    assert len(first) == 4


def test_group_split_validator_rejects_leakage_and_bad_ratios() -> None:
    with pytest.raises(ValueError, match="leak"):
        validate_split_isolation(
            {
                "train": {"shared"},
                "validation": {"shared"},
                "test": set(),
            }
        )
    with pytest.raises(ValueError, match="sum"):
        assign_group_splits(["group"], seed=1, train_ratio=0.9, validation_ratio=0.2)
