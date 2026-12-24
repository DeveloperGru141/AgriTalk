# Agritalk API

Next.js App Router API for authenticated farmer data, bounded crop investigations, reviewed evidence retrieval, farmer-confirmed memory, speech transcription and synthesis. It also brokers authenticated image-analysis requests to the independent Python ML service. The responsive Next.js web experience is the next client milestone.

## Runtime configuration

Copy `.env.example` to `.env.local` for local development. Keep these values server-side; never use `NEXT_PUBLIC_*` for secrets.

| Variable | Used by | Notes |
| --- | --- | --- |
| `SUPABASE_URL` | Authenticated APIs | Supabase project URL. |
| `SUPABASE_ANON_KEY` | Authenticated APIs | Publishable/anon key paired with a farmer's verified access token. It is not an authorization identity. |
| `SUPABASE_SERVICE_ROLE_KEY` | Trusted RAG ingestion jobs only | Bypasses RLS; never expose to a client or general request route. The ingestion RPC is independently restricted to this role. |
| `GROQ_API_KEY` | Agent endpoint | Server-side Groq credential. |
| `GROQ_AGENT_MODEL` | Agent endpoint | Defaults to `openai/gpt-oss-120b`. |
| `GROQ_STT_MODEL` | Speech transcription endpoint | Defaults to `whisper-large-v3`; accepts `whisper-large-v3-turbo` for evaluation. |
| `GROQ_VISION_MODEL` | Reserved vision configuration | Defaults to `qwen/qwen3.8-27b`; no image diagnosis endpoint exists. |
| `YARNGPT_API_KEY` | TTS endpoint | Server-side YarnGPT Bearer key. Store it in `api/.env.local` or the deployment secret store. |
| `YARNGPT_VOICE` | TTS endpoint | Exact voice ID from YarnGPT's live voice catalogue. The current `idera` choice lists English and Pidgin support. |

TTS uses YarnGPT's authenticated conversation endpoint for a direct MP3 response. The route leaves text unchanged and omits `target_language`, since that option translates into a supported language and the API does not list a Pidgin translation code. The API currently requires a `voice` in the request despite its documentation describing it as optional, so the service explicitly selects `idera`, whose live catalogue entry lists English and Pidgin. Recheck the catalogue if the ID becomes unavailable. YarnGPT has no sandbox; live synthesis can consume account credits.

The farmer-facing runtime does not use a service-role key. Profile, knowledge and quota repositories use Supabase's anon/publishable key with a verified farmer access token. A service-role key is reserved for disposable integration tests and controlled knowledge ingestion only.

## Routes

| Method and path | Behavior |
| --- | --- |
| `GET /api/v1/health` | Liveness check. |
| `POST /api/v1/onboarding` | Authenticated, atomic profile/farm/crop save. |
| `GET /api/v1/me/profile` | Read the caller's profile and primary farm context. |
| `POST /api/v1/agent/investigate` | Bounded Groq orchestration with profile-backed crop/language/region, reviewed lexical evidence retrieval, a 10 requests/minute database quota, and atomic case-turn persistence. Body: `{ "crop": "maize", "message": "...", "language": "pidgin", "caseId": "optional UUID" }`; `language` defaults to the farmer profile. A returned `caseId` is supplied on follow-up turns; history is loaded from the caller's own case under RLS. Requires onboarding and selected crop membership. |
| `GET /api/v1/diagnosis/cases?limit=20&offset=0` | Lists the caller's cases with bounded pagination; Supabase RLS scopes rows to the authenticated farmer. |
| `GET /api/v1/diagnosis/cases/{caseId}` | Retrieves one caller-owned case and its ordered observations/citations; a case owned by another farmer returns the same not-found response. |
| `POST /api/v1/diagnosis/cases/{caseId}/observations` | Appends an authenticated farmer observation. Body: `{ "type": "symptom_change|action_taken|no_action|request_help", "content": "..." }`. Only the case owner can append it. |
| `GET /api/v1/me/memories` | Lists that farmer's pending and confirmed memory notes for review. |
| `PATCH /api/v1/me/memories` | Confirms or rejects one pending note with `{ "memoryId": "UUID", "decision": "confirmed" }`. |
| `DELETE /api/v1/me/memories?id=UUID` | Deletes one of that farmer's memory notes. |
| `POST /api/v1/speech/transcribe` | Authenticated Groq Whisper transcription from multipart `audio` and optional `language=pidgin\|english`; transcript is returned as editable text and audio is not persisted. |
| `POST /api/v1/speech/synthesize` | Authenticated YarnGPT TTS. Body: `{ "text": "...", "language": "pidgin" }`; returns MP3 audio bytes. |

