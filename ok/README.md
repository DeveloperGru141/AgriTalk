# Agritalk

Agritalk is a voice-first crop-investigation assistant for farmers. The MVP focuses on one bounded workflow: collect a crop report and evidence, ask useful follow-up questions, return a grounded assessment, save the case, and support follow-up.

## Repository layout

- `mobile/` — Flutter and Dart farmer-facing app.
- `api/` — API-only Next.js TypeScript backend for Vercel.
- `ml/` — independent Python package for dataset governance, image validation, training/evaluation interfaces, model registry metadata, and versioned inference schemas.
- `docs/product/` — supplied product, architecture, user-flow, and roadmap baseline.
- `docs/design/` — supplied UI motion guidance.
- `docs/architecture/agent-data-and-voice-pipeline.md` — working backend, RAG, crop-data, and voice evaluation plan.
- `docs/ml/dataset-audit.md` — initial cassava and maize source audit and training approval gates.
- `docs/architecture/vision-inference-contract.md` — internal API-to-ML service contract; no inference endpoint is deployed yet.

## Getting started

### API

```sh
cd api
npm ci
cp .env.example .env.local
npm run dev
```

Health endpoint: `http://localhost:3000/api/v1/health`.

### Mobile

```sh
cd mobile
flutter pub get
flutter run --dart-define=AGRITALK_API_BASE_URL=http://10.0.2.2:3000/api/v1
```

The URL above is for an Android emulator. Use a reachable HTTPS URL for release builds. Provider secrets belong only in server-side environment variables.

## MVP boundary

The initial app does not claim to diagnose all six onboarding crops. Crop conditions, speech recognition, image analysis, and treatment guidance must be explicitly validated before enabling them. See [the project documentation](docs/product/README.md) for the product and architecture baseline.
