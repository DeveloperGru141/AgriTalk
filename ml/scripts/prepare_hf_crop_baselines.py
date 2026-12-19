"""Pin HF releases, sample them deterministically, remove near duplicates, and lock splits."""

from __future__ import annotations

import hashlib
import json
import random
import tarfile
from collections import Counter, defaultdict
from datetime import UTC, datetime
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

PROJECT_ROOT = Path(__file__).resolve().parents[2]
ML_ROOT = PROJECT_ROOT / "ml"
SEED = 42
MAX_PER_CLASS = 120

DATASETS: dict[str, dict[str, Any]] = {
    "cassava": {
        "id": "InriaXagriscienceFM/cassava_tapioca_cassava_leaf_disease_tamil_nadu_classificati",
        "revision": "75b2fca6506665ec164efb5f0a5e47ab9223f068",
        "files": ["data/train-00000-of-00001.parquet"],
        "license": "CC BY 4.0",
        "source_url": "https://data.mendeley.com/datasets/3832tx2cb2/1",
        "doi": "10.17632/3832tx2cb2.1",
        "labels": {
            0: "cassava_cb_cassava_blight",
            1: "cassava_cm_cassava_mosaic",
            2: "cassava_healthy_leaf",
        },
    },
    "maize": {
        "id": "InriaXagriscienceFM/maize_corn_corn_leaf_disease_detection",
        "revision": "ef1018c443a8c34d1460ad54268e74b9c5802b01",
        "files": [
            "data/train-00000-of-00004.parquet",
            "data/train-00001-of-00004.parquet",
            "data/train-00002-of-00004.parquet",
            "data/train-00003-of-00004.parquet",
        ],
        "license": "CC BY 4.0",
        "source_url": "https://data.mendeley.com/datasets/hmkd6nbngr/1",
        "doi": "10.17632/hmkd6nbngr.1",
        "labels": {
            0: "common_rust",
            1: "corn_leaf_blight",
            2: "gray_leaf_spot",
            3: "healthy",
            4: "insects_damage",
        },
    },
    "pepper": {
        "id": "Project-AgML/pepper_disease_pest_classification",
        "revision": "a93e9c80166a8e78039f41e826b519618d1239c8",
        "files": [
            "data/train-00000-of-00002.parquet",
            "data/train-00001-of-00002.parquet",
        ],
        "license": "CC BY 4.0",
        "source_url": "https://data.mendeley.com/datasets/tg3z7xxkdb/1",
        "doi": "10.17632/tg3z7xxkdb.1",
        "labels": {
            0: "alternaria_blotch",
            1: "brown_spot",
            2: "grey_spot",
            3: "mosaic",
            4: "rust",
        },
    },
}


