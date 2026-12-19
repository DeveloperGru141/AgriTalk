# MVP readiness audit

**Audit date:** 2026-12-19
**Scope:** Existing TypeScript API, Supabase migrations, independent Python ML package and project documentation. This is a source review plus unit/typecheck verification and a small live speech-provider smoke evaluation, not a deployed end-to-end or farmer study.

## Phase A — repository findings

| Area | Current implementation | Status and gap |
|---|---|---|
| Authentication and ownership | Verified Supabase bearer identity; profile, memory, agent and speech handlers use authenticated farmer context; owner-scoped RLS is documented. | `UNIT_TESTED`; real authenticated-user and cross-user integration checks remain outstanding. |
| Agent investigation | Bounded Groq tool loop; validates tool calls and final response; citations must refer to retrieved sources; persists investigation turns. | `UNIT_TESTED`; no approved source material is available, so no evidence-backed crop assessment can currently be delivered. |
| Crop registry | API, agent, RAG, vision contracts and Flutter crop picker support cassava, maize and pepper. | Narrowed active prototype scope; hosted Auth/DB integration tests remain outstanding. Database constraints preserve older crop identifiers for compatibility. |
| Agricultural evidence | Review-gated source schema, deterministic chunk preparation, service-role ingestion RPC and lexical search exist. | `IMPLEMENTED`; registry empty; four candidates discovered but rights and agronomy review remain open; embeddings/hybrid search are not implemented. |
| Datasets and ML | Independent Python package includes manifests, validation, duplicate checks, grouped splits, training, evaluation and snapshots. | `TRAINED_EXPERIMENTAL`; cassava, maize and pepper baselines trained. Maize corn leaf blight recall is 0.111; pepper dataset has no healthy class. No model is approved. See [metrics and data caveats](../ml/crop-baseline-evaluation.md). |
| Vision | Authenticated Next.js upload route forwards images to a token-protected Python service; real checkpoints and snapshots load. | `INTEGRATION_TESTED`; outputs are explicitly experimental. No production-approved diagnosis model exists. |
| Cases and follow-up | Investigation cases and turns are persisted atomically with RLS. | `UNIT_TESTED`; paginated case list/read and owner-scoped follow-up observation routes are implemented; lifecycle transitions and consented reminders remain missing. |
| Personalization | Profile location/language/crops and farmer-confirmed memory notes are loaded for the agent. | `UNIT_TESTED`; optional crop stage, variety and constraints are not yet part of trusted profile context. |
| Speech | Authenticated Groq transcription and YarnGPT synthesis adapters/routes are present. | Live smoke evaluation completed: 5 natural Pidgin clips averaged 0.305 per-clip WER; 3 TTS-to-STT agriculture prompts averaged 0.133. The small sets are not representative farmer-quality evidence; see [speech report](../speech/speech-quality-smoke-eval.md). |
| Observability | Agent returns a bounded redacted event trace; API routes add request IDs and structured, privacy-limited completion logs. | `UNIT_TESTED`; metrics, retention and alerting are not configured. |
| Documentation | README and architecture notes describe the prototype. | `IN_PROGRESS`; some roadmap/backend checkpoints need reconciliation against the current code and these phase changes. |

## Phase B — crop capability registry

Implemented in `api/src/modules/crops/crop-capabilities.ts` and used by profile validation, agent inputs, RAG filters, the vision wire contract and STT crop vocabulary. The Flutter request parser and crop picker share the cassava, maize and pepper enum; TypeScript, Flutter and Python contract tests cover those identifiers.

- Farmer-facing investigation: current API and onboarding support cassava, maize and pepper.
- Evidence coverage: unavailable for all three until reviewed sources are approved and loaded.
- Image analysis: experimental model scores are available for all three; they are not diagnoses.
- Dataset scope: pinned baselines exist for cassava, maize and pepper; pepper cannot identify healthy plants.
- Database migration: legacy crop constraints still include additional identifiers. API validation and onboarding now constrain active use to the three prototype crops without deleting existing records.

## Phase C — evidence registry and retrieval

