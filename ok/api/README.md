# Agritalk API

Next.js App Router service for authenticated farmer data, bounded crop investigations and provider-backed speech synthesis. The Python ML project remains independent. No frontend screens are implemented here.

## Runtime configuration

Copy `.env.example` to `.env.local` for local development. Keep these values server-side; never use `NEXT_PUBLIC_*` for secrets.

| Variable | Used by | Notes |
| --- | --- | --- |
| `SUPABASE_URL` | Authenticated APIs | Supabase project URL. |
| `SUPABASE_ANON_KEY` | Authenticated APIs | Publishable/anon key paired with a farmer's verified access token. It is not an authorization identity. |
| `GROQ_API_KEY` | Agent endpoint | Server-side Groq credential. |
| `GROQ_AGENT_MODEL` | Agent endpoint | Defaults to `openai/gpt-oss-120b`. |
| `GROQ_STT_MODEL` | Reserved STT configuration | Defaults to `whisper-large-v3-turbo`; no transcription endpoint yet. |
| `GROQ_VISION_MODEL` | Reserved vision configuration | Defaults to `qwen/qwen3.8-27b`; no image diagnosis endpoint exists. |
| `AZURE_SPEECH_KEY` | TTS endpoint | Azure Speech resource key. |
| `AZURE_SPEECH_REGION` | TTS endpoint | Speech resource region slug, such as `northeurope`. |

The only working synthesis voice is `en-NG-AbeoNeural`, selected for both the Nigerian English and Pidgin prototype styles after the user tested its output. Provider locale labels do not independently establish dialect quality. The API expects an Azure Speech resource key and region; neither is currently configured in the local environment.

The runtime does not use a service-role key. Profile, knowledge and quota repositories use Supabase's anon/publishable key with a verified farmer access token. A service-role key is reserved for disposable integration tests and controlled knowledge ingestion only.

## Routes

| Method and path | Behavior |
| --- | --- |
| `GET /api/v1/health` | Liveness check. |
| `POST /api/v1/onboarding` | Authenticated, atomic profile/farm/crop save. |
| `GET /api/v1/me/profile` | Read the caller's profile and primary farm context. |
| `POST /api/v1/agent/investigate` | Bounded Groq orchestration with profile-backed crop/language/region, reviewed lexical evidence retrieval, a 10 requests/minute database quota, and atomic case-turn persistence. Body: `{ "crop": "maize", "message": "...", "language": "pidgin", "caseId": "optional UUID" }`; `language` defaults to the farmer profile. A returned `caseId` is supplied on follow-up turns; history is loaded from the caller's own case under RLS. Requires onboarding and selected crop membership. |
| `POST /api/v1/speech/synthesize` | Authenticated Azure TTS. Body: `{ "text": "...", "language": "pidgin" }`; returns MP3 audio bytes. |

The agent only returns an assessment when it cites reviewed evidence that was actually retrieved. The linked knowledge registry currently has no records, so assessments remain unavailable until governance-reviewed sources are ingested.

## Database and integration tests

Migrations provision owner-scoped profile/farm/crop data, private farmer media, the reviewed knowledge registry and lexical search, per-farmer quota state, and atomic profile onboarding. They have been applied through Supabase MCP to the linked project. Catalog checks confirmed the created tables, RLS, RPC definitions and grants. Security advisor checks returned no security findings.

Cross-user Auth/Storage/constraints and RPC integration tests are in `tests/integration/` and use a disposable Supabase project. Required names are in `.env.integration.example`: `AGRITALK_SUPABASE_INTEGRATION`, `SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY`, and `SUPABASE_TEST_SERVICE_ROLE_KEY`. Do not point this suite at a production project. It has not been run because disposable credentials are not configured. The pgTAP schema test is also prepared but not executed in a local pgTAP session.

With Docker and the Supabase CLI installed, run from `api/`:

```bash
npx supabase start
npx supabase db reset
npx supabase test db
npm run test:integration
```

Without the four integration variables, Vitest skips the integration suite; skipped tests are not passing tests.

## Checks

```bash
npm test
npm run typecheck
npm run build
```

## Still outstanding

- Add farmer-approved follow-up reminders and lifecycle controls to persisted investigation cases.
- Populate RAG only through a reviewable source ingestion workflow; add embeddings and pgvector after selecting the model.
- Add audio transcription and a consented Pidgin/code-switch benchmark.
- Do not add ML inference until candidate data rights, provenance, archive contents and Nigerian evaluation are cleared.
- Add redacted request-correlated observability and storage ownership checks before service calls.
