# Agritalk agent, agricultural data, RAG, and voice plan

**Status:** active prototype supports cassava, maize and pepper. Review-gated lexical RAG retrieval, an atomic service-role-only ingestion writer, authenticated Groq transcription, farmer-confirmed memory and experimental crop inference are implemented. The knowledge registry is empty; no crop model is production-approved or field-validated for AgriTalk.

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

Demo identity remains visibly separate from authenticated farmer identity and must never be treated as a verified user ID. Authenticated profile APIs and owner-scoped Supabase RLS now provide the backend path for real farmer context; use that only with a verified Supabase session.

## 2. Farmer context

Start with explicitly supplied and confirmed details:

- preferred answer language (`pidgin` or `english`);
- selected crops;
- optional state and LGA/community;
- later, when a diagnosis needs it: crop stage, water access, farm-size band and relevant constraints.

Agent memory may propose notes about communication preferences, farm products, crop varieties, constraints and advice preferences only when the latest farmer message directly supports the wording. Pending notes must be reviewed in the farmer memory API before they enter future prompts. Farmers can reject or delete notes. Keep farmer context isolated by authenticated user ID and do not use it to train a model. The provider prompt receives only a bounded list of confirmed notes; memory is removable contextual data, not a permanent behavioral profile.

The profile can select wording, retrieval filters and the next clarification question. It must not increase a diagnosis score or override current symptoms, image evidence, validated coverage or retrieved sources.

## 3. Crop-image model and dataset plan

**Farmer-facing investigation scope:** cassava, maize and pepper. The canonical API crop registry is `api/src/modules/crops/crop-capabilities.ts`. Experimental image scores are available for all three. They are not diagnoses: maize has weak corn-leaf-blight recall, pepper has no healthy class, and none has independent Nigerian evaluation. The exact pinned sources and limitations are in the [baseline evaluation](../ml/crop-baseline-evaluation.md).

### Candidate data, with limits

The source-by-source counts, versions, classes, licensing evidence, acquisition status and training gates are tracked in [dataset-audit.md](../ml/dataset-audit.md), `ml/data/manifests/registry.json`, and `ml/reports/dataset-quality-audit.json`. The Nigeria four-crop Hugging Face dataset is explicitly rejected and must not be used. Training is blocked until each selected source has reconciled counts, cleared rights, validated images/labels, duplicate grouping and leakage-resistant splits.

### Build a Nigeria-relevant evaluation set

1. Define a label taxonomy for the current cassava and maize audit candidates with a Nigerian agronomist. Add tomato or pepper only after source discovery and a separate rights and quality review. Keep disease, pest, nutrient, abiotic stress and unknown/unsupported outcomes distinct; do not force one crop to share another crop's classes.
2. Audit candidate datasets before ingestion: source URLs, farm/country, capture conditions, label method/adjudicator, duplicates, train/test leakage, license and ability to redistribute/use commercially. Keep a manifest and checksums; quarantine unresolved sources.
3. Collect Nigerian field images with farmer consent and an extension/agronomy annotation workflow. Record crop/variety where known, condition label, plant part, growth stage, state/LGA when volunteered, capture date, device/context, labeler and adjudication status. Do not collect GPS by default.
4. Keep `healthy`, `other/unsupported`, low-quality and ambiguous cases. The model needs a safe way to say that an image is not covered or not clear enough.
5. Split by farm, capture session and source before augmentation. Near-duplicate photos and images from one farm must not cross train/validation/test boundaries. Keep a Nigeria-held-out field set for release evaluation.
6. Report per-class precision/recall, confusion, calibration, image-quality rejection and performance by crop, state/region and capture conditions. A single random-split accuracy number is not release evidence.
7. Start the vision tool with image quality and visible observations. Expose a disease label only for classes that pass a pre-agreed held-out evaluation and agronomy review.

