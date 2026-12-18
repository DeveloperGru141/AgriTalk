# Agritalk API

The API is a Next.js TypeScript service. It currently includes unit-tested profile/personalization/RAG logic, Supabase Auth token verification, and versioned vision schemas. It does not yet have Supabase repository adapters, farmer profile routes, a knowledge database, or an inference provider wired into live routes. The only live route is health. No frontend work is included here.

## Runtime configuration

Copy `.env.example` to `.env.local` for local development. Exact server-only variables:

| Variable | Required when | Notes |
| --- | --- | --- |
| `SUPABASE_URL` | Supabase Auth/repositories are enabled | Project URL, validated as a URL. |
| `SUPABASE_ANON_KEY` | Supabase Auth/repositories are enabled | Publishable/anon key used with a farmer's access token; never use for authorization by itself. |
| `GROQ_API_KEY` | Groq provider is enabled | Server secret; provider is not currently wired to a live route. |
| `ELEVENLABS_API_KEY` | ElevenLabs provider is enabled | Server secret; provider is not currently wired to a live route. |

The runtime does not load or expose a service-role key. For a future vision adapter, `ML_INFERENCE_URL` and `ML_SERVICE_TOKEN` will be added only when the real internal service is ready. Do not put private credentials in `NEXT_PUBLIC_*` variables.

## Supabase migrations and integration checks

Migrations are in `supabase/migrations/`. They provision owner-scoped `farmer_profiles`, `farms`, `farm_crops`, and a private `farmer-media` bucket with per-user object path policies. These migrations have been applied to the linked Supabase project through the Supabase MCP. The live table definitions, foreign keys, indexes, RLS policy definitions, storage bucket settings, and migration history were inspected after application. Authenticated cross-user integration tests and the pgTAP test file have not yet been executed.

Local Supabase CLI requires Docker. From `api/`, after installing the official Supabase CLI and starting Docker:

```bash
npx supabase start
npx supabase db reset
npx supabase test db
```

`db reset` recreates the local development database from migrations and seeds; do not point it at a production database. `supabase test db` runs the pgTAP schema, foreign key, RLS, index, and Storage policy checks under `supabase/tests/` after migrations have executed. The live project was not reset. Run the separate hosted integration suite with disposable test credentials to verify actual farmer isolation and Storage requests.

For hosted integration tests, create a dedicated disposable Supabase project, apply migrations, and copy `.env.integration.example` to an ignored local file or export its variables. The required names are exactly `AGRITALK_SUPABASE_INTEGRATION=1`, `SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY`, and `SUPABASE_TEST_SERVICE_ROLE_KEY`. The service-role key is test-only, grants admin access, and must never be a production credential. Tests create and delete temporary users and storage objects.

```bash
npm run test:integration
```

Without all four variables, Vitest skips this suite. A skipped suite is not a passing integration test. Current suite checks migration tables/bucket, authenticated profile access, cross-user row isolation, unauthenticated access, database constraints, and private Storage owner access.

## Checks

```bash
npm test
npm run typecheck
npm run build
```