Existing deterministic chunk preparation, a service-role-only atomic ingestion RPC and reviewed-only lexical retrieval are preserved. Source metadata now includes author, version, license name/URL, reuse evidence and management categories. Approval requires a recorded reuse basis and reviewer/date. Review states use `discovered`, `under_review`, `approved`, `rejected` and `archived`. Retrieval carries attribution metadata through to the agent citation context.

Four IITA/NAERLS documents have been recorded as `DISCOVERED` in the [source register](../ml/evidence-source-register.md). Their inspected PDF text did not establish reuse permissions. No document was approved or ingested; the knowledge registry remains empty and source-backed recommendations remain unavailable. Semantic embeddings are still deferred pending model selection and evaluation.

## Phase E — case retrieval

Added authenticated, paginated case listing and owner-scoped case retrieval endpoints. Reads use the farmer's verified bearer token and Supabase RLS, validate the returned records, preserve ordered observations/citations and return a non-disclosing not-found response for inaccessible cases.

Farmer follow-up observations now append to their existing case through an authenticated route and an `auth.uid()`-scoped RPC. The observation type is explicit and timestamps are stored by the database. Cross-user attempts are included in the prepared integration suite but have not run against Supabase. Lifecycle transition enforcement and farmer-consented reminders remain outstanding. Existing agent follow-up turns still append to the same case.

## External verification gates

- Supabase MCP is configured as enabled with OAuth and the linked project reference. Earlier HTTP transport failures are not reproducible in this audit: migration listing, table inspection, read-only SQL and issue checks now succeed. All 16 migrations are applied, including the six-crop registry, evidence-provenance metadata and case follow-up migrations. The original transport failure’s cause cannot be established from current evidence. Supabase CLI and Docker are not available on this environment's PATH, so local pgTAP migration execution was not possible.
- Authenticated two-user integration and Storage tests remain unexecuted; disposable test-project credentials are not configured.
- The four discovered guidance PDFs are candidates only. None establishes reuse permission in the inspected PDF text, so ingestion is blocked pending rights decisions and human agronomy review.
- Three pinned Hugging Face sources were used for experimental demo training. Their manifests, declared licenses, hashes, counts and limits are in the [baseline report](../ml/crop-baseline-evaluation.md). Maize publisher/mirror counts conflict; pepper has no healthy class; no independent Nigerian evaluation or agronomist review exists. The snapshots are not production approval.
- A small live speech smoke evaluation is recorded, but no consented, human-reviewed STT/TTS evaluation set or listener ratings are available.
- Supabase authenticated-user, RLS and private Storage integration tests have not been run against a disposable test project. The separate model-service and API-to-service vision integration tests have run successfully.
- Reminder delivery has no configured notification provider; consented reminder workflows are not implemented.

## Next gates

1. Obtain a Nigerian agronomy review and reuse-rights decisions for evidence candidates. Current discoveries are listed in [the evidence source register](../ml/evidence-source-register.md); none is approved.
2. Reconcile dataset provenance and rights before any additional training or use beyond the demo. The current experiments and unresolved issues are in [the dataset audit](../ml/dataset-audit.md) and [baseline report](../ml/crop-baseline-evaluation.md).
3. Implement lifecycle transition enforcement and consented reminders while evidence/dataset reviews proceed independently.
4. Apply and test database migrations only in a configured non-production Supabase test project.
5. Run a brief human listening review of the generated speech, then collect consented agricultural Pidgin recordings; do not infer farmer speech quality from provider connectivity or synthetic round-trip scores.

## Verification performed for Phase B

- API unit suite: 32 test files, 126 tests passed.
- TypeScript typecheck: passed.
- Next.js production build: passed; case list and detail routes appear in the route manifest.
- Flutter suite: 12 tests passed; `flutter analyze` passed.
- ML suite: 51 tests passed, including live inference against all three real checkpoints; Ruff passed.
- Supabase pgTAP/schema tests: not run; no configured local/test database execution was performed for this phase.
- Hosted integration and end-to-end scenario: not run.
- API-to-ML-service integration: passed for a cassava held-out image; model-service integration passed for cassava, maize and pepper held-out images.
- Live provider checks: five public natural Pidgin clips and three YarnGPT-generated agricultural utterances were transcribed; results and limitations are in the [speech report](../speech/speech-quality-smoke-eval.md).