For initial evidence curation, prioritize cassava, maize and pepper. Existing candidate materials include [IITA's cassava guide](https://www.iita.org/wp-content/uploads/2016/06/Growing_cassava_in_Nigeria.pdf) and the [NAERLS maize bulletin](https://naerls.gov.ng/wp-content/uploads/2022/11/MAIZE-Production-Marketing-Processing-Utilization-In-Nigeria.pdf). Candidate documents still require publication-date, agronomic-validity, reuse-term and pesticide-content review before ingestion. These documents are not training labels; image labels require a separate review process. The knowledge registry is empty, so these crops have no approved evidence coverage yet.

## 4. Curated agricultural RAG

### Source registry

Every source record should keep title, publisher, author where known, canonical URL or document reference, publication date if known, retrieval date, crop/condition/region and management-category tags, license name/URL or permission status, reviewer, reviewed date, version and active/archive status. Current statuses are `discovered`, `under_review`, `approved`, `rejected` and `archived`. Only approved and reuse-cleared sources can be ingested or returned. The source register records current IITA/NAERLS discoveries; they still require explicit rights and agronomy review. Use NAFDAC material for pesticide registration and label-safety rules, not as a substitute for crop-disease diagnosis. [NAFDAC pesticide regulations](https://www.nafdac.gov.ng/wp-content/uploads/Files/Resources/Regulations/CHEMICAL_REGULATIONS/Pesticide-Registration-Regulations-2019.pdf)

### Ingestion and retrieval

- Human-review the document and its reuse terms before ingestion.
- The TypeScript ingestion-preparation module enforces approved review status and cleared reuse terms, hashes extracted document text, and produces bounded chunks preserving page/section, crop, condition and region metadata. A service-role-only RPC writes the source and all chunks atomically and skips identical document hashes. Keep the service-role key out of public API routes; there are no source records yet.
- Extract text with page/section references; review OCR output for tables, chemical names, rates and warnings.
- Chunk by one agronomic idea, retaining source and heading context. Store original text, normalized text if created, language and metadata.
- Use one embedding model and the same dimensions at ingestion and query time. Record model and version with each batch.
- Retrieve with crop/condition/review-status filters and a small semantic plus lexical search. Preserve the farmer's original Pidgin; an English-normalized query may supplement it but must not replace it.
- Return retrieved passages and provenance to the response composer. It may cite only those returned sources. If there is no reviewed, relevant evidence, ask for more detail or refer rather than improvising treatment advice.

Supabase documents pgvector storage and similarity search, including the requirement to use the same embedding model for both sides of a search. Similarity retrieval should be exposed through a reviewed database function with metadata filters, not arbitrary SQL from a model. [Supabase semantic search](https://supabase.com/docs/guides/ai/semantic-search), [vector columns](https://supabase.com/docs/guides/ai/vector-columns).

## 5. Voice pipeline

### Speech-to-text

An authenticated Groq Whisper transcription route now accepts bounded supported audio uploads, checks media signatures, and returns editable transcript text without persisting audio. Pidgin requests omit the English-only language hint. This is a provider integration baseline, not a measured accuracy claim. Keep a `SpeechProvider` interface and benchmark at least:

- Groq-hosted Whisper `large-v3` and `large-v3-turbo` as fast hosted baselines. Groq lists these as multilingual Whisper options, but its published language list does not establish Nigerian Pidgin performance. [Groq speech-to-text docs](https://console.groq.com/docs/speech-to-text)
- Dynamic ASR as a research/local-serving candidate, after verifying its model, license, runtime needs and Pidgin results.
- ElevenLabs Scribe as another hosted baseline. Its current documented language list includes Hausa and Igbo but does not list Nigerian Pidgin; treat code-switch performance as unproven. [ElevenLabs STT language support](https://elevenlabs.io/docs/overview/capabilities/speech-to-text)

Create a consented, speaker-held-out evaluation set with natural Pidgin, Pidgin-English code-switching, crop/pest vocabulary, different accents, phone microphones and outdoor noise. Agree on orthography with local speakers before scoring. The ML package now includes normalized word error rate, crop-term recall and speaker split leakage checks. Track code-switch preservation, latency, failure rate and cost too. Keep transcripts editable so an ASR mistake does not silently become evidence.

### Text-to-speech

The prototype uses YarnGPT through an authenticated TypeScript adapter and the selected `idera` voice for English and Pidgin synthesis. A live short Pidgin agricultural prompt returned MP3 successfully. The endpoint currently rejected a missing `voice` with HTTP 422 even though the provider documentation says it is optional, so the adapter sends the explicit catalogue voice ID. The route leaves text unchanged and omits `target_language` to avoid translation. YarnGPT has no sandbox; live synthesis can spend credits. Keep audio playback optional and retain readable text. Credentials stay in server-only environment variables.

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

1. Backend profile service, farmer-confirmed memory, review/delete API, RAG retrieval/ingestion preparation, editable STT and injectable request handlers are implemented and unit-tested. The farmer-memory migration is applied to the linked Supabase project. Run owner-isolation tests against real disposable Supabase before enabling multi-user use.
2. When Supabase is configured, add the Auth and repository adapters, wire the tested handlers into live routes, apply/review profile RLS, and run an owner-isolation integration test. Exit when one test identity can read/write only its own profile.
3. Review the dataset/source records and curate approved RAG material for cassava, maize and pepper. Keep model results marked experimental until independent Nigerian evaluation, agronomist review and rights decisions are complete. Exit when reviewers can trace advice passages to approved sources and dataset provenance/reuse status is recorded.
4. Build a consented Pidgin/code-switch benchmark and compare STT candidates. Exit when a provider meets the team's usability threshold; otherwise keep voice transcript editing or typed fallback.
5. Collect and adjudicate Nigeria-relevant crop photos, train/evaluate only a narrow class set, and define an explicit `unsupported/uncertain` response. Do not present a class as validated before this step.
