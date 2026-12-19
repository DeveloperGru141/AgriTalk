# Backend implementation review

**Review scope:** API modules, Supabase migrations, and the independent ML foundation. This is not an end-to-end authentication or Storage penetration test. The Flutter crop enum and API request parser now match the three-crop prototype scope.

## Implemented and unit-tested

- Supabase Auth verifies bearer tokens through Auth `getUser`; farmer identity is derived from that verified token.
- Profile APIs have authenticated GET and onboarding POST routes. Profile, primary farm and crop selection save atomically through an `auth.uid()`-scoped RPC; the profile repository uses the farmer's token and no service-role credential.
- Agricultural knowledge has a reuse/review-gated source registry and page/section chunks. A lexical full-text RPC filters crop, region, review status and reuse status. The authenticated Supabase repository calls the RPC using the farmer's JWT; the TypeScript retriever validates returned records again.
- The Groq-backed agent loop is bounded to five model turns and three evidence calls. It validates tool arguments and strict final JSON, can cite only sources actually retrieved, emits redacted event traces, and falls back safely on provider failure. An authenticated `/api/v1/agent/investigate` route enforces an atomic per-farmer database quota.
- YarnGPT TTS is available through an authenticated route and returns direct MP3. A live short Pidgin agriculture prompt succeeded with the selected `idera` voice. The adapter sends the voice explicitly because the endpoint returned HTTP 422 when voice was omitted, despite the provider docs describing that field as optional. This smoke test verifies transport/audio bytes, not broad pronunciation quality.
- Vision TypeScript/Python contracts and the independent Python validation, preprocessing, evaluation, experiment and model-metadata foundations are unit-tested. The active crop scope is cassava, maize and pepper. Experimental checkpoints are connected through an authenticated API to a token-protected Python inference service; no production-approved model exists.
- All 16 Supabase migrations are applied remotely, including crop, knowledge-provenance and follow-up-observation changes. Catalog checks in the 19 December audit confirmed nine public tables with RLS enabled on all nine. Supabase MCP is responding now; the earlier transport failures could not be reproduced and their cause is unknown. Authenticated two-user integration tests are still outstanding.

## Remaining backend work

1. **Follow-up workflow:** cases, user/agent turns and retrieved citations are persisted atomically with owner-scoped RLS. Authenticated paginated case list/read and farmer observation routes exist. Lifecycle transition enforcement, consented reminder scheduling/completion/cancel controls remain.
2. **RAG population and governance:** the deployed knowledge registry currently has no source records. Add an auditable ingestion/review workflow and only load sources after provenance, licensing and agronomy review. Until then, the agent should safely ask questions or refer rather than provide a treatment assessment.
3. **Embeddings:** lexical retrieval is live; embedding generation, pgvector schema, hybrid ranking and matching model/version management remain unimplemented.
4. **Speech input:** the authenticated Groq Whisper adapter and editable transcript route are implemented. A public Pidgin clip returned HTTP 200; a consented, speaker-held-out Nigerian Pidgin/code-switch vocabulary benchmark and accuracy review remain outstanding.
5. **Vision:** authenticated upload route, token-authenticated Python service and three checkpoint adapters are implemented. Scores are explicitly experimental and cannot be presented as diagnoses. No image-quality model assesses blur/lighting, and images are not yet saved to private Storage.
6. **Profile-backed personalization:** crop membership, default language and region are loaded from the verified profile. Farmers can explicitly select English/Pidgin for one response. Farm stage, variety, constraints and location granularity are not yet part of agent context.
7. **Observability:** request-correlated redacted logs exist; metrics/tracing, alerting and retention policy remain.
8. **Integration verification:** configured cross-user Auth, constraints and Storage integration tests are prepared but have not run because disposable Supabase test credentials are missing. The SQL schema tests have not been executed in a pgTAP session.
9. **Dataset governance:** experimental cassava, maize and pepper baselines have been trained from pinned releases. The maize mirror count conflicts with its publisher estimate; pepper data has five disease classes and no healthy class. See the [baseline report](../ml/crop-baseline-evaluation.md). No model is production approved or independently validated in Nigeria.
10. **Contract parity:** TypeScript and Python vision schemas lack a shared golden fixture proving identical accept/reject behavior. The mobile agent request parser accepts the current three prototype crops.

## Security notes

- Agent and speech endpoints require a verified Supabase bearer token, apply request schemas and return `no-store` responses.
- Agent quota state is hidden by RLS and can be changed only through an authenticated RPC that derives `auth.uid()` server-side.
- Supabase Security Advisor reports one intentional warning for the narrow authenticated `consume_agent_request()` SECURITY DEFINER function. Its body uses an empty search path, has no dynamic SQL, requires `auth.uid()`, and updates only that user's quota row; direct table grants are revoked and a deny-all RLS policy is installed. Supabase documents this warning for intentionally exposed per-user privileged operations. [Advisor guidance](https://supabase.com/docs/guides/observability/advisors?lint=0029_authenticated_security_definer_function_executable)
- Knowledge source writes are limited to `service_role`; farmer clients can read only approved and reuse-cleared passages. A privileged ingestion credential and review UI/API are not yet built.
- YarnGPT and Groq credentials remain server-only configuration. Rotate any provider keys previously pasted into chat.
- The image route accepts authenticated multipart uploads directly and does not store them. Private Storage upload and ownership-checked reanalysis remain future work.
