# Supabase schema audit

**Reviewed:** 19 December 2026 against the linked Supabase project after all 16 recorded migrations, through `20261219090348` (`case_follow_up_observations`).

## Findings and actions

- All application tables inspected have RLS enabled. Farmer profile, farm, crop, diagnosis, and memory rows are owner-scoped. Private `farmer-media` storage is not public; authenticated object policies require the first path segment to equal `auth.uid()`. Reads, inserts, and deletes are covered; object updates are not granted by policy.
- `farmer_memories` has a foreign key to `auth.users`, an optional case reference, content/category/status checks, a unique per-farmer content hash, and pending-only review policies. Confirmed notes are readable only by their owner.
- The RAG writer is a `SECURITY DEFINER` function restricted to `service_role`; catalog checks verified that `anon` and `authenticated` cannot execute it. A synthetic source/chunk was ingested and repeated: first call returned `{inserted:true, chunkCount:1}`, repeat returned `{inserted:false, chunkCount:1}`. The temporary source and chunk were deleted; an explicit check returned zero rows.
- The first RPC version contained a runtime-invalid `pg_catalog.nullif` reference. A direct PostgreSQL query exposed the error before source data was ingested. Migration `20261218153533_fix_reviewed_ingestion_nullif.sql` replaces it with the special-form `NULLIF`; the live smoke test then passed.
- Supabase performance advice identified two foreign keys without indexes (`diagnosis_observations.user_id`, `farmer_memories.source_case_id`). Migration `20261218153347_index_foreign_key_columns.sql` adds both. A later advisor check no longer reports unindexed foreign keys.

## Remaining review items

- The security advisor warns that authenticated users can execute `consume_agent_request()`, a `SECURITY DEFINER` function. It derives the user from `auth.uid()`, has no caller-supplied identity argument, and the quota table is inaccessible directly; the exposure is intentional for atomic quota enforcement. Keep it under review and test that it cannot mutate or inspect quota state for another user.
- The advisor currently calls seven indexes unused. The linked prototype schema has no farmer rows, so those readings are not representative of production query volume. Retain the indexes until the workload is populated and measured; review query plans then.
- Database constraints retain the broader historical crop values for compatibility. The active API, agent, vision contract and mobile crop picker are narrowed to cassava, maize and pepper. API-level image scores are experimental only and are not approved diagnoses.
- The disposable two-user Auth/RLS integration suite covers cross-user memory reads, writes, review, deletion, cases, storage, and constraints. It was not run because `SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY`, and `SUPABASE_TEST_SERVICE_ROLE_KEY` are absent. The linked-project RPC smoke test does not substitute for these isolation tests.

## Verification

- Supabase MCP migration list includes 16 migrations, including the memory, atomic ingestion, foreign-key-index, ingestion-fix, six-crop, provenance, and follow-up migrations. Read-only catalog verification found nine public base tables and RLS enabled on all nine.
- Table catalog shows owner foreign keys and RLS enabled.
- Function privilege catalog shows only `service_role` can execute the ingestion RPC; only `authenticated` can execute farmer RPCs.
- Supabase security/performance advisors were queried after the schema changes. Security retains the quota-function warning; performance no longer reports unindexed foreign keys.
- Earlier Supabase MCP calls failed with HTTP transport errors, but the failure did not recur during this audit. `codex mcp get supabase` reports an enabled OAuth streamable-HTTP server. The available evidence does not identify the original transient cause; unauthenticated direct HTTP access returning 401 is expected and is not an MCP-authenticated check.