The canonical farmer-facing crop registry is `src/modules/crops/crop-capabilities.ts`. The agent can investigate reports conversationally. Approved evidence coverage is currently unavailable. Experimental image-model scores are available for cassava, maize and pepper through the authenticated vision route and are not diagnoses. The upcoming web client should use the API crop registry and typed request contracts.

The agent only returns an assessment when it cites reviewed evidence that was actually retrieved. `rag/knowledge-ingestion.ts` validates source approval/reuse rights and prepares bounded chunks with document hash and section/page provenance. `SupabaseKnowledgeIngestionRepository` writes source metadata and all chunks atomically through a service-role-only database RPC. The linked knowledge registry still needs real, reviewed agricultural records before the agent can offer evidence-backed assessments. Semantic embeddings are deferred pending model/language evaluation.

The agent can propose communication preferences, crops/products, varieties, constraints and advice preferences only when a suggestion has a direct quote in the latest farmer message. Suggestions begin as pending. Only farmer-confirmed notes are loaded into future prompts; records are owned by the authenticated farmer, RLS-protected, and deletable. This is contextual memory, not per-farmer model training. Groq STT returned HTTP 403 / Cloudflare 1010 before the request had a descriptive user agent. Adding `AgriTalk-API/0.1` fixed the edge rejection: a live `whisper-large-v3` request returned HTTP 200 for one public Nigerian Pidgin sample. This is a transport smoke check only; Pidgin/code-switching quality is not benchmarked, so clients must let farmers edit transcripts.

## Database and integration tests

Migrations provision owner-scoped profile/farm/crop data, private farmer media, the reviewed knowledge registry and lexical search, atomic protected RAG ingestion, per-farmer quota state, atomic profile onboarding, investigation cases, farmer memory and follow-up observations. All 16 migrations, including the six-crop and evidence-provenance migrations, are applied to the linked project. The earlier MCP HTTP transport failures are not currently reproducible; their original cause is unknown. Full authenticated two-user isolation and end-to-end ingestion tests remain unrun without disposable credentials. The current Supabase advisor warning is for the authenticated `consume_agent_request()` SECURITY DEFINER RPC, intentionally used for per-user quota enforcement. It derives identity from `auth.uid()`, uses an empty search path, accepts no caller-supplied user ID, and writes only that user's quota row; direct quota table access is revoked and denied by RLS. Keep this finding under review and include it in two-user authorization tests.

See [the schema audit](../docs/architecture/supabase-schema-audit.md) for the fixed unindexed foreign keys, ingestion RPC smoke result, and remaining advisor findings.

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

- Add farmer-approved follow-up observations, reminders, cancellation/rescheduling and lifecycle transitions to persisted investigation cases.
- Run the disposable-project integration test for the atomic writer, then populate RAG only with individually approved source documents; add embeddings and pgvector after selecting/evaluating a model.
- Build a consented Pidgin/code-switch benchmark and evaluate transcript edit rate, WER, crop-term recall, noise, latency and cost.
- Run live farmer-memory Auth/RLS integration tests against a disposable Supabase project.
- Continue dataset governance and Nigerian field validation before making any crop model production claims.
- Add redacted request-correlated observability and storage ownership checks before service calls.
