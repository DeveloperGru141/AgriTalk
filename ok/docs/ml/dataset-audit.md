# Initial dataset source audit: cassava and maize

**Status: review required; no training approved.** The project has not acquired either archive into the repository or independently enumerated archive contents. Public metadata is recorded separately from facts that still require file-level validation.

## Cassava Leaf Disease Classification (2020)

- **Publisher and context:** Makerere University AI Lab hosted the Kaggle competition. Its description reports 21,367 labeled images collected during a regular survey in Uganda; most were crowdsourced from farmers' gardens and annotated by NaCRRI experts in collaboration with Makerere AI Lab.
- **Classes:** cassava bacterial blight (`cbb`), cassava brown streak disease (`cbsd`), cassava green mottle (`cgm`), cassava mosaic disease (`cmd`), and healthy. This is five image-level classes.
- **Structure and counts:** Kaggle describes `train.zip`, `test.zip`, a sample submission, and `extraimages.zip` (12,595 unlabeled images) on the data page. The 21,367 figure is the publisher's labeled total, not a verified count of usable files per class. Exact extraction counts, corrupt files, and class balance have not been checked.
- **Rights:** Kaggle labels the data “Subject to Competition Rules.” The page reviewed here does not resolve permission for Agritalk's commercial product, redistribution, or derivative-model use. Treat those rights as unknown and use as blocked until the applicable terms and any required written permission are reviewed. No files were downloaded.
- **Quality, duplicates, and limits:** the real-farm capture context is useful, but labels remain image-level, not lesion boxes or expert diagnoses per individual plant. Community discussion includes unverified reports of mislabeled examples and duplicates; treat these as risk signals, not prevalence estimates. The 2019 Kaggle set and third-party merged copies create overlap risk. If permission is granted, hash exact duplicates and perceptual near-duplicates across all authorized sources before splitting. A leaderboard score is not field validation.
- **Geography:** Uganda collection is not representative evidence for Nigerian varieties, environments, phones, or disease prevalence. Independent Nigerian field evaluation and agronomist review would be required before farmer-facing use.

## Makerere University Maize Image Dataset (Harvard Dataverse DOI 10.7910/DVN/LPGHKK)

- **Publisher and context:** the original record identifies Makerere University contributors and the National Crops Resources Research Institute among the affiliations. It describes an image dataset created for maize crop status and disease diagnosis.
- **License:** the NLM Dataset Catalog record for the Harvard Dataverse DOI reports CC0 1.0 Universal. This is a strong reuse basis, but verify it against the original record and inspect the archive package for third-party content, embedded personal/location data, and any file-level notices before use.
- **Classes:** the catalog lists Healthy, Maize Streak Virus (MSV), and Maize Leaf Blight (MLB). Folder-to-label mapping and annotation definitions must be verified against the actual archive and data sheet.
- **Counts and structure:** a secondary dataset index reports 15,821 images and archive subdivisions, but this count has not been confirmed from the Dataverse files. The primary metadata available during this audit did not provide per-class file counts or an established train/validation/test split. Keep all counts null in the approved manifest until an archive inventory is performed.
- **Annotation and duplicates:** no direct image/annotation inspection has occurred. The package may contain differing annotation types and metadata; quantify missing labels, duplicates, and ambiguity per archive. Split by plant, capture session, or location where metadata supports it to reduce leakage.
- **Geography and evaluation:** the collection is Ugandan. It can support research only after archive validation and cannot establish performance on Nigerian farms. Require Nigerian external evaluation and calibrated abstention before field deployment.

## Acceptance gates before any training

1. Review exact license terms and record commercial, model-training, and redistribution permissions for the intended service.
2. Download only from the publisher's canonical source after the rights gate. Record URL, retrieval date, version, archive hashes, and notices in a data card.
3. Inventory archive paths, file formats, total and per-class counts; map every label to the publisher's definition; manually review a stratified sample with an agronomist.
4. Run corruption, exact-hash, and perceptual near-duplicate checks across all approved sources. Record exclusions and overlaps.
5. Establish group-aware splits and a separate Nigerian field test set. Lock the split before model selection; report per-class metrics, calibration, confidence intervals, and abstention behavior.
6. Update `ml/data/manifests/registry.json` with verified evidence and only then request review of training approval. The validator's approval fields are governance gates, not evidence by themselves.

## Sources

- [Kaggle 2020 Cassava competition overview](https://www.kaggle.com/competitions/cassava-leaf-disease-classification)
- [Kaggle 2020 Cassava data and license page](https://www.kaggle.com/competitions/cassava-leaf-disease-classification/data)
- [Kaggle 2019 Cassava data page](https://www.kaggle.com/c/cassava-disease/data)
- [Harvard Dataverse original maize dataset](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/LPGHKK)
- [NLM Dataset Catalog record for the maize dataset](https://datasetcatalog.nlm.nih.gov/dataset?q=0000114168)
- [DatasetNinja secondary archive metadata](https://datasetninja.com/makerere-university-maize)
