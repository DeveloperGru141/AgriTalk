# Rapid crop model baselines

**Run date:** 19 December 2026
**Purpose:** Demonstrate that AgriTalk's data-to-model pipeline can acquire a pinned source, validate and group images, train a model, and produce a held-out evaluation snapshot. These are experimental engineering baselines, not farmer-facing diagnosis models.

## Results

| Crop | Pinned source rows | Images used | Train / validation / test | Accuracy | Macro F1 |
|---|---:|---:|---:|---:|---:|
| Cassava | 228 | 228 | 158 / 34 / 36 | 0.972 | 0.976 |
| Maize | 12,395 | 600 (120 per class) | 420 / 90 / 90 | 0.789 | 0.750 |
| Pepper | 26,377 | 599 (one exact duplicate removed) | 416 / 88 / 95 | 0.758 | 0.752 |

All three use two epochs of ImageNet-initialized MobileNetV3-Small transfer learning, CPU execution, seed 42, validation macro-F1 checkpoint selection, and deterministic 70/15/15 grouped splits. Test scores were calculated once after checkpoint selection. The cassava release had no detected exact or near duplicates. The maize check covers its 600-row sample, not the full source. The pepper sample had one exact duplicate removed and no cross-label near duplicates; it is not a full-source audit.

## Cassava

Source: [pinned Hugging Face release](https://huggingface.co/datasets/InriaXagriscienceFM/cassava_tapioca_cassava_leaf_disease_tamil_nadu_classificati/tree/75b2fca6506665ec164efb5f0a5e47ab9223f068), adapted from the [Mendeley v1 record](https://data.mendeley.com/datasets/3832tx2cb2/1). The source declares CC BY 4.0 and describes handheld 512×512 field images from western Tamil Nadu, India. The pinned HF release contains 228 images: cassava blight 49, cassava mosaic 88, and healthy leaves 91. No official split or annotator adjudication details were provided in the inspected source card.

Test confusion matrix (rows are actual classes, columns predicted; order: blight, mosaic, healthy):

```text
[[8, 0, 0],
 [0,13, 1],
 [0, 0,14]]
```

The test set has only 36 images (8, 14, 14 per class). The 0.972 accuracy is a small same-source split result; it does not establish performance on Nigerian cassava, farm-phone images, or new locations.

## Maize

Source: [pinned Hugging Face release](https://huggingface.co/datasets/InriaXagriscienceFM/maize_corn_corn_leaf_disease_detection/tree/ef1018c443a8c34d1460ad54268e74b9c5802b01), adapted from the [Mendeley v1 record](https://data.mendeley.com/datasets/hmkd6nbngr/1). The source declares CC BY 4.0. The Mendeley page describes about 17,000 images collected from field observations and public repositories, while the pinned HF release contains 12,395 rows. This count and source-image provenance discrepancy remains unresolved. The HF release's measured class counts are: Common Rust 3,024; Corn Leaf Blight 3,338; Gray Leaf Spot 2,395; Healthy 1,859; Insects Damage 1,779. Collection country and annotator adjudication are not established.

The balanced engineering subset uses 120 images per class. Test confusion matrix (rows and columns in the preceding order):

```text
[[16, 0, 2, 0, 0],
 [ 0, 2,16, 0, 0],
 [ 0, 0,18, 0, 0],
 [ 0, 0, 0,18, 0],
 [ 0, 0, 0, 1,17]]
```

Corn Leaf Blight recall is only 0.111 (2 of 18 test images); do not use this model for farmer guidance. The source mixes field and repository imagery and has no geographic validation split.

## Pepper

Source: pinned [Hugging Face Project-AgML release](https://huggingface.co/datasets/Project-AgML/pepper_disease_pest_classification/tree/a93e9c80166a8e78039f41e826b519618d1239c8), citing [Mendeley Data](https://data.mendeley.com/datasets/tg3z7xxkdb/1). The card declares CC BY 4.0 and describes 26,377 field RGB images collected in Shouguang City, China, during 2022–2023 with a fixed capture platform. Source counts are Alternaria_Boltch 5,343; Brown_Spot 5,655; Grey_spot 4,810; Mosaic 4,875; Rust 5,694. The card does not document label adjudication or provide a ready evaluation split. The sampled test split is from the same source and collection context, not an independent field evaluation.

This release has **no healthy class**. It can only rank its five supplied labels and cannot assess whether a plant is healthy. We preserve the publisher taxonomy; the source spelling `Alternaria_Boltch` is normalized to the internal display label `alternaria_blotch` in the explicit mapping. Confusion matrix (rows/columns in that order):

```text
[[ 8, 0, 6, 0, 5],
 [ 0,19, 0, 0, 0],
 [ 6, 2,11, 0, 1],
 [ 0, 0, 1,16, 1],
 [ 1, 0, 0, 0,18]]
```

The Mendeley record [Pepper Bell Leaf Disease](https://data.mendeley.com/datasets/w9drvtxg9g/1) declares 9,283 images across six classes including healthy under CC BY 4.0, but its downloadable archive could not be retrieved from this environment (public API returned HTTP 403). It was not substituted into this training run.

## Reproducibility and artifacts

- Acquisition manifests, pinned revisions, complete source-shard hashes, class counts, sampled image hashes, grouped split manifests, and preprocessing details are in `ml/reports/hf-crop-baselines/` and `ml/data/splits/hf-crop-baselines/`.
- Machine-readable metrics and immutable model snapshots are in `ml/reports/crop-baselines/`.
- Training-run artifacts remain in ignored `ml/artifacts/crop-baselines/{cassava,maize,pepper}/0.1.0/`. The byte-identical versioned inference packages—including `best_state.pt`, `classes.json`, and `snapshot.json`—are now committed under `ml/models/crop-baselines/{cassava,maize,pepper}/0.1.0/` so a fresh checkout can load them without retraining. The integration suite exercises those packaged paths. The combined checkpoints add about 18 MB.
- Image inputs are resized to 256×256 before the training loader applies the MobileNet ImageNet transform. The training code uses validation macro-F1 for checkpoint selection.

## Decision

The training pipeline ran and produced auditable snapshots. All three models remain experimental because the datasets have unresolved label/source limitations, no independent Nigerian evaluation exists, and no agronomist has reviewed their outputs. Their outputs are now available through the authenticated experimental backend inference route; they are not production diagnoses or treatment recommendations. Pepper scores must be treated as disease-label ranking only because the dataset has no healthy class. AgriTalk's agent remains responsible for investigation and case persistence; it must not turn these scores into diagnosis or treatment guidance.
