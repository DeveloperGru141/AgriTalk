# Agritalk crop dataset acquisition audit

**Audit status (19 December 2026): no crop model is production-approved.** Experimental baselines have been trained for cassava, maize and pepper. Source records, downloaded-file inventory, checksums, label namespaces and blockers are tracked under `ml/data/manifests/` and `ml/reports/`. Image payloads remain outside Git under the ignored `ml/data/raw/` directory.

## Approved candidates and findings

| Candidate | Canonical version and rights | Files, counts and labels | Audit decision |
|---|---|---|---|
| Ghana Crop Pest and Disease (CCMT) | Mendeley DOI `10.17632/bwh3zbpkpv.1`, version 1, published 2023-04-26. Publisher declares CC BY 4.0. | Publisher says 24,881 raw images (cashew 6,549; cassava 7,508; maize 5,389; tomato 5,435), 22 crop-specific classes, collected on Ghana farms and validated by plant virologists. Separate augmented fold has 102,976 images. HF mirror `Project-AgML/crop_pest_disease_classification` declares 25,170 raw rows, 289 above the publisher count. The acquisition is pinned to raw commit `362ddaeb3704c7edbaec23421b484b50a4d085d6`, which contains `train-00000-of-00003.parquet`, `train-00001-of-00003.parquet`, and `train-00002-of-00003.parquet` (repository page sizes about 492/410/433 MB; exact API-listed total 1,334,795,048 bytes). The mirror declares 105,252 augmented rows, 2,276 above the publisher count. The mirror lists raw class totals, but not crop-specific healthy counts in its card. Its separate augmented configuration is excluded. Transfer attempts were stopped after very low throughput; no complete raw shard was acquired. | Block training until the 289-row difference is reconciled and raw images pass integrity, exact/near-duplicate, label and split checks. Never count augmented images as independent examples. Ghana results do not establish Nigerian performance. |
| Makerere Cassava Image Dataset | Harvard Dataverse DOI `10.7910/DVN/T4RB0B`, version 1, released 2022-10-05. API record says CC0 1.0; the downloaded datasheet says CC BY without version. | Datasheet declares 15,000 JPEG images, 5,000 each for Healthy, Cassava Brown Streak Disease (CBSD), and Cassava Mosaic Disease (CMD). Uganda farmer gardens across Central, Eastern, Northern and Western regions. Nine RAR archives plus a PDF datasheet. No fixed split. Some earlier images lack plant age/variety. | **Blocked** pending publisher license clarification and archive-level checksum/extraction/count validation. Archive transfer attempts were stopped after timeouts; incomplete partials remain resumable under ignored `ml/data/raw/`. GPS/date metadata must not be model input or exposed in reports. |
| Makerere Maize Image Dataset | Harvard Dataverse DOI `10.7910/DVN/LPGHKK`, version 2, released 2022-10-05. API record says CC0 1.0; the downloaded datasheet says CC BY without version. | Datasheet declares 15,821 images: Healthy 5,326, Maize Streak Virus (MSV) 5,216, Maize Leaf Blight (MLB) 5,279. Uganda farm imagery, captured by mobile phones. Six RAR archives plus a PDF datasheet. No fixed split. | **Blocked** pending publisher license clarification and archive-level checksum/extraction/count validation. Archive transfer attempts were stopped after timeouts; incomplete partials remain resumable under ignored `ml/data/raw/`. Do not use Uganda performance as Nigerian field validation. |
| PlantVillage | Original `spMohanty/PlantVillage-Dataset` GitHub repository. The 2015 original release paper reports 54,309 images from US experimental research stations and says trained algorithms carry the dataset license. The current repository README documents 54,306 images, 14 crop species and 26 diseases. Its `README_HF.md` declares CC BY-SA 3.0 and reports a color split of 43,596 train plus 10,709 test (54,305 total). These count definitions differ by one to four images and require commit-pinned reconciliation. The paper says multiple views were taken per physical leaf, commonly 4–7. The current `master` revision has not been pinned. | The repository contains `raw/color`, `raw/grayscale`, `raw/segmented`, `leaf_grouping` metadata and scripts. README_HF describes 38 classes, a grouped 80/20 train/test split, and `leaf_id` values to keep multiple captures of one physical leaf together. Color, grayscale and segmented variants are related views and must not cross splits. | Hold; do not train or redistribute until licensing and derived-model obligations are resolved and a pinned Git commit/file manifest is recorded. Controlled-background domain shift also limits field relevance. |
| Pepper Disease Pest Classification (used for experimental baseline) | Hugging Face `Project-AgML/pepper_disease_pest_classification`, pinned commit `a93e9c80166a8e78039f41e826b519618d1239c8`; card declares CC BY 4.0 and cites Mendeley DOI `10.17632/tg3z7xxkdb.1`. | Card reports 26,377 images from field environments in Shouguang City, China, collected 2022–2023 using a fixed capture platform. Five classes: Alternaria_Boltch, Brown_Spot, Grey_spot, Mosaic, Rust. No healthy category and no supplied evaluation split. A balanced 600-image sample had one exact duplicate removed; 599 images were split 416/88/95. | Used only for an experimental baseline. It cannot decide whether a pepper plant is healthy. The source has no Nigerian validation and no documented annotator adjudication. Full-source duplicate audit remains incomplete. |
| Pepper Bell Leaf Disease (higher-coverage candidate, not used) | Mendeley Data DOI `10.17632/w9drvtxg9g.1`, version 1, published 2026-05-23. Record declares CC BY 4.0. | Record declares 9,283 Capsicum annuum leaf images across Bacterial Spot, Cercospora Leaf Spot, Healthy, Leaf Curl, Nutrition Deficiency and Powdery Mildew. Per-class counts, geography, capture conditions and archive structure were not available in the inspected record. A direct public API download attempt returned HTTP 403. | Candidate only. Prefer auditing this archive for a future pepper baseline because it includes healthy leaves; do not use until actual archive, counts, labels and duplicates are inspected. |

