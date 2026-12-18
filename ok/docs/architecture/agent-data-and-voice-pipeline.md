# Agritalk agent, agricultural data, RAG, and voice plan

**Status:** working plan for the hackathon MVP. Provider and diagnosis choices remain subject to evaluation; this document does not claim that a model or dataset is validated for Agritalk.

## 1. Keep the request path bounded

```text
Flutter report + optional photo/audio
  → API validates request and derives authenticated farmer context
  → conditional tools: transcription / image quality and observations / profile / evidence retrieval
  → deterministic safety and supported-scope checks
  → one structured outcome: ask one useful question, return a qualified assessment, or refer
  → save case and agreed follow-up
```

The model may suggest tools, but the TypeScript harness decides whether each tool is allowed and validates each result. The model does not write directly to Supabase. Keep a developer trace of tool names, inputs after redaction, validated outputs, source IDs and policy decisions; never log raw audio, private image URLs, access tokens or hidden reasoning.

For the current demo, the profile is stored on the device and visibly marked as a demo. It is not sent as an asserted farmer ID. The authenticated profile API and RLS migration are the path for real per-farmer backend context after Supabase Auth is configured.

## 2. Farmer context

Start with only:

- preferred answer language (`pidgin` or `english`);
- selected crops;
- optional state and LGA/community;
- later, when a diagnosis needs it: crop stage, water access, farm-size band and relevant constraints.

The profile can select wording, retrieval filters and the next clarification question. It must not increase a diagnosis score or override current symptoms, image evidence, validated coverage or retrieved sources.

## 3. Crop-image model and dataset plan

**Product context scope:** cassava, maize, tomato and pepper are the four crops currently prioritized for RAG and personalization. The first image-model dataset audit is limited to cassava and maize. Neither is cleared for training or diagnosis; tomato and pepper have no model pipeline yet. Product crop selection does not imply vision coverage.

### Candidate data, with limits

The initial audit decision and evidence status are tracked in [dataset-audit.md](../ml/dataset-audit.md) and `ml/data/manifests/registry.json`. In particular, the cassava Kaggle source is blocked pending rights review; maize is only a candidate until the original archive is inspected. Do not start training from the general candidate leads below.

