# AgriTalk

AgriTalk is a voice-first crop investigation prototype for cassava, maize and pepper. Farmers can describe a concern in Nigerian English or Pidgin, answer follow-up questions, and keep an investigation case with their account. The project is moving from a Flutter prototype to an animated Next.js website.

This is an MVP. It is not a validated crop diagnosis or treatment system.

## Current foundation

- **Next.js API** in `api/` provides authenticated farmer profiles, the investigation agent, case history, speech transcription, speech synthesis, and an experimental vision endpoint.
- **Voice** uses Groq for editable speech transcripts and YarnGPT for spoken replies. Provider keys stay on the server.
- **Agent** can use farmer profile and farmer-confirmed preferences. Reviewed agricultural evidence is not yet populated, so the agent must not invent evidence-backed diagnoses or treatment guidance.
- **Vision** connects the API to versioned cassava, maize and pepper image models in `ml/`. Results are experimental scores and do not establish Nigerian field reliability.
- **ML project** records dataset provenance, validation, splits, model snapshots and evaluation reports. Checkpoints are committed under `ml/models/crop-baselines/`.
- **Supabase** stores authenticated farmer data, cases, memories, and the reviewed knowledge registry. Full disposable-project integration testing remains outstanding.

See the [model evaluation](docs/ml/crop-baseline-evaluation.md), [dataset audit](docs/ml/dataset-audit.md), [speech evaluation](docs/speech/speech-quality-smoke-eval.md), [backend review](docs/architecture/backend-review.md), and [MVP readiness audit](docs/engineering/mvp-readiness-audit.md).

## Web direction

The next client will be a responsive Next.js website with a clear agricultural visual identity, reduced-motion support, and purposeful transitions. It will use the existing API for sign-in, farmer context, voice input and playback, crop image uploads, investigation follow-ups, and saved cases. Keep model and speech credentials server-side.

The previous Flutter client and exported motion video have been removed from this repository as the project shifts to the web experience.

## Repository layout

- `api/` — Next.js App Router API, Supabase migrations and API tests.
- `ml/` — Python dataset, evaluation and inference project.
- `docs/product/` — product overview, architecture, user flow and roadmap.
- `docs/architecture/` — backend, data, voice and inference notes.

## Run the API

```sh
cd api
npm ci
cp .env.example .env.local
npm run dev
```

The health endpoint is `http://localhost:3000/api/v1/health`. Authenticated routes need server-side configuration in `api/.env.local`. Never put provider credentials or a Supabase service-role key in browser code or a `NEXT_PUBLIC_*` variable.

## Run experimental vision inference

The three versioned checkpoint packages are tracked in Git. Start the Python service in another terminal before using authenticated image analysis.

```sh
cd ml
uv sync --extra dev --extra serve --extra training
uv run --no-sync python -m uvicorn agritalk_ml.inference.service:app_from_environment --factory --env-file .env.local --host 127.0.0.1 --port 8001
```

Copy `ml/.env.example` to `ml/.env.local`. Set `AGRITALK_ML_SERVICE_TOKEN` to the same random value as `VISION_SERVICE_TOKEN` in `api/.env.local`. Keep `VISION_SERVICE_URL=http://127.0.0.1:8001` in the API configuration. These local files are ignored by Git. Vision results remain experimental model scores.

## Checks

Run API checks from `api/`.

```sh
npm test
npm run typecheck
npm run build
```

Run ML checks from `ml/`.

```sh
uv sync --extra dev
uv run pytest
uv run ruff check src tests
```

Read `ml/README.md` before acquiring datasets or starting a training run.

## Data boundaries

- Farmer-confirmed notes can personalize later requests. They are not training data.
- Farmer records are accessed under the authenticated identity and Supabase row-level security.
- Raw datasets and training runs remain outside Git. Tracked model checkpoints and reports document current experimental state.
- Passing tests and builds do not make the prototype production-approved.
