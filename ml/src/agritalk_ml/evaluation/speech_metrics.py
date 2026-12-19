from __future__ import annotations

import re
import unicodedata


def normalize_transcript(text: str) -> list[str]:
    """Normalize punctuation/case while retaining lexical tokens for WER scoring."""
    normalized = unicodedata.normalize("NFKC", text).casefold()
    normalized = re.sub(r"[^\w\s']", " ", normalized, flags=re.UNICODE)
    return normalized.split()


def word_error_rate(reference: str, hypothesis: str) -> float:
    reference_words = normalize_transcript(reference)
    hypothesis_words = normalize_transcript(hypothesis)
    if not reference_words:
        raise ValueError("reference transcript must contain at least one word.")
    previous = list(range(len(hypothesis_words) + 1))
    for row, reference_word in enumerate(reference_words, start=1):
        current = [row]
        for column, hypothesis_word in enumerate(hypothesis_words, start=1):
            current.append(
                min(
                    current[column - 1] + 1,
                    previous[column] + 1,
                    previous[column - 1] + (reference_word != hypothesis_word),
                )
            )
        previous = current
    return previous[-1] / len(reference_words)


def crop_term_recall(reference: str, hypothesis: str, crop_terms: set[str]) -> float:
    if not crop_terms:
        raise ValueError("crop_terms must not be empty.")
    reference_words = set(normalize_transcript(reference))
    expected = {term.casefold() for term in crop_terms if term.casefold() in reference_words}
    if not expected:
        raise ValueError("reference must contain at least one configured crop term.")
    recognized = set(normalize_transcript(hypothesis))
    return len(expected & recognized) / len(expected)


def validate_speaker_split(groups_by_split: dict[str, set[str]]) -> None:
    """Fail closed if one speaker appears in multiple train/validation/test splits."""
    seen: dict[str, str] = {}
    for split, speaker_ids in groups_by_split.items():
        if split not in {"train", "validation", "test"}:
            raise ValueError(f"unsupported evaluation split: {split}")
        for speaker_id in speaker_ids:
            if not speaker_id.strip():
                raise ValueError("speaker identifiers must not be blank.")
            if speaker_id in seen:
                raise ValueError(f"speaker leakage across {seen[speaker_id]} and {split} splits.")
            seen[speaker_id] = split
