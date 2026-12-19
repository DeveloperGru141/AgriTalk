from __future__ import annotations

import json
import random
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from agritalk_ml.evaluation.metrics import classification_metrics

SPLITS = ("train", "validation", "test")


def validate_imagefolder_splits(dataset_root: Path, crop: str) -> dict[str, list[str]]:
    """Validate split folders and return the one canonical class order."""
    result: dict[str, list[str]] = {}
    for split in SPLITS:
        directory = dataset_root / crop / split
        classes = (
            sorted(path.name for path in directory.iterdir() if path.is_dir())
            if directory.is_dir()
            else []
        )
        if not classes:
            raise ValueError(f"Missing class directories for {crop}/{split}.")
        for class_name in classes:
            images = [
                path
                for path in (directory / class_name).iterdir()
                if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
            ]
            if not images:
                raise ValueError(f"Class {class_name} has no images in {crop}/{split}.")
        result[split] = classes
    if len({tuple(classes) for classes in result.values()}) != 1:
        raise ValueError(
            "Train, validation, and test splits must have identical class directories."
        )
    return result


def train_mobilenet_v3_small(
    *,
    dataset_root: Path,
    crop: str,
    output_dir: Path,
    seed: int,
    epochs: int = 4,
    batch_size: int = 24,
    learning_rate: float = 0.001,
) -> dict[str, Any]:
    """Fine-tune a pretrained MobileNetV3-Small head and last feature block on CPU/GPU."""
    import numpy as np
    import torch
    from torch import nn
    from torch.utils.data import DataLoader
    from torchvision import datasets, models, transforms

    split_classes = validate_imagefolder_splits(dataset_root, crop)
    classes = split_classes["train"]
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)
    torch.use_deterministic_algorithms(True, warn_only=True)

    weights = models.MobileNet_V3_Small_Weights.DEFAULT
    base_transform = weights.transforms()
    train_transform = transforms.Compose(
        [
            transforms.RandomHorizontalFlip(p=0.5),
            transforms.RandomRotation(degrees=8),
            base_transform,
        ]
    )
    datasets_by_split = {
        "train": datasets.ImageFolder(dataset_root / crop / "train", transform=train_transform),
        "validation": datasets.ImageFolder(
            dataset_root / crop / "validation", transform=base_transform
        ),
        "test": datasets.ImageFolder(dataset_root / crop / "test", transform=base_transform),
    }
    if any(dataset.classes != classes for dataset in datasets_by_split.values()):
        raise ValueError("ImageFolder label ordering changed between dataset splits.")
    loaders = {
        split: DataLoader(
            dataset,
            batch_size=batch_size,
            shuffle=split == "train",
            num_workers=0,
            pin_memory=torch.cuda.is_available(),
        )
        for split, dataset in datasets_by_split.items()
    }

    model = models.mobilenet_v3_small(weights=weights)
    for parameter in model.parameters():
        parameter.requires_grad = False
    for parameter in model.features[-1].parameters():
        parameter.requires_grad = True
    classifier_input = model.classifier[-1].in_features
    model.classifier[-1] = nn.Linear(classifier_input, len(classes))
    for parameter in model.classifier.parameters():
        parameter.requires_grad = True

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)
    optimizer = torch.optim.AdamW(
        (parameter for parameter in model.parameters() if parameter.requires_grad),
        lr=learning_rate,
    )
    criterion = nn.CrossEntropyLoss()
    history: list[dict[str, float]] = []
    best_macro_f1 = -1.0
    output_dir.mkdir(parents=True, exist_ok=True)

    for epoch in range(epochs):
        model.train()
        total_loss = 0.0
        total_seen = 0
        for images, labels in loaders["train"]:
            images, labels = images.to(device), labels.to(device)
            optimizer.zero_grad(set_to_none=True)
            logits = model(images)
            loss = criterion(logits, labels)
            loss.backward()
            optimizer.step()
            total_loss += float(loss.item()) * labels.size(0)
            total_seen += labels.size(0)

        validation = _evaluate(model, loaders["validation"], classes, device, criterion)
        history.append(
            {
                "epoch": float(epoch + 1),
                "train_loss": total_loss / max(total_seen, 1),
                "validation_accuracy": validation["accuracy"],
                "validation_macro_f1": validation["macro_f1"],
            }
        )
        if validation["macro_f1"] > best_macro_f1:
            best_macro_f1 = validation["macro_f1"]
            torch.save(model.state_dict(), output_dir / "best_state.pt")

    model.load_state_dict(
        torch.load(output_dir / "best_state.pt", map_location=device, weights_only=True)
    )
    test_metrics = _evaluate(model, loaders["test"], classes, device, criterion)
    report = {
        "model": "MobileNetV3-Small",
        "pretrained_weights": "MobileNet_V3_Small_Weights.DEFAULT",
        "stage": "experimental",
        "crop": crop,
        "class_order": classes,
        "device": str(device),
        "seed": seed,
        "epochs": epochs,
        "batch_size": batch_size,
        "train_size": len(datasets_by_split["train"]),
        "validation_size": len(datasets_by_split["validation"]),
        "test_size": len(datasets_by_split["test"]),
        "history": history,
        "test": test_metrics,
    }
    (output_dir / "classes.json").write_text(json.dumps(classes, indent=2) + "\n", encoding="utf-8")
    (output_dir / "evaluation.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n",
        encoding="utf-8",
    )
    return report


def _evaluate(
    model: Any,
    loader: Any,
    classes: Sequence[str],
    device: Any,
    criterion: Any,
) -> dict[str, Any]:
    import torch

    model.eval()
    true_labels: list[str] = []
    predicted_labels: list[str] = []
    total_loss = 0.0
    total_seen = 0
    with torch.no_grad():
        for images, labels in loader:
            images, labels = images.to(device), labels.to(device)
            logits = model(images)
            total_loss += float(criterion(logits, labels).item()) * labels.size(0)
            predictions = logits.argmax(dim=1)
            true_labels.extend(classes[int(label)] for label in labels.cpu().tolist())
            predicted_labels.extend(classes[int(label)] for label in predictions.cpu().tolist())
            total_seen += labels.size(0)
    metrics = classification_metrics(true_labels, predicted_labels, list(classes))
    return {**metrics, "loss": total_loss / max(total_seen, 1)}
