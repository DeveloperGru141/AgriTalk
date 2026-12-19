from __future__ import annotations

import argparse
import hashlib
import json
import shutil
from collections import Counter
from datetime import UTC, datetime
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps, UnidentifiedImageError

from agritalk_ml.data.acquisition.huggingface import ML_ROOT, _fetch_json
from agritalk_ml.data.splits import assign_group_splits, validate_split_isolation
from agritalk_ml.data.validation.duplicates import difference_hash, near_duplicate_groups

DATASET_ID = "Project-AgML/crop_pest_disease_classification"
DATASET_API = "https://datasets-server.huggingface.co/first-rows"
SELECTED_CROPS = {"cassava", "maize", "tomato"}
ACQUISITION_CROPS = SELECTED_CROPS | {"cashew"}
SEED = 42


def acquire_and_prepare_ccmt_raw() -> dict[str, Any]:
    """Inventory the raw mirror config, deduplicate it, and lock group-isolated splits."""
    acquisition_path = ML_ROOT / "reports/ghana-ccmt-hf-raw-acquisition.json"
    if not acquisition_path.is_file():
        raise FileNotFoundError(
            "Acquire only the raw Parquet mirror first; see the acquisition CLI."
        )
    acquisition = json.loads(acquisition_path.read_text(encoding="utf-8"))
    shard_paths = [ML_ROOT / file["local_path"] for file in acquisition["files"]]
    if not shard_paths or any(not path.is_file() for path in shard_paths):
        raise FileNotFoundError("One or more raw Parquet shards are missing.")

    import pyarrow.parquet as parquet

    labels = _fetch_label_names()
    label_map = _load_ccmt_label_map()
    output = ML_ROOT / "data/processed/ccmt-raw-v1"
    if output.exists():
        raise FileExistsError("Prepared data already exists; use a new versioned output path.")
    normalized = ML_ROOT / "data/processed/.ccmt-normalized-v1"
    normalized.mkdir(parents=True, exist_ok=False)

    archive_hash = hashlib.sha256()
    for path in sorted(shard_paths):
        archive_hash.update(path.name.encode())
        archive_hash.update(bytes.fromhex(_sha256(path)))

    totals: Counter[str] = Counter()
    class_counts: Counter[tuple[str, str]] = Counter()
    exact_duplicates = 0
    label_conflicts = 0
    invalid_images = 0
    seen: dict[str, tuple[str, str, Path]] = {}
    conflicted: set[str] = set()
    d_hashes: dict[str, int] = {}

    for shard in sorted(shard_paths):
        reader = parquet.ParquetFile(shard)
        for batch in reader.iter_batches(batch_size=128, columns=["image", "label", "crop"]):
            for row in batch.to_pylist():
                totals["mirror_rows"] += 1
                crop = str(row.get("crop", "")).strip().casefold()
                if crop not in ACQUISITION_CROPS:
                    totals["excluded_other_crops"] += 1
                    continue
                try:
                    label = labels[int(row["label"])]
                except (IndexError, TypeError, ValueError):
                    totals["invalid_labels"] += 1
                    continue
                source_label = label.strip()
                class_name = label_map.get(crop, {}).get(source_label)
                if not class_name:
                    raise ValueError(f"Unmapped CCMT class for crop {crop}: {source_label}")
                image_record = row.get("image") or {}
                payload = image_record.get("bytes") if isinstance(image_record, dict) else None
                if not isinstance(payload, bytes) or not payload:
                    invalid_images += 1
                    continue
                sha256 = hashlib.sha256(payload).hexdigest()
                if sha256 in conflicted:
                    continue
                prior = seen.get(sha256)
                if prior:
                    exact_duplicates += 1
                    if prior[:2] != (crop, class_name):
                        label_conflicts += 1
                        conflicted.add(sha256)
                        prior[2].unlink(missing_ok=True)
                        d_hashes.pop(str(prior[2]), None)
                    continue
                try:
                    with Image.open(BytesIO(payload)) as opened:
                        if opened.format not in {"JPEG", "PNG", "WEBP"}:
                            invalid_images += 1
                            continue
                        image = ImageOps.exif_transpose(opened)
                        image.load()
                        image_format = opened.format
                    suffix = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}[image_format]
                    dhash = difference_hash(payload)
                except (OSError, UnidentifiedImageError, Image.DecompressionBombError, ValueError):
                    invalid_images += 1
                    continue
                destination = normalized / crop / class_name / f"{sha256}{suffix}"
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(payload)
                seen[sha256] = (crop, class_name, destination)
                d_hashes[str(destination)] = dhash
                class_counts[(crop, class_name)] += 1
                totals[f"accepted_{crop}"] += 1

    if conflicted:
        for sha256 in conflicted:
            crop, class_name, _ = seen.pop(sha256)
            class_counts[(crop, class_name)] -= 1
            totals[f"accepted_{crop}"] -= 1
    grouped = near_duplicate_groups(d_hashes, max_hamming_distance=3)
    group_for_path = {path: min(group) for group in grouped for path in group}
    records: list[dict[str, str]] = []
    for sha256, (crop, class_name, path) in sorted(seen.items()):
        if crop not in SELECTED_CROPS:
            continue
        group_id = group_for_path.get(str(path), sha256)
        records.append(
            {
                "sha256": sha256,
                "crop": crop,
                "class_name": class_name,
                "source_label": next(
                    source for source, mapped in label_map[crop].items() if mapped == class_name
                ),
                "group_id": group_id,
                "normalized_path": str(path.relative_to(ML_ROOT)),
            }
        )
    assignments = assign_group_splits([record["group_id"] for record in records], seed=SEED)
    split_groups: dict[str, set[str]] = {"train": set(), "validation": set(), "test": set()}
    split_counts: Counter[tuple[str, str, str]] = Counter()
    for record in records:
        split = assignments[record["group_id"]]
        split_groups[split].add(record["group_id"])
        split_counts[(record["crop"], split, record["class_name"])] += 1
        source = ML_ROOT / record["normalized_path"]
        target = output / record["crop"] / split / record["class_name"] / source.name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        record["split"] = split
    validate_split_isolation(split_groups)

    split_manifest = {
        "schema_version": "1",
        "dataset_id": "ghana-ccmt-crop-pest-disease-raw",
        "dataset_version": acquisition.get("dataset_revision") or "hf-raw-config-current",
        "original_source_doi": "10.17632/bwh3zbpkpv.1",
        "mirror_dataset_id": DATASET_ID,
        "mirror_configuration": "raw",
        "augmented_configuration_used": False,
        "seed": SEED,
        "ratios": {"train": 0.8, "validation": 0.1, "test": 0.1},
        "group_method": (
            "dHash near-duplicate connected components (distance <= 3), "
            "SHA-256 for exact duplicates"
        ),
        "source_archive_sha256": archive_hash.hexdigest(),
        "records": records,
    }
    split_path = ML_ROOT / "data/splits/ccmt-raw-v1.json"
    split_path.parent.mkdir(parents=True, exist_ok=True)
    split_path.write_text(json.dumps(split_manifest, indent=2, ensure_ascii=False) + "\n")

    report = {
        "schema_version": "1",
        "dataset_id": "ghana-ccmt-crop-pest-disease-raw",
        "dataset_version": split_manifest["dataset_version"],
        "original_publisher_count": 24881,
        "mirror_raw_rows": totals["mirror_rows"],
        "excluded_other_crop_rows": totals["excluded_other_crops"],
        "invalid_labels": totals["invalid_labels"],
        "invalid_images": invalid_images,
        "exact_duplicate_rows": exact_duplicates,
        "conflicting_exact_duplicate_groups_excluded": label_conflicts,
        "near_duplicate_groups": len(grouped),
        "unique_images_after_exact_dedup": len(seen),
        "target_crop_images_for_training": len(records),
        "publisher_count_reconciled": len(seen) == 24881,
        "class_counts": {
            crop: {
                label: {
                    split: split_counts[(crop, split, label)]
                    for split in ("train", "validation", "test")
                }
                for label in sorted(
                    {record["class_name"] for record in records if record["crop"] == crop}
                )
            }
            for crop in sorted(SELECTED_CROPS)
        },
        "source_archive_sha256": archive_hash.hexdigest(),
        "split_manifest": str(split_path.relative_to(ML_ROOT)),
        "generated_at": datetime.now(UTC).isoformat(),
        "limitations": [
            (
                "No capture-session identifiers are exposed by the HF raw configuration; "
                "perceptual hash groups are used as a leakage control."
            ),
            "The mirror count must reconcile with the publisher's count before training approval.",
            "No Nigerian images are included; do not infer Nigerian field performance.",
        ],
    }
    report_path = ML_ROOT / "reports/ccmt-raw-quality.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    shutil.rmtree(normalized)
    return report


