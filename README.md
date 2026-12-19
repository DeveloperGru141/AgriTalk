# AgriTalk

AgriTalk is a voice-first farming assistant prototype. A farmer describes a crop concern, the agent asks follow-up questions, and the system can return an evidence-backed response when reviewed agricultural guidance is available. A case can be saved for later follow-up.

This is an MVP prototype. It is not a validated crop-diagnosis or treatment system.

## Crops in the prototype

The prototype focuses on three crops: **cassava, maize and pepper**. The agent can investigate reports for these crops, ask follow-up questions, use farmer-confirmed context, and save cases.

Experimental image-model outputs are connected to an authenticated backend endpoint for these crops. They are visibly marked experimental and are not validated diagnoses or treatment advice. Pepper has no healthy class in its training data, and maize performs poorly on corn leaf blight. None of the models establishes Nigerian field reliability. See the [baseline evaluation](docs/ml/crop-baseline-evaluation.md).

## What the prototype includes

- **Agent:** authenticated, bounded tool-using investigator. It can choose when to retrieve reviewed agricultural evidence, ask a follow-up, and assemble each turn into a persisted case. The farmer profile and confirmed memory shape its context. Since the reviewed source registry is empty, it currently gathers evidence and escalates rather than making unsupported crop assessments. This is autonomous case orchestration with explicit evidence limits, not a scripted FAQ.
- **Farmer context:** profile and farm details scoped to the signed-in farmer. The agent can suggest notes about crops, products or preferences; farmers must confirm a note before it is reused, and can reject or delete it.
- **Speech:** Groq transcription returns editable text. YarnGPT generates English or Pidgin audio using the configured `idera` voice. A first live smoke evaluation has run; it is small and synthetic in part, not a representative Nigerian agricultural benchmark. See the [speech smoke report](docs/speech/speech-quality-smoke-eval.md).
- **Case handling:** investigation turns and citations can be saved under the authenticated farmer account.
- **ML project:** independent Python package for dataset provenance, validation, duplicate checks, leakage-resistant splits, three experimental crop models and evaluation snapshots. Versioned checkpoint packages for cassava, maize and pepper (about 18 MB total) are tracked under `ml/models/crop-baselines/`, so a fresh checkout can run the token-protected inference service without retraining. Model outputs remain experimental.
- **Mobile app:** Flutter prototype with local demo onboarding/profile, a dark sage field-notes dashboard, and an animated guided conversation preview. The preview uses a sample transcript and scripted replies; it is not connected to authenticated agent, STT, or case-saving workflows yet. Its demo profile stays on that device and is not an authenticated farmer identity.

## Current limitations

- The approved knowledge-source registry contains no reviewed documents. The conversational agent can investigate cassava, maize and pepper cases, but image scores are not diagnoses and it must not invent pesticide or treatment advice.
- The experimental models use pinned Hugging Face releases declaring CC BY 4.0. Maize publisher counts and upstream lineage remain unresolved; pepper imagery is from China and lacks a healthy class. Results are engineering experiments, not Nigerian field validation. Details are in the [baseline report](docs/ml/crop-baseline-evaluation.md).
- Nigerian farm-image validation is a separate future workflow requiring documented consent, verified labels and validation-only rights. Foreign datasets do not establish Nigerian field reliability.
- The local API-to-ML integration check passes with a real cassava checkpoint. Supabase migration, RLS, storage, and signed-in end-to-end tests still require the dedicated disposable `SUPABASE_TEST_*` configuration and have not been run. Do not treat unit tests as proof of production readiness.

See the [MVP readiness audit](docs/engineering/mvp-readiness-audit.md), [evidence source register](docs/ml/evidence-source-register.md), [dataset audit](docs/ml/dataset-audit.md), and [backend review](docs/architecture/backend-review.md) for implementation status and remaining gates.

## Motion explainer

The explainer follows a farmer noticing a crop concern, describing it in familiar language, answering focused questions, and sharing a clear case with local support. It uses cinematic farm scenes with gentle camera movement, timed titles, and a YarnGPT Idera voiceover. The farmer and adviser scenes are AI-generated illustrations, not documentary footage; the phone conversation remains a scripted preview, not live mobile agent output. The [storyboard and narration](docs/media/agritalk-motion-storyboard.md) and [animation brief](docs/media/agritalk-motion-animation-brief.md) are included. The animation was composed and exported with LottieFiles Creator using the repo's [explainer-default skill](.agents/skills/explainer-default/SKILL.md).

[Play or download the 62-second motion video](docs/media/agritalk-demo-motion.mp4)

![AgriTalk dark sage conversation preview](docs/media/agritalk-demo-poster.png)

## Repository layout

- `api/` — Next.js and TypeScript backend, Supabase migrations and API tests.
- `mobile/` — Flutter client prototype.
- `ml/` — independent Python data and ML package, manifests and audit reports.
- `docs/product/` — product overview, technical architecture, user flow and roadmap.
- `docs/architecture/` — backend, RAG, voice and inference design notes.

## Run locally

### API

```sh
cd api
npm ci
cp .env.example .env.local
npm run dev
```

The health endpoint is `http://localhost:3000/api/v1/health`. Authenticated agent, profile and speech routes need their server-side credentials configured in `api/.env.local`. The agent requires Supabase Auth, Groq and the linked Supabase schema. TTS requires a YarnGPT API key. Never put provider keys or the Supabase service-role key in Flutter or a `NEXT_PUBLIC_*` variable.

### Experimental vision service

The three small experimental checkpoints and their versioned metadata are packaged in Git. Start the Python service in a second terminal before testing authenticated image analysis:

```sh
cd ml
uv sync --extra dev --extra serve --extra training
uv run --no-sync python -m uvicorn agritalk_ml.inference.service:app_from_environment --factory --env-file .env.local --host 127.0.0.1 --port 8001
```

Copy `ml/.env.example` to `ml/.env.local`. Set `AGRITALK_ML_SERVICE_TOKEN` there to the exact same random value as `VISION_SERVICE_TOKEN` in `api/.env.local` (at least 32 characters). Keep `VISION_SERVICE_URL=http://127.0.0.1:8001` in the API config. Both local files are ignored by Git. Image outputs are experimental model scores, never crop diagnoses.

Run API checks from `api/`:

```sh
npm test
npm run typecheck
npm run build
```

### Mobile

```sh
cd mobile
flutter pub get
flutter run --dart-define=AGRITALK_API_BASE_URL=http://10.0.2.2:3000/api/v1
```

`10.0.2.2` connects an Android emulator to the host machine. Use a reachable URL for a physical device. The current demo profile is local-only; it does not log a farmer in. “Start a crop check” opens a guided UI preview with simulated messages and a sample transcript, not live voice capture or the backend agent.

Run mobile checks from `mobile/`:

```sh
flutter test
flutter analyze
```

### ML package

```sh
cd ml
uv sync --extra dev
uv run pytest
uv run ruff check src tests
```

Dataset acquisition, data-audit and training dependencies are optional. Read `ml/README.md` before acquiring data or starting another training run. The current demo run and its locked manifests are documented in the baseline report.

## Safety and data boundaries

- Farmer memories are contextual notes, not training data. Only farmer-confirmed notes may personalize later requests.
- Every farmer record is accessed under the authenticated farmer identity and Supabase row-level security.
- Raw dataset files and training runs stay outside Git in ignored ML data directories. The three compact inference checkpoint packages are tracked explicitly; manifests and audit reports record provenance without claiming unverified image counts.
- A passing build or unit-test suite does not make the prototype production-approved.
