# Agritalk ML foundation

Independent Python package for dataset governance, image validation and preprocessing, training/evaluation interfaces, model metadata, and the vision service contract. This is infrastructure only: there is no trained model or prediction endpoint, and both initial datasets remain blocked from training.

## Environment and commands

Requires Python 3.12–3.14. `uv.lock` locks development and serving dependencies; optional `training` dependencies (PyTorch, pandas, MLflow) are intentionally separate from the small unit-test environment.

```bash
cd ml
uv sync --extra dev --extra serve
uv run pytest
uv run ruff check .
```

Do not install `.[training]` or begin training until the dataset audit records have been reviewed and each source has explicit permission, archive inventory, duplicate analysis, and a defensible split plan. Regenerate the lock with `uv lock` after changing dependency declarations. The training extra is not synced by default because model training is prohibited until governance approval.

## Dataset governance

`data/manifests/registry.json` is the source register. `approved_for_training` is false for all candidates and validation rejects training approval until licensing, commercial-use permission, labeled counts, and per-class counts are resolved. The current source audit is [dataset-audit.md](../docs/ml/dataset-audit.md). Do not download restricted material into this repository.

Dataset inspection currently covers decodability, file size, image dimensions, SHA-256 exact duplicates, EXIF orientation, and alpha compositing. Perceptual duplicate detection, annotator review, group-aware splits, and population-shift evaluation remain future work.

## Inference contract

The versioned schemas in `src/agritalk_ml/contracts/vision_v1.py` define request metadata, abstention, image-quality status, production model identity, and errors. The cross-service transport and security plan is in [vision-inference-contract.md](../docs/architecture/vision-inference-contract.md). No placeholder inference service is provided.