## Label policy

`ml/data/manifests/label-mappings.json` contains separate mappings scoped to each publisher and crop. Cassava, maize and tomato labels are not merged across sources merely because their names look similar. Source spellings are preserved alongside internal IDs. The Ghana tomato source spelling `verticulium wilt` is retained as published; it is not silently corrected to another source's taxonomy. Cross-source class equivalence requires agronomist review and explicit documentation.

## Nigerian validation

Nigerian farm photos are a separate evaluation set. `ml/src/agritalk_ml/data/validation/nigerian_field.py` accepts only records with documented consent, verified labels, validation-only rights, source/crop-scoped labels and an `external_test` split; it rejects exact duplicates and image/group overlap with training. It stores pseudonymous consent/reviewer references and coarse optional state only; do not add names, contact details or GPS. Unit tests cover those gates. No Nigerian images have been collected or ingested, and no Nigerian field performance claim is available. No result from Ghana, Uganda or PlantVillage should be described as Nigerian field reliability.

The previously rejected Nigeria four-crop Hugging Face dataset remains explicitly marked `rejected` in the registry and must not be downloaded or used.

## Data engineering and training gates

The ML package implements raw-source acquisition inventories, SHA-256/MD5 verification, image decode/integrity checks, exact and perceptual duplicate grouping, source-scoped label validation, deterministic group splits, preprocessing, and experimental PyTorch MobileNetV3 Small training with per-class precision/recall/F1 and confusion matrices. The CCMT pipeline will emit a reproducible split manifest and data-quality report after raw shards are acquired. Makerere manifests will be generated only after archive contents can be extracted and validated.

A dataset may proceed to an experimental baseline only after all of these hold:

1. The exact downloadable source revision, license, intended use and archive hashes are recorded without conflicts.
2. Publisher-declared counts are reconciled against extracted images, invalid files and duplicate exclusions.
3. Every image has an allowed source label; ambiguous or conflicting duplicate labels are excluded and reported.
4. Exact and perceptual duplicates are grouped before splitting. No group may cross train, validation and test.
5. Preprocessing and the final manifests are reproducible from source checksums and a fixed seed.
6. Evaluation reports include per-class precision, recall, F1, confusion matrices, class counts, source splits and limitations. Independent-source evaluation is reported separately.

A passing training metric does not approve production use. Models remain experimental until Nigerian field evaluation, consent/rights checks, calibration, abstention behavior and agronomist review are complete.

## Current operational blockers

- Ghana publisher count (24,881) and HF raw mirror rows (25,170) differ by 289. The original Mendeley file download requires access credentials, so the current mirror cannot by itself resolve either raw or augmented count discrepancy. No complete image shard was acquired from the mirror in this environment.
- Makerere's archive datasheets conflict with the Dataverse API license metadata (CC BY, version unspecified, versus CC0 1.0). Publisher clarification is required before training.
- Makerere RAR archive extraction and archive-level counts are pending. Only datasheet PDFs completed download; two RAR transfers left small resumable partials after severe throttling. The source datasheet counts are publisher-declared, not yet file-verified.
- PlantVillage sources report 54,309 (original release paper), 54,306 (current repository README), and 54,305 (README_HF color split). Product acceptance of CC BY-SA 3.0 model share-alike terms and a pinned source commit remain unresolved.

## Lower-friction MVP candidate

The [Cassava Leaf Disease Dataset, Mendeley v1](https://data.mendeley.com/datasets/3832tx2cb2/1) is a simpler single-crop candidate to inspect next: the publisher page identifies three image-level classes (healthy, cassava bacterial blight, cassava mosaic virus), 512×512 RGB field images captured in commercial fields in western Tamil Nadu, India, and a CC BY 4.0 license. This avoids the multi-source label mapping problem for a first pipeline demonstration. The landing page does not expose archive file names, image counts, split definitions, or annotation workflow in the browser view; those remain unverified until the archive is downloaded and inventoried. It is therefore a candidate for an experimental pipeline run only, not approved data and not a basis for Nigerian diagnosis claims.

For maize, the [CornLeafDiseaseCollection, Mendeley v1](https://data.mendeley.com/datasets/w56xxnykcc/1) is a smaller candidate: its publisher reports 1,079 images in five named folders and CC BY 4.0. Images are from three experimental plantations in Manabí, Ecuador and were captured with one smartphone at a consistent 15–20 cm distance. Per-class counts, annotation validation, archive layout and split metadata are not exposed in the landing page. Keep its labels source-specific and treat it as a pipeline smoke dataset, not evidence of Nigerian field performance.

## Primary source links

- [Ghana CCMT Mendeley record](https://data.mendeley.com/datasets/bwh3zbpkpv/1)
- [Project-AgML CCMT mirror](https://huggingface.co/datasets/Project-AgML/crop_pest_disease_classification)
- [Makerere dataset portal](https://air.ug/?page_id=3464)
- [Makerere cassava Dataverse record](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/T4RB0B)
- [Makerere maize Dataverse record](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/LPGHKK)
- [Cassava Leaf Disease Dataset, Mendeley v1](https://data.mendeley.com/datasets/3832tx2cb2/1)
- [PlantVillage original GitHub repository](https://github.com/spMohanty/PlantVillage-Dataset)
- [PlantVillage repository data card and declared license](https://github.com/spMohanty/PlantVillage-Dataset/blob/master/README_HF.md)
- [Original PlantVillage release paper](https://arxiv.org/abs/1511.08060)
