from __future__ import annotations

from typing import TypedDict


class ClassMetrics(TypedDict):
    precision: float
    recall: float
    f1: float
    support: int


class ClassificationMetrics(TypedDict):
    labels: list[str]
    confusion_matrix: list[list[int]]
    per_class: dict[str, ClassMetrics]
    accuracy: float
    macro_f1: float
    sample_count: int


def classification_metrics(
    y_true: list[str],
    y_pred: list[str],
    labels: list[str],
) -> ClassificationMetrics:
    if not labels or len(set(labels)) != len(labels):
        raise ValueError("labels must be a non-empty, unique list.")
    if len(y_true) != len(y_pred) or not y_true:
        raise ValueError("y_true and y_pred must have equal non-zero lengths.")
    label_index = {label: index for index, label in enumerate(labels)}
    unknown = (set(y_true) | set(y_pred)) - set(labels)
    if unknown:
        raise ValueError(f"Observed labels missing from evaluation label set: {sorted(unknown)}")

    matrix = [[0 for _ in labels] for _ in labels]
    for truth, prediction in zip(y_true, y_pred, strict=True):
        matrix[label_index[truth]][label_index[prediction]] += 1

    per_class: dict[str, ClassMetrics] = {}
    f1_values: list[float] = []
    for index, label in enumerate(labels):
        true_positive = matrix[index][index]
        support = sum(matrix[index])
        predicted = sum(row[index] for row in matrix)
        precision = true_positive / predicted if predicted else 0.0
        recall = true_positive / support if support else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if precision + recall else 0.0
        per_class[label] = {
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "support": support,
        }
        f1_values.append(f1)

    correct = sum(matrix[i][i] for i in range(len(labels)))
    return {
        "labels": list(labels),
        "confusion_matrix": matrix,
        "per_class": per_class,
        "accuracy": correct / len(y_true),
        "macro_f1": sum(f1_values) / len(f1_values),
        "sample_count": len(y_true),
    }
