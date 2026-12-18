# Backend implementation review

**Review scope:** current API modules, Supabase migrations, and new ML foundation. This is a code and schema review, not a live Supabase security test. No frontend files were modified.

## Implemented and unit-tested

- Profile request handlers derive farmer identity from an injected authenticator, validate payloads, return safe errors, and avoid caching private responses.
- Supabase Auth adapter validates bearer tokens through Supabase Auth `getUser`; client metadata is not treated as identity. The server runtime uses the anon key with the user's token. Service-role key has been removed from ordinary runtime configuration.
- Profile and RAG logic use repository interfaces; retrieval filters reviewed records, crop scope, source/chunk consistency, and region before returning evidence.
- Vision schemas in TypeScript and Python enforce model-stage, image-quality, abstention, and score-type requirements.
- Supabase SQL provisions owner-scoped profile/farm/crop tables and a private Storage bucket. The migrations have now been applied to the linked project and the live schema, migration ledger, RLS policy definitions, storage bucket settings, table grants, and exposed helper-function grants were inspected. Auth-level cross-user integration tests remain pending.
- Python foundation has manifest gates, image decode/inspection, basic metrics, experiment config, model metadata, and schema tests. No training or fabricated inference endpoint exists.

## Incomplete implementations and operational gaps

1. **Database connectivity:** `ProfileRepository` and `KnowledgeRepository` have no Supabase adapters. Profile handlers are not wired to live routes. The only current route is health.
2. **Authorization:** handler logic checks an authenticated identity, and migration RLS restricts rows by `auth.uid()`. No live database-backed route currently exercises both layers. Any future privileged adapter must take farmer identity from the verified session and keep the service key server-only.
3. **Onboarding transaction:** profile/farm/crop creation is not implemented as one database transaction. The current SQL schema alone does not provide atomic onboarding.
4. **RAG/data:** there is no source ingestion, embedding pipeline, pgvector schema, ranking/retrieval adapter, source review workflow, or evidence-backed response composer. Current retrieval is an interface and validation filter, not a search engine.
5. **Agent/provider integration:** there is no production LLM, transcription, text-to-speech, or vision adapter; safety orchestration and rate limiting are not live.
6. **Observability:** health emits a request ID, but there is no structured request logging, metrics/tracing, audit-event pipeline, alerting, or retention policy. Handler catch blocks return safe generic errors without logging a redacted internal correlation event.
7. **ML readiness:** no model or inference service is built. Dataset counts, archive structure, duplicates, labels, and licensing remain incompletely verified. Cassava is blocked pending permission; maize is pending direct archive validation. No training has started.
8. **Database integration verification:** schema migration execution and catalog-level checks have completed against the linked Supabase project. Authenticated row-isolation and Storage HTTP behavior have not yet been exercised end-to-end. The pgTAP test file is prepared but has not been run; Supabase CLI, Docker, and psql are unavailable in the environment.
9. **Cross-language contract drift:** TypeScript and Python schemas each have unit tests, but no shared golden JSON fixture currently proves they accept/reject identical payloads.

## Security implications and immediate follow-up

- Keep the service-role key confined to a disposable integration-test environment. The integration suite creates/deletes test identities and media; never run it against production.
- Supabase Auth verification makes the identity trustworthy, but actual record authorization still depends on RLS and safe repository construction. Both need live integration coverage.
- Private media policies require user UUID as the first object path segment. API ownership checks are still needed before Python receives media bytes.
- The Supabase advisor initially reported `public.rls_auto_enable()` as executable by both `anon` and `authenticated`. A migration now revokes those direct API grants while leaving its `ensure_rls` DDL event trigger enabled; post-migration checks confirm both grants are false.
- Error responses currently avoid provider/database details, but no secure diagnostic logging exists. Add redacted request-correlated logs before enabling provider routes.
- Current work adds preparation and tests without changing frontend or introducing live persistence/inference behavior.
