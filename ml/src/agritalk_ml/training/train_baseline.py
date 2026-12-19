from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from agritalk_ml.registry.snapshots import write_evaluation_snapshot
from agritalk_ml.training.transfer import train_mobilenet_v3_small


def main() -> None:
    parser = argparse.ArgumentParser(description="Run an experimental MobileNetV3 crop baseline.")
    parser.add_argument("--crop", choices=("cassava", "maize", "pepper"), required=True)
    parser.add_argument("--dataset-root", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--dataset-id", required=True)
    parser.add_argument("--dataset-version", required=True)
    parser.add_argument("--dataset-sha256", required=True)
    parser.add_argument("--split-manifest", type=Path, required=True)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--epochs", type=int, default=4)
    parser.add_argument("--batch-size", type=int, default=24)
    args = parser.parse_args()

    report = train_mobilenet_v3_small(
        dataset_root=args.dataset_root,
        crop=args.crop,
        output_dir=args.output_dir,
        seed=args.seed,
        epochs=args.epochs,
        batch_size=args.batch_size,
    )
    split_hash = hashlib.sha256(args.split_manifest.read_bytes()).hexdigest()
    metrics = report["test"]
    scalar_metrics = {
        "accuracy": float(metrics["accuracy"]),
        "macro_f1": float(metrics["macro_f1"]),
        "loss": float(metrics["loss"]),
    }
    write_evaluation_snapshot(
        artifact_path=args.output_dir / "best_state.pt",
        snapshot_path=args.output_dir / "snapshot.json",
        model_id=f"agritalk-{args.crop}-mobilenet-v3-small",
        version="0.1.0",
        crop=args.crop,
        architecture="MobileNetV3-Small transfer learning",
        dataset_id=args.dataset_id,
        dataset_version=args.dataset_version,
        dataset_archive_sha256=args.dataset_sha256,
        split_manifest_sha256=split_hash,
        preprocessing_version="imagenet-mobilenet-v3-small-v1",
        seed=args.seed,
        evaluation_metrics=scalar_metrics,
    )
    print(json.dumps({"stage": "experimental", "crop": args.crop, "test": metrics}, indent=2))


if __name__ == "__main__":
    main()