def acquire_crop(crop: str) -> dict[str, Any]:
    dataset = DATASETS[crop]
    import pyarrow.parquet as parquet
    from huggingface_hub import hf_hub_download

    source_paths = [
        Path(
            hf_hub_download(
                repo_id=dataset["id"],
                filename=filename,
                repo_type="dataset",
                revision=dataset["revision"],
                cache_dir=ML_ROOT / "data/raw/hf-crop-baselines/hf-cache",
            )
        )
        for filename in dataset["files"]
    ]
    source_file_hashes = [sha256_file(path) for path in source_paths]

    positions_by_class: dict[int, list[tuple[int, int, int, int]]] = {
        label: [] for label in dataset["labels"]
    }
    class_counts: Counter[int] = Counter()
    global_row = 0
    parquet_files = [parquet.ParquetFile(path) for path in source_paths]
    for file_index, parquet_file in enumerate(parquet_files):
        for row_group in range(parquet_file.num_row_groups):
            labels = parquet_file.read_row_group(row_group, columns=["label"])["label"].to_pylist()
            for local_row, label_value in enumerate(labels):
                label = int(label_value)
                if label not in positions_by_class:
                    raise ValueError(f"Unexpected source label {label}.")
                positions_by_class[label].append((file_index, row_group, local_row, global_row))
                class_counts[label] += 1
                global_row += 1

    rng = random.Random(SEED)
    selected: list[tuple[int, int, int, int, int]] = []
    for label, positions in positions_by_class.items():
        if len(positions) < 3:
            raise ValueError(f"Source class {label} has fewer than three rows.")
        selected.extend(
            (file_index, row_group, local_row, row_index, label)
            for file_index, row_group, local_row, row_index in rng.sample(
                positions, min(MAX_PER_CLASS, len(positions))
            )
        )

    selected_by_group: dict[tuple[int, int], list[tuple[int, int, int]]] = defaultdict(list)
    for file_index, row_group, local_row, row_index, label in selected:
        selected_by_group[(file_index, row_group)].append((local_row, row_index, label))

    raw_root = ML_ROOT / "data/raw/hf-crop-baselines" / crop / "images"
    processed_root = ML_ROOT / "data/processed/hf-crop-baselines" / crop
    raw_root.mkdir(parents=True, exist_ok=True)
    for path in processed_root.glob("*/*/*"):
        if path.is_file():
            path.unlink()

    records: list[dict[str, Any]] = []
    for (file_index, row_group), selections in selected_by_group.items():
        table = parquet_files[file_index].read_row_group(row_group, columns=["image", "label"])
        for local_row, row_index, label in selections:
            image_value = table["image"][local_row].as_py()
            content = image_value.get("bytes") if isinstance(image_value, dict) else None
            if not isinstance(content, bytes) or not content:
                continue
            digest = hashlib.sha256(content).hexdigest()
            raw_path = raw_root / f"{digest}.jpg"
            raw_path.write_bytes(content)
            records.append(
                {
                    "row_index": row_index,
                    "label": label,
                    "source_sha256": digest,
                    "dhash": image_dhash(content),
                    "raw_path": raw_path,
                }
            )

    exact_unique: dict[str, dict[str, Any]] = {}
    for record in records:
        exact_unique.setdefault(record["source_sha256"], record)
    exact_duplicate_count = len(records) - len(exact_unique)
    retained = list(exact_unique.values())

    from agritalk_ml.data.validation.duplicates import near_duplicate_groups

    near_groups = near_duplicate_groups(
        {record["source_sha256"]: record["dhash"] for record in retained},
        max_hamming_distance=4,
    )
    record_by_hash = {record["source_sha256"]: record for record in retained}
    rejected_hashes: set[str] = set()
    group_by_hash: dict[str, str] = {}
    for group in near_groups:
        if len({record_by_hash[digest]["label"] for digest in group}) > 1:
            rejected_hashes.update(group)
        else:
            group_id = min(group)
            group_by_hash.update({digest: group_id for digest in group})
    retained = [record for record in retained if record["source_sha256"] not in rejected_hashes]
    for record in retained:
        record["group_id"] = group_by_hash.get(record["source_sha256"], record["source_sha256"])

    archive_path = raw_root / "selected-source-images.tar"
    with tarfile.open(archive_path, "w") as archive:
        for record in sorted(retained, key=lambda item: item["source_sha256"]):
            content = record["raw_path"].read_bytes()
            info = tarfile.TarInfo(f"{record['source_sha256']}.jpg")
            info.size = len(content)
            info.mtime = 0
            info.uid = info.gid = 0
            info.uname = info.gname = ""
            info.mode = 0o644
            archive.addfile(info, BytesIO(content))
    source_archive_sha256 = sha256_file(archive_path)

    grouped_by_class: dict[int, dict[str, list[dict[str, Any]]]] = defaultdict(
        lambda: defaultdict(list)
    )
    for record in retained:
        grouped_by_class[record["label"]][record["group_id"]].append(record)

    split_counts: Counter[str] = Counter()
    split_rows: list[dict[str, Any]] = []
    for label, groups in grouped_by_class.items():
        ordered_groups = list(groups.items())
        random.Random(f"{SEED}:{label}").shuffle(ordered_groups)
        train_end = int(len(ordered_groups) * 0.70)
        validation_end = int(len(ordered_groups) * 0.85)
        if train_end == 0 or validation_end == train_end or validation_end == len(ordered_groups):
            raise ValueError(f"Class {label} has too few independent groups for three splits.")
        for index, (group_id, group_records) in enumerate(ordered_groups):
            split = (
                "train" if index < train_end else "validation" if index < validation_end else "test"
            )
            for record in group_records:
                label_id = dataset["labels"][label]
                destination_dir = processed_root / split / label_id
                destination_dir.mkdir(parents=True, exist_ok=True)
                destination = destination_dir / f"{record['source_sha256'][:16]}.jpg"
                with Image.open(record["raw_path"]) as image:
                    resized = (
                        ImageOps.exif_transpose(image)
                        .convert("RGB")
                        .resize((256, 256), Image.Resampling.LANCZOS)
                    )
                    resized.save(destination, format="JPEG", quality=90, optimize=True)
                split_counts[split] += 1
                split_rows.append(
                    {
                        "path": destination.relative_to(ML_ROOT).as_posix(),
                        "source_row": record["row_index"],
                        "source_sha256": record["source_sha256"],
                        "source_label_id": label,
                        "source_label": label_id,
                        "split": split,
                        "duplicate_group": group_id,
                    }
                )

    split_manifest = {
        "schema_version": "1",
        "seed": SEED,
        "dataset_id": dataset["id"],
        "dataset_revision": dataset["revision"],
        "rows": sorted(split_rows, key=lambda row: row["source_sha256"]),
    }
    split_path = ML_ROOT / "data/splits/hf-crop-baselines" / f"{crop}.json"
    split_path.parent.mkdir(parents=True, exist_ok=True)
    split_bytes = json.dumps(split_manifest, sort_keys=True, indent=2).encode() + b"\n"
    split_path.write_bytes(split_bytes)

    report = {
        "schema_version": "1",
        "crop": crop,
        "dataset_id": dataset["id"],
        "dataset_revision": dataset["revision"],
        "source_url": dataset["source_url"],
        "doi": dataset["doi"],
        "license": dataset["license"],
        "acquired_at": datetime.now(UTC).isoformat(),
        "source_files": [
            {"path": filename, "sha256": digest}
            for filename, digest in zip(dataset["files"], source_file_hashes, strict=True)
        ],
        "source_rows": global_row,
        "source_class_counts": {str(label): count for label, count in sorted(class_counts.items())},
        "sampled_rows": len(selected),
        "invalid_or_missing_images": len(selected) - len(records),
        "exact_duplicate_images": exact_duplicate_count,
        "near_duplicate_images_excluded": len(rejected_hashes),
        "used_images": len(split_rows),
        "used_class_counts": {
            dataset["labels"][label]: sum(
                1 for row in split_rows if row["source_label_id"] == label
            )
            for label in dataset["labels"]
        },
        "split_counts": dict(sorted(split_counts.items())),
        "source_archive_path": archive_path.relative_to(ML_ROOT).as_posix(),
        "source_archive_sha256": source_archive_sha256,
        "split_manifest_path": split_path.relative_to(ML_ROOT).as_posix(),
        "split_manifest_sha256": hashlib.sha256(split_bytes).hexdigest(),
        "preprocessing": (
            "EXIF correction, RGB conversion, Lanczos resize to 256x256, JPEG quality 90"
        ),
        "split_method": (
            "fixed revision; deterministic class sampling; exact SHA-256 and dHash <=4 "
            "groups held within split"
        ),
        "rows": split_manifest["rows"],
    }
    report_path = ML_ROOT / "reports/hf-crop-baselines" / f"{crop}-dataset-manifest.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return report


def image_dhash(content: bytes) -> int:
    from io import BytesIO

    with Image.open(BytesIO(content)) as image:
        pixels = list(
            ImageOps.exif_transpose(image)
            .convert("L")
            .resize((9, 8), Image.Resampling.LANCZOS)
            .get_flattened_data()
        )
    value = 0
    for row in range(8):
        for column in range(8):
            value = (value << 1) | int(pixels[row * 9 + column] > pixels[row * 9 + column + 1])
    return value


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


if __name__ == "__main__":
    for crop_name in ("cassava", "maize", "pepper"):
        result = acquire_crop(crop_name)
        print(
            json.dumps(
                {
                    "crop": crop_name,
                    "source_rows": result["source_rows"],
                    "used_images": result["used_images"],
                    "class_counts": result["used_class_counts"],
                    "split_counts": result["split_counts"],
                    "source_archive_sha256": result["source_archive_sha256"],
                }
            ),
            flush=True,
        )
