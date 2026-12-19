# Agritalk ML foundation

Independent Python package for dataset acquisition/governance, image integrity and duplicate checks, reproducible group splitting, preprocessing, transfer-learning baselines, evaluation snapshots, model metadata, and the vision service. It also contains speech evaluation utilities for normalized WER, crop-term recall and speaker-held-out splits. Three experimental checkpoints exist locally and are served behind a token-authenticated FastAPI endpoint. See [baseline results](../docs/ml/crop-baseline-evaluation.md).

## Environment and commands

Requires Python 3.12–3.14. `uv.lock` locks development, data-audit and training dependencies. The demo training used a temporary Python 3.14 CPU environment outside the repository; runtime details and exact pinned sources are recorded in manifests and snapshots.

```bash
cd ml
uv sync --extra dev --extra serve
uv run pytest
uv run ruff check .
```

For a full local audit, sync `--extra data-audit`; to prepare the transfer-learning runtime, add `--extra training`. Regenerate the lock with `uv lock` after changing dependency declarations.

## Dataset governance

`data/manifests/registry.json` is the source and rights register. `approved_for_training` is false for all candidates; the previously rejected Nigeria four-crop HF dataset remains `rejected`. The current source audit is [dataset-audit.md](../docs/ml/dataset-audit.md), with a machine-readable inventory in `reports/dataset-acquisition-inventory.json` and quality status in `reports/dataset-quality-audit.json`.

Acquisition commands write only to ignored `data/raw/` and tracked reports to `reports/`:

```bash
uv run python -m agritalk_ml.data.acquisition.dataverse --download-datasheets
uv run python -m agritalk_ml.data.acquisition.dataverse --download-archives
uv run python -m agritalk_ml.data.acquisition.huggingface
uv run python -m agritalk_ml.data.acquisition.ccmt
```

The Ghana downloader selects only the `raw` Parquet configuration and pins file URLs to raw commit `362ddaeb3704c7edbaec23421b484b50a4d085d6`. It never selects the augmented configuration. Dataverse downloads are checked against publisher MD5 values and recorded with local SHA-256 values. Image validation, exact SHA-256 deduplication, dHash connected-component grouping, source-scoped labels, deterministic group splits, and a CCMT data-quality report are implemented and unit tested. No original-image split is approved until publisher counts and source rights reconcile. Nigerian field validation has a separate metadata validator in `data/validation/nigerian_field.py`; it requires consent and verified labels and rejects overlap with training sources.

## Training and evaluation

`training/transfer.py` provides an experimental MobileNetV3-Small transfer baseline. It selects checkpoints by validation macro-F1 and writes per-class precision, recall, F1, confusion matrix and test metrics. `training/train_baseline.py` writes a versioned immutable snapshot that includes source archive and locked split hashes. Three two-epoch CPU baselines were trained for the prototype using pinned Hugging Face datasets and locked splits. Results remain weak evidence; maize corn leaf blight recall is 0.111 and pepper training data has no healthy class. Read the [evaluation and limitations](../docs/ml/crop-baseline-evaluation.md) before using model output.

`registry/snapshots.py` hashes model artifacts and records the dataset archive hash, locked split-manifest hash, preprocessing version, seed, and evaluation metrics in immutable JSON snapshots. It refuses tuning comparisons when either the source archive or locked split differs. Snapshot JSON and the three versioned MobileNetV3-Small checkpoint packages are tracked under `models/crop-baselines/` so a fresh clone can run inference without retraining. Dataset images, raw data and temporary training outputs remain ignored. These small baseline weights add about 18 MB to Git; they are experimental and are not production approved.

The speech metrics are scoring utilities only; they do not claim any provider's accuracy. The draft agricultural vocabulary prompts are in `data/speech/agricultural-pidgin-vocabulary.json`; they are authored text awaiting local speaker review, not an ASR benchmark. Build a consented benchmark with speaker-held-out partitions, agreed Pidgin orthography, regional and microphone diversity, and manually reviewed crop/symptom terms before comparing Groq Whisper or another provider. Farmer memory remains explicit, confirmed API context; private conversation memories are not training data for a shared or per-farmer model.

## Inference service

Copy `.env.example` to `.env.local`, then set `AGRITALK_ML_SERVICE_TOKEN` to the same random value as `VISION_SERVICE_TOKEN` in `api/.env.local` (at least 32 characters). The API should use `VISION_SERVICE_URL=http://127.0.0.1:8001`.

Run the local service from `ml/`; the tracked model packages are the default and can also be selected explicitly:

```bash
uv run --no-sync python -m uvicorn agritalk_ml.inference.service:app_from_environment --factory --env-file .env.local --host 127.0.0.1 --port 8001
```

The Next.js API accepts authenticated `multipart/form-data` with `crop` and `image`, enforces a 10 MB cap and per-user quota, hashes the image, then forwards only the bytes and minimal metadata to this service using a separate server-only token. The service verifies that token, the image hash and the checkpoint hash against its snapshot before inference. Responses use `experimental_prediction`, uncalibrated scores and explicit limitations. They must not be rendered as diagnoses. The pepper response specifically warns that no healthy class is represented.
