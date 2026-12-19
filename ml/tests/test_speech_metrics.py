import pytest

from agritalk_ml.evaluation.speech_metrics import (
    crop_term_recall,
    normalize_transcript,
    validate_speaker_split,
    word_error_rate,
)


def test_transcript_normalization_and_word_error_rate() -> None:
    assert normalize_transcript("Pepper leaves, dey yellow!") == [
        "pepper",
        "leaves",
        "dey",
        "yellow",
    ]
    assert word_error_rate("Pepper leaves dey yellow", "Pepper leaves dey yellow") == 0
    assert word_error_rate("maize leaves dey yellow", "maize dey yellow") == pytest.approx(1 / 4)


def test_crop_term_recall_measures_domain_vocabulary_separately() -> None:
    assert (
        crop_term_recall(
            "Cassava and pepper leaves", "Cassava and leaves", {"cassava", "pepper", "maize"}
        )
        == 0.5
    )
    with pytest.raises(ValueError, match="crop_terms"):
        crop_term_recall("cassava", "cassava", set())
    with pytest.raises(ValueError, match="configured crop term"):
        crop_term_recall("healthy field", "healthy field", {"cassava", "maize"})


def test_speaker_group_split_prevents_leakage_and_invalid_splits() -> None:
    validate_speaker_split(
        {"train": {"speaker-a"}, "validation": {"speaker-b"}, "test": {"speaker-c"}}
    )
    with pytest.raises(ValueError, match="leakage"):
        validate_speaker_split({"train": {"speaker-a"}, "test": {"speaker-a"}})
    with pytest.raises(ValueError, match="unsupported"):
        validate_speaker_split({"training": {"speaker-a"}})
    with pytest.raises(ValueError, match="blank"):
        validate_speaker_split({"train": {" "}})