- **Cassava:** the Makerere / NaCRRI cassava competition corpus is field/garden imagery from Uganda and is useful as an external baseline, not Nigerian validation. [Dataset](https://www.kaggle.com/c/cassava-leaf-disease-classification/). A separate 2,756-image cassava study also used in-field images from IITA experimental fields in Tanzania, so it is geographically distinct from Nigerian smallholder data. [Study](https://pmc.ncbi.nlm.nih.gov/articles/PMC5663696/)
- **Maize:** PlantVillage contains maize leaf classes but uses controlled imagery; use only for a preliminary baseline. NAERLS' maize bulletin is a Nigeria-focused text source for RAG, not an image-label dataset. [PlantVillage paper](https://arxiv.org/abs/1511.08060), [NAERLS bulletin](https://naerls.gov.ng/wp-content/uploads/2022/11/MAIZE-Production-Marketing-Processing-Utilization-In-Nigeria.pdf)
- **Tomato:** the TomatoEbola dataset reports 326 healthy/infected images from three farms in Yobe State and a CC BY 4.0 license. It is Nigeria-relevant but too small and coarse-labeled to establish disease-class performance; consider it for an external local benchmark after checking the data and annotations. [Dataset DOI](https://doi.org/10.5281/zenodo.13324917), [NLM catalog record](https://datasetcatalog.nlm.nih.gov/dataset?q=0002167135)
- **Pepper:** PlantVillage's pepper classes are bell pepper. Do not assume that those labels or images transfer to the local pepper varieties represented by farmers; first define the crop varieties and symptom labels with an agronomist. [PlantVillage dataset copy](https://github.com/spMohanty/PlantVillage-Dataset)
- **Cross-crop lead requiring audit:** a Hugging Face dataset card claims a cleaned Nigeria crop disease set with cassava, maize, pepper and tomato examples, but the viewer currently fails and the card alone does not establish collection sites, label adjudication, farm-level split integrity or source-image rights. Audit the files, provenance and license before use; do not treat its reported split as independently verified. [Dataset card](https://huggingface.co/datasets/LaaGee/nigeria-crop-disease-dataset-v2)
- **PlantVillage and PlantDoc:** PlantVillage is useful for controlled-image baselines but not field validation. PlantDoc offers more varied backgrounds, but its images and labels require provenance and reuse-rights review before use. [PlantVillage paper](https://arxiv.org/abs/1511.08060), [PlantDoc paper](https://arxiv.org/abs/1911.10317), [PlantDoc repository](https://github.com/pratikkayal/PlantDoc-Dataset)

These are candidate sources, not an endorsed training bundle. Dataset quality needs to be judged per crop, condition and capture setting; image counts or a dataset title containing “Nigeria” are not validation evidence.

### Build a Nigeria-relevant evaluation set

1. Define a label taxonomy for the current cassava and maize audit candidates with a Nigerian agronomist. Add tomato or pepper only after source discovery and a separate rights and quality review. Keep disease, pest, nutrient, abiotic stress and unknown/unsupported outcomes distinct; do not force one crop to share another crop's classes.
2. Audit candidate datasets before ingestion: source URLs, farm/country, capture conditions, label method/adjudicator, duplicates, train/test leakage, license and ability to redistribute/use commercially. Keep a manifest and checksums; quarantine unresolved sources.
3. Collect Nigerian field images with farmer consent and an extension/agronomy annotation workflow. Record crop/variety where known, condition label, plant part, growth stage, state/LGA when volunteered, capture date, device/context, labeler and adjudication status. Do not collect GPS by default.
4. Keep `healthy`, `other/unsupported`, low-quality and ambiguous cases. The model needs a safe way to say that an image is not covered or not clear enough.
5. Split by farm, capture session and source before augmentation. Near-duplicate photos and images from one farm must not cross train/validation/test boundaries. Keep a Nigeria-held-out field set for release evaluation.
6. Report per-class precision/recall, confusion, calibration, image-quality rejection and performance by crop, state/region and capture conditions. A single random-split accuracy number is not release evidence.
7. Start the vision tool with image quality and visible observations. Expose a disease label only for classes that pass a pre-agreed held-out evaluation and agronomy review.

For the first four crops, candidate Nigerian RAG sources include [IITA's cassava guide](https://www.iita.org/wp-content/uploads/2016/06/Growing_cassava_in_Nigeria.pdf), the [NAERLS maize bulletin](https://naerls.gov.ng/wp-content/uploads/2022/11/MAIZE-Production-Marketing-Processing-Utilization-In-Nigeria.pdf), [NAERLS tomato guidance](https://naerls.gov.ng/wp-content/uploads/2022/11/Heat-Tolerant-Tomato-Production-Under-Irrigation.pdf), and [NAERLS pepper guidance](https://naerls.gov.ng/wp-content/uploads/2022/11/Irrigated-Pepper-Production.pdf). Review publication date, agronomic validity, reuse terms and pesticide content before ingestion. These documents are not training labels; image labels require a separate review process.

## 4. Curated agricultural RAG

### Source registry

Every source record should keep title, publisher, canonical URL or document reference, publication date if known, retrieval date, crop/condition/region tags, license or reuse status, reviewer, reviewed date, version and active/superseded status. Start with reviewed Nigerian sources from IITA and NAERLS; add relevant Nigerian research and extension institutions after a domain reviewer confirms each item. Use NAFDAC material for pesticide registration and label-safety rules, not as a substitute for crop-disease diagnosis. [NAFDAC pesticide regulations](https://www.nafdac.gov.ng/wp-content/uploads/Files/Resources/Regulations/CHEMICAL_REGULATIONS/Pesticide-Registration-Regulations-2019.pdf)

### Ingestion and retrieval

- Human-review the document and its reuse terms before ingestion.
- Extract text with page/section references; review OCR output for tables, chemical names, rates and warnings.
- Chunk by one agronomic idea, retaining source and heading context. Store original text, normalized text if created, language and metadata.
- Use one embedding model and the same dimensions at ingestion and query time. Record model and version with each batch.
- Retrieve with crop/condition/review-status filters and a small semantic plus lexical search. Preserve the farmer's original Pidgin; an English-normalized query may supplement it but must not replace it.
- Return retrieved passages and provenance to the response composer. It may cite only those returned sources. If there is no reviewed, relevant evidence, ask for more detail or refer rather than improvising treatment advice.

Supabase documents pgvector storage and similarity search, including the requirement to use the same embedding model for both sides of a search. Similarity retrieval should be exposed through a reviewed database function with metadata filters, not arbitrary SQL from a model. [Supabase semantic search](https://supabase.com/docs/guides/ai/semantic-search), [vector columns](https://supabase.com/docs/guides/ai/vector-columns).

## 5. Voice pipeline

### Speech-to-text

Keep a `SpeechProvider` interface and benchmark at least:

- Groq-hosted Whisper `large-v3` and `large-v3-turbo` as fast hosted baselines. Groq lists these as multilingual Whisper options, but its published language list does not establish Nigerian Pidgin performance. [Groq speech-to-text docs](https://console.groq.com/docs/speech-to-text)
- Dynamic ASR as a research/local-serving candidate, after verifying its model, license, runtime needs and Pidgin results.
- ElevenLabs Scribe as another hosted baseline. Its current documented language list includes Hausa and Igbo but does not list Nigerian Pidgin; treat code-switch performance as unproven. [ElevenLabs STT language support](https://elevenlabs.io/docs/overview/capabilities/speech-to-text)

Create a consented, speaker-held-out evaluation set with natural Pidgin, Pidgin-English code-switching, crop/pest vocabulary, different accents, phone microphones and outdoor noise. Agree on orthography with local speakers before scoring. Track normalized word error rate, crop/symptom/entity accuracy, code-switch preservation, latency, failure rate and cost. Keep transcripts editable so an ASR mistake does not silently become evidence.

### Text-to-speech

The prototype uses Azure Speech `en-NG-AbeoNeural` through an authenticated TypeScript adapter for both Nigerian English and Pidgin responses. The project owner has listened to and tested its Pidgin fluency and Nigerian English output. Microsoft documents it as an English (Nigeria) voice; the Pidgin quality claim is based on the owner's test, not the locale name. Keep audio playback optional and retain readable text. The adapter requires the Azure Speech key and region in server-only environment variables.

## 6. Backend module boundaries

- `auth`: verifies the Supabase session and derives the farmer ID.
- `profiles`: user-scoped profile/farm reads and updates; demo local storage is not an auth substitute.
- `speech` / `vision`: provider interfaces, provider-specific adapters and output schemas.
- `rag`: source catalog, query planning, retrieval and provenance.
- `agent`: step-limited orchestration and typed tool registry.
- `diagnosis`: supported-scope, uncertainty and safety policies.
- `cases`: conversation, evidence, assessment and follow-up persistence.

All model inputs/outputs and tool inputs/outputs need Zod validation. Initial models/providers stay replaceable until the benchmark decides which to retain.

## 7. Work order and exit criteria

1. Keep the demo identity visibly local-only. Backend profile service, personalization context and injectable request-handler logic are implemented and unit-tested.
2. When Supabase is configured, add the Auth and repository adapters, wire the tested handlers into live routes, apply/review profile RLS, and run an owner-isolation integration test. Exit when one test identity can read/write only its own profile.
3. Audit candidate datasets and curate reviewed RAG material for cassava, maize, tomato and pepper. Keep image diagnosis disabled until each supported crop-condition class passes held-out evaluation. Exit when reviewers can trace advice passages to approved sources and dataset provenance/reuse status is recorded.
4. Build a consented Pidgin/code-switch benchmark and compare STT candidates. Exit when a provider meets the team's usability threshold; otherwise keep voice transcript editing or typed fallback.
5. Collect and adjudicate Nigeria-relevant crop photos, train/evaluate only a narrow class set, and define an explicit `unsupported/uncertain` response. Do not present a class as validated before this step.
