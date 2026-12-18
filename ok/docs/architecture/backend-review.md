# Backend implementation review

**Review scope:** API modules, Supabase migrations, and the independent ML foundation. This is not an end-to-end authentication or Storage penetration test. No frontend files were modified.

## Implemented and unit-tested

- Supabase Auth verifies bearer tokens through Auth `getUser`; farmer identity is derived from that verified token.
- Profile APIs have authenticated GET and onboarding POST routes. Profile, primary farm and crop selection save atomically through an `auth.uid()`-scoped RPC; the profile repository uses the farmer's token and no service-role credential.
- Agricultural knowledge has a reuse/review-gated source registry and page/section chunks. A lexical full-text RPC filters crop, region, review status and reuse status. The authenticated Supabase repository calls the RPC using the farmer's JWT; the TypeScript retriever validates returned records again.
- The Groq-backed agent loop is bounded to five model turns and three evidence calls. It validates tool arguments and strict final JSON, can cite only sources actually retrieved, emits redacted event traces, and falls back safely on provider failure. An authenticated `/api/v1/agent/investigate` route enforces an atomic per-farmer database quota.
- Azure Speech TTS is available through an authenticated route using `en-NG-AbeoNeural` for both prototype speech styles requested by the user. Requests use escaped SSML, timeouts and safe provider error mapping. The user's listening test is prototype quality evidence; Microsoft's locale designation alone does not certify Pidgin fluency.
- Vision TypeScript/Python contracts and the independent Python validation, preprocessing, evaluation, experiment and model-metadata foundations are unit-tested. No training or fabricated inference endpoint exists.
- Supabase schema, lexical knowledge and quota, and atomic profile RPC migrations have been applied remotely. Catalog checks confirmed tables, RLS, functions and grants; security advisor reported no lints after the migrations.

## Remaining backend work

1. **Follow-up workflow:** cases, user/agent turns and retrieved citations are now persisted atomically with owner-scoped RLS. Farmer-approved reminder scheduling, completion/cancel controls, and a dedicated case read/list route remain.
2. **RAG population and governance:** the deployed knowledge registry currently has no source records. Add an auditable ingestion/review workflow and only load sources after provenance, licensing and agronomy review. Until then, the agent should safely ask questions or refer rather than provide a treatment assessment.
3. **Embeddings:** lexical retrieval is live; embedding generation, pgvector schema, hybrid ranking and matching model/version management remain unimplemented.
4. **Speech input:** Groq model configuration exists, but STT adapter/route and the consented Nigerian Pidgin/code-switch evaluation set remain outstanding.
5. **Vision:** contracts exist, but there is no provider adapter or inference service. Keep crop diagnosis disabled until data governance and held-out Nigerian evaluation pass.
6. **Profile-backed personalization:** crop membership, default language and region are loaded from the verified profile. Farmers can explicitly select English/Pidgin for one response. Farm stage, variety, constraints and location granularity are not yet part of agent context.
7. **Observability:** no structured request-correlated logs, metrics/tracing, alerting or retention policy. Add redacted diagnostics before production traffic; never log raw farmer text/media or credentials.
8. **Integration verification:** configured cross-user Auth, constraints and Storage integration tests are prepared but have not run because disposable Supabase test credentials are missing. The SQL schema tests have not been executed in a pgTAP session.
9. **Dataset governance:** cassava rights remain blocked and maize archive contents remain unaudited. No model training has started.
10. **Contract parity:** TypeScript and Python vision schemas lack a shared golden fixture proving identical accept/reject behavior.

## Security notes

- Agent and speech endpoints require a verified Supabase bearer token, apply request schemas and return `no-store` responses.
- Agent quota state is hidden by RLS and can be changed only through an authenticated RPC that derives `auth.uid()` server-side.
- Supabase Security Advisor reports one intentional warning for the narrow authenticated `consume_agent_request()` SECURITY DEFINER function. Its body uses an empty search path, has no dynamic SQL, requires `auth.uid()`, and updates only that user's quota row; direct table grants are revoked and a deny-all RLS policy is installed. Supabase documents this warning for intentionally exposed per-user privileged operations. [Advisor guidance](https://supabase.com/docs/guides/observability/advisors?lint=0029_authenticated_security_definer_function_executable)
- Knowledge source writes are limited to `service_role`; farmer clients can read only approved and reuse-cleared passages. A privileged ingestion credential and review UI/API are not yet built.
- Azure and Groq credentials remain server-only configuration. Rotate any provider keys previously pasted into chat.
- Private media access has database policies, but API ownership checks before sending images to an inference service remain future work.