def _fetch_label_names() -> list[str]:
    url = f"{DATASET_API}?dataset={DATASET_ID}&config=raw&split=train"
    payload = _fetch_json(url, {"User-Agent": "AgriTalk-ML-Acquisition/0.1"})
    for feature in payload.get("features", []):
        if feature.get("name") == "label":
            names = feature.get("type", {}).get("names")
            if isinstance(names, list) and all(isinstance(name, str) for name in names):
                return names
    raise ValueError("Could not read the publisher mirror's class-name vocabulary.")


def _load_ccmt_label_map() -> dict[str, dict[str, str]]:
    path = ML_ROOT / "data/manifests/label-mappings.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    dataset = raw["datasets"]["ghana-ccmt-crop-pest-disease-raw"]["crops"]
    return {
        crop: {item["source_label"]: item["class_id"].split(".")[-1] for item in labels}
        for crop, labels in dataset.items()
    }


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        while block := source.read(1024 * 1024):
            digest.update(block)
    return digest.hexdigest()


def main() -> None:
    argparse.ArgumentParser(description="Deduplicate and split Ghana CCMT raw images.").parse_args()
    report = acquire_and_prepare_ccmt_raw()
    fields = (
        "mirror_raw_rows",
        "exact_duplicate_rows",
        "unique_images_after_exact_dedup",
        "publisher_count_reconciled",
        "source_archive_sha256",
    )
    print(json.dumps({key: report[key] for key in fields}, indent=2))


if __name__ == "__main__":
    main()
