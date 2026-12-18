# Agritalk — Technical Architecture and Stack

**Document:** Implementation blueprint  
**Status:** Hackathon architecture baseline  
**Principle:** Build one bounded, genuinely tool-using autonomous crop-investigation workflow now. Keep the harness and data model extensible for future farm-management capabilities; do not build those capabilities or microservices during the hackathon.

---

## 1. Architecture decision

### Selected architecture

- **Client:** Flutter / Dart Android application.
- **Backend:** Node.js / TypeScript API deployed to Vercel.
- **Data platform:** Supabase Auth, PostgreSQL, Storage and pgvector.
- **Agent runtime:** A TypeScript agent harness with a bounded plan–act–observe–evaluate loop and typed tool registry.
- **AI:** External model APIs called only from the backend.
- **Knowledge retrieval:** Curated documents, embeddings and similarity retrieval through pgvector.

The mobile application calls the backend over HTTPS. The backend authenticates the farmer, loads relevant profile and case context, starts a bounded agent run, lets the agent select tools conditionally, validates tool results and evidence, decides whether to ask a question or return a qualified assessment, and saves the case and agreed follow-up. The LLM proposes plans and tool choices; deterministic backend policy validates permissions, supported coverage, safety rules and state transitions.

### Why not put the entire system in the mobile app?

For a quick demo, embedding more logic in Flutter may seem faster, but API keys and privileged credentials shipped inside an APK can be extracted. Obfuscation is not a dependable secret-management boundary. Client-only AI logic also makes it harder to change prompts or providers, apply usage limits, protect farmer records and centrally improve RAG.

We therefore choose a separate backend even though there are no production users yet. The backend remains a single modular application, not a complex distributed system. This creates a straightforward migration path without slowing the hackathon with unnecessary infrastructure.

### Architecture diagram

```mermaid
flowchart TD
    A[Farmer] --> B[Flutter / Dart App]
    B -->|HTTPS + farmer session| C[Node.js / TypeScript API on Vercel]
    C --> D[Auth and Profile Context]
    C --> E[Agent Harness: Plan / Act / Observe / Evaluate]
    E --> F[Speech / Language Provider]
    E --> G[Vision / Image Analysis]
    E --> H[RAG Retrieval]
    E --> I[Policy, Validation and Safety Gate]
    E --> M[Case State and Follow-up Manager]
    H --> J[(Supabase Postgres + pgvector)]
    D --> J
    C --> K[(Supabase Storage)]
    C --> L[External AI Provider APIs]
    I --> E
    M --> J
    E --> C
    C -->|structured result / optional audio URL| B
```

## 2. Stack selection

### 2.1 Mobile application

| Concern | Recommended technology | Use |
|---|---|---|
| App framework/language | Flutter + Dart | Android application and UI |
| App architecture | Feature-first MVVM with repositories/services | Keep screens separate from API and device logic |
| State management | Riverpod | Shared session, profile, onboarding and diagnosis state |
| Navigation | go_router | Named routes, redirects and guarded onboarding |
| HTTP client | Dio | API calls, multipart uploads, timeout and interceptors |
| Authentication/data SDK | supabase_flutter, only where useful | Supabase Auth session and supported client-side features |
| Image capture/selection | image_picker | Camera and gallery image selection |
| Audio recording | record | Capture farmer voice for server-side transcription |
| Audio playback | just_audio or a simple platform audio player | Play generated speech/audio responses when enabled |
| Secure token storage | flutter_secure_storage | Store the user session securely; never provider API keys |
| Local preferences | shared_preferences | Non-sensitive UI preferences and onboarding progress flags |
| Model serialization | json_serializable + freezed (optional) | Typed request/response models and immutable state |
| Accessibility/localisation | Flutter semantics + gen_l10n/intl | Large controls, readable labels and language strings |

**Hackathon simplification:** use only the packages required by the first working journey. Do not add a package just because it appears in this list. Keep provider-specific speech and model integrations behind interfaces so they can be changed after testing Pidgin support.

### 2.2 Backend

| Concern | Recommended technology | Use |
|---|---|---|
| Runtime | Node.js | Server-side execution on Vercel |
| Language | TypeScript | Typed request/response and agent modules |
| Framework | Next.js App Router, API-only | Route handlers deployed as Vercel Functions; no web UI required |
| Validation | Zod | Validate request bodies, query parameters and model outputs |
| Database client | @supabase/supabase-js | Server-side access to Postgres-backed Supabase services |
| Authentication | Supabase Auth JWT verification | Verify caller identity on protected routes |
| AI orchestration | Small custom TypeScript agent harness | Explicit workflow, tool registry, limits and evidence checks |
| Model provider abstraction | Provider SDKs or Vercel AI SDK where useful | Keep LLM/provider calls replaceable |
| Embeddings | One selected embedding API/model | Same model and dimensions for document and query embeddings |
| RAG storage/search | Supabase PostgreSQL + pgvector | Store chunks, metadata and embeddings; call a database retrieval function |
| File storage | Supabase Storage | Crop images and optional audio objects |
| Testing | Vitest | Unit and integration tests for API modules |
| Logging | Structured console/JSON logs with request IDs | Debugging without logging secrets or unnecessary farmer content |

**Backend shape:** one Next.js project deployed to Vercel. It contains API route handlers and modular server-side code. Do not split the agent, RAG, profile and diagnosis logic into separate deployed services for the hackathon.

### 2.3 Supabase services

- **Auth:** account/session identity. Phone OTP is a farmer-friendly option if the project has a configured and tested SMS provider; otherwise use a demo identity for the hackathon. Do not let authentication setup block the first clickable prototype.
- **PostgreSQL:** farmer profiles, farms, crop selections, conversations, diagnoses, feedback and knowledge metadata.
- **Storage:** private buckets for uploaded crop images and any retained audio. Issue short-lived signed upload/download URLs where appropriate.
- **pgvector:** embeddings for curated agricultural knowledge chunks.
- **Row Level Security (RLS):** enabled for farmer-owned records. Server-side service credentials must never be exposed to Flutter.

## 3. Runtime request flow

1. The farmer opens Flutter and completes or resumes onboarding.
2. Flutter obtains an authenticated session (or uses a clearly labelled demo profile during judging).
3. The farmer starts a diagnosis and records a voice message, attaches a photo, or both.
4. Flutter uploads media through an authenticated backend-authorised flow. The API records a private object reference; do not trust arbitrary file paths supplied by the client.
5. Flutter sends the transcript or audio reference, image reference, conversation ID and basic request metadata to the API.
6. The backend verifies the session and derives the farmer ID from the verified identity, not from a client-supplied ID.
7. The profile service loads only the farmer's permitted profile and relevant recent history.
8. The agent orchestrator decides which steps are needed: transcription, image analysis, follow-up question, RAG retrieval or diagnosis response.
9. The RAG module retrieves relevant reviewed passages, filtered by crop/condition and applicable region where metadata supports those filters.
10. The diagnosis/safety layer checks whether the evidence is sufficient and whether the requested recommendation is within the validated scope.
11. The response composer creates a structured answer, including likely explanation, evidence, next steps, uncertainty and source references.
12. The backend stores the conversation/diagnosis and returns a typed response to Flutter.
13. Flutter renders the response and optionally plays audio. The farmer can ask a follow-up in the same conversation.

## 4. RAG pipeline design

### 4.1 Ingestion (offline/admin process)

```text
Trusted source documents
        ↓
Source review and metadata entry
        ↓
Text extraction / cleanup
        ↓
Chunk by meaningful section (not arbitrary tiny fragments)
        ↓
Attach source, crop, condition, region and review metadata
        ↓
Generate embeddings with the selected embedding model
        ↓
Store chunks + embeddings in Supabase pgvector
        ↓
Run retrieval checks and agronomy review
```

The initial corpus should be intentionally small and relevant to the supported MVP conditions. Do not ingest random web pages and treat them as equally reliable.

### 4.2 Retrieval at answer time

1. Preserve the farmer's original wording.
2. Use language understanding to identify crop, symptoms, location/context and the farmer's question.
3. Create a retrieval query. If Pidgin retrieval quality is weak, generate a careful normalised English query while retaining the original text and meaning.
4. Generate an embedding using the **same embedding model and dimensions** used during ingestion.
5. Apply metadata filters where reliable: crop, condition, region, source review status.
6. Retrieve a small number of relevant chunks using pgvector similarity search. Keyword matching can be added if it improves results.
7. Pass retrieved passages and source metadata to the answer generator.
8. Require the response to distinguish retrieved evidence from model inference and to cite only retrieved sources.
9. If retrieval is weak or no suitable reviewed source is available, ask a question or state that Agritalk cannot safely provide a firm recommendation.

### 4.3 Knowledge record metadata

Each document/chunk should store at least:

- `source_id`, `source_title`, `publisher_or_organisation`, `source_url` or document reference;
- `published_at` and `reviewed_at`, where known;
- `crop_tags`, `condition_tags`, `region_tags`;
- `chunk_text`, `embedding`, `page_or_section`;
- `review_status`, `reviewer`, `version`.

A source without a date should not be assigned an invented date. Stale or superseded recommendations should be reviewable and removable.

## 5. Farmer onboarding and personalisation

### 5.1 Profile fields

**Required or strongly preferred for the first useful experience:**

- preferred language (Pidgin or English in the first iteration);
- one or more crops grown, where known;
- general location, preferably state and LGA/community if the farmer is comfortable sharing it.

**Optional, asked progressively or when relevant:**

- farm size band;
- crop growth/planting stage;
- soil information if known;
- irrigation/water access;
- available tools/resources or treatment constraints;
- farming experience band.

Do not require GPS coordinates. Do not ask for detailed farm information before it helps the user. Use “I don't know” and “Skip for now” options.

### 5.2 Personalisation context hierarchy

The agent should build its context from:

1. Current message and current diagnosis evidence.
2. Current conversation turns.
3. Farmer-approved profile and farm information.
4. Relevant past diagnoses and follow-up outcomes.
5. Retrieved agricultural knowledge.

Current evidence and trusted agricultural sources must take precedence over assumptions from profile history. Personalisation controls wording, relevance and follow-up questions; it does not increase diagnostic confidence.

### 5.3 Privacy and memory controls

- Use the authenticated user ID as the owner key for profile and diagnosis data.
- Apply RLS to farmer-owned database rows.
- Store only the information needed for the feature.
- Tell farmers why location, photos or history are requested.
- Let farmers edit their crop and farm details.
- Let farmers delete photos/history/profile data according to the product's retention policy.
- Do not use one farmer's records to answer another farmer's request.
- Do not put API keys, service-role credentials or secrets in client configuration.

## 6. Suggested database entities

This is a starting schema, not a final migration. Use UUID primary keys and timestamps. Add foreign keys and RLS policies in the actual SQL migrations.

| Table | Main purpose | Example fields |
|---|---|---|
| `profiles` | Farmer identity/preferences | `id` (auth user ID), `display_name`, `preferred_language`, `created_at` |
| `farms` | Farm context | `id`, `user_id`, `state`, `lga`, `community`, `farm_size_band`, `water_access`, `soil_type` |
| `farm_crops` | Crops grown by a farmer | `id`, `farm_id`, `crop`, `variety`, `growth_stage` |
| `consents` | Record user choices | `id`, `user_id`, `purpose`, `granted_at`, `revoked_at` |
| `conversations` | Diagnosis conversation | `id`, `user_id`, `status`, `created_at`, `updated_at` |
| `messages` | Conversation turns | `id`, `conversation_id`, `role`, `text`, `media_refs`, `created_at` |
| `diagnoses` | Structured diagnosis result | `id`, `conversation_id`, `user_id`, `crop`, `likely_conditions`, `confidence_band`, `evidence`, `recommendations`, `status` |
| `follow_ups` | Later observations | `id`, `diagnosis_id`, `user_id`, `observation`, `media_ref`, `created_at` |
| `feedback` | Farmer usefulness feedback | `id`, `user_id`, `diagnosis_id`, `rating`, `comment`, `created_at` |
| `knowledge_documents` | Source-level metadata | `id`, `title`, `publisher`, `source_url`, `published_at`, `review_status`, `version` |
| `knowledge_chunks` | Retrievable source passages | `id`, `document_id`, `chunk_text`, `embedding`, `crop_tags`, `condition_tags`, `region_tags`, `page_or_section` |

Do not put all of this into the hackathon database before it is needed. Start with `profiles`, `farms`, `farm_crops`, `conversations`, `messages`, `diagnoses`, `knowledge_documents` and `knowledge_chunks`.

## 7. Flutter project structure

Use a feature-first layout with clear separation between UI, application logic, repositories and device/API services. The Flutter architecture guide from the Flutter team describes the same broad separation of views, view models, repositories and services.

```text
agritalk_mobile/
├── android/
├── assets/
│   ├── images/
│   ├── icons/
│   └── audio/
├── lib/
│   ├── main.dart
│   ├── app/
│   │   ├── app.dart
│   │   ├── router.dart
│   │   ├── theme.dart
│   │   └── app_providers.dart
│   ├── core/
│   │   ├── config/
│   │   │   └── app_config.dart
│   │   ├── network/
│   │   │   ├── api_client.dart
│   │   │   ├── api_interceptors.dart
│   │   │   └── api_exceptions.dart
│   │   ├── auth/
│   │   │   ├── auth_service.dart
│   │   │   └── session_controller.dart
│   │   ├── audio/
│   │   │   ├── audio_recorder_service.dart
│   │   │   └── audio_player_service.dart
│   │   ├── media/
│   │   │   └── image_capture_service.dart
│   │   ├── storage/
│   │   │   └── local_preferences.dart
│   │   ├── errors/
│   │   ├── accessibility/
│   │   └── widgets/
│   ├── features/
│   │   ├── onboarding/
│   │   │   ├── data/
│   │   │   ├── domain/
│   │   │   └── presentation/
│   │   ├── home/
│   │   │   └── presentation/
│   │   ├── farm_profile/
│   │   │   ├── data/
│   │   │   ├── domain/
│   │   │   └── presentation/
│   │   ├── diagnosis/
│   │   │   ├── data/
│   │   │   ├── domain/
│   │   │   └── presentation/
│   │   ├── conversation/
│   │   │   ├── data/
│   │   │   ├── domain/
│   │   │   └── presentation/
│   │   ├── history/
│   │   │   ├── data/
│   │   │   ├── domain/
│   │   │   └── presentation/
│   │   └── settings/
│   │       └── presentation/
│   └── shared/
│       ├── models/
│       └── utils/
├── test/
│   ├── features/
│   └── core/
├── pubspec.yaml
└── README.md
```

### Flutter implementation rules

- Screens/widgets should not call Dio or Supabase directly. They call a ViewModel/Notifier.
- ViewModels coordinate user actions and expose UI state.
- Repositories define the app's source of truth and map API responses into domain models.
- Services wrap APIs and device capabilities such as microphone, camera and local preferences.
- Route guards send first-time users to onboarding and returning users to Home.
- Every async screen must represent loading, success, empty, error and retry states.
- A request must not disappear when the farmer temporarily loses connectivity; preserve the draft and offer retry.

## 8. Node.js / TypeScript backend project structure

Use a single Next.js App Router project as an API-only backend. The App Router route handlers run as Node.js functions on Vercel. No Next.js web pages are required for the mobile product.

```text
agritalk_api/
├── src/
│   ├── app/
│   │   └── api/
│   │       └── v1/
│   │           ├── health/route.ts
│   │           ├── onboarding/route.ts
│   │           ├── me/
│   │           │   ├── profile/route.ts
│   │           │   └── farm/route.ts
│   │           ├── uploads/
│   │           │   └── sign/route.ts
│   │           ├── diagnosis/
│   │           │   ├── sessions/route.ts
│   │           │   └── sessions/[sessionId]/
│   │           │       ├── messages/route.ts
│   │           │       └── follow-ups/route.ts
│   │           ├── diagnoses/route.ts
│   │           └── feedback/route.ts
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── authenticate-request.ts
│   │   │   └── authorization.ts
│   │   ├── onboarding/
│   │   ├── profiles/
│   │   ├── farms/
│   │   ├── agent/
│   │   │   ├── orchestrator.ts
│   │   │   ├── state.ts
│   │   │   ├── tool-registry.ts
│   │   │   └── response-schema.ts
│   │   ├── speech/
│   │   │   └── speech-provider.ts
│   │   ├── vision/
│   │   │   └── vision-provider.ts
│   │   ├── diagnosis/
│   │   │   ├── diagnosis-service.ts
│   │   │   ├── confidence-policy.ts
│   │   │   └── safety-policy.ts
│   │   ├── rag/
│   │   │   ├── query-planner.ts
│   │   │   ├── embedding-provider.ts
│   │   │   ├── retriever.ts
│   │   │   ├── source-policy.ts
│   │   │   └── answer-grounding.ts
│   │   ├── personalization/
│   │   │   ├── profile-context.ts
│   │   │   └── memory-service.ts
│   │   ├── storage/
│   │   └── feedback/
│   ├── lib/
│   │   ├── env.ts
│   │   ├── supabase-admin.ts
│   │   ├── supabase-user.ts
│   │   ├── logger.ts
│   │   └── errors.ts
│   └── types/
│       ├── api.ts
│       └── domain.ts
├── scripts/
│   └── ingest-knowledge.ts
├── supabase/
│   ├── migrations/
│   └── seed.sql
├── tests/
│   ├── unit/
│   └── integration/
├── .env.example
├── next.config.ts
├── package.json
├── tsconfig.json
└── README.md
```

### Backend module boundaries

- **Route handlers:** parse request, authenticate, validate with Zod, call a module and return a typed response. Keep business logic out of route files.
- **Agent orchestrator:** controls the order of speech, vision, RAG, follow-up and response steps. It should not have direct access to arbitrary database tables.
- **RAG module:** retrieves reviewed source passages and returns passages plus provenance metadata.
- **Personalization module:** loads only the authenticated farmer's permitted profile/context and creates a compact context object for the agent.
- **Diagnosis module:** applies supported-scope, confidence and safety rules before a result is saved or shown.
- **Provider adapters:** hide specific AI vendor SDKs behind interfaces so the provider can be changed without rewriting the agent workflow.

## 9. Suggested API contract

Use versioned JSON endpoints. For the MVP, ordinary request/response REST is sufficient; streaming can be added after the end-to-end journey works.

| Method and path | Purpose |
|---|---|
| `GET /api/v1/health` | Backend health check |
| `POST /api/v1/onboarding` | Create/update initial farmer profile and farm details |
| `GET /api/v1/me/profile` | Read current farmer profile |
| `PATCH /api/v1/me/profile` | Update language/preferences/profile fields |
| `GET /api/v1/me/farm` | Read farmer's farm and crop profile |
| `POST /api/v1/uploads/sign` | Request a short-lived upload URL for a photo/audio object |
| `POST /api/v1/diagnosis/sessions` | Start a diagnosis conversation |
| `POST /api/v1/diagnosis/sessions/{sessionId}/messages` | Send voice transcript/text plus optional media references |
| `POST /api/v1/diagnosis/sessions/{sessionId}/follow-ups` | Submit a follow-up observation |
| `GET /api/v1/diagnoses` | List the authenticated farmer's diagnosis history |
| `POST /api/v1/feedback` | Save feedback on usefulness/outcome |

Every protected endpoint derives the farmer ID from the verified session. Never accept an arbitrary `user_id` from the client as proof of ownership.

### Example diagnosis response

```json
{
  "sessionId": "uuid",
  "status": "needs_more_information",
  "assistantMessage": {
    "text": "I can see some signs, but I need to ask one more question before suggesting what to do.",
    "language": "pidgin",
    "audioUrl": null
  },
  "question": {
    "id": "q1",
    "text": "The yellowing start from the older leaves or the new leaves?",
    "answerType": "voice_or_choice",
    "choices": ["Older leaves", "New leaves", "Both", "I am not sure"]
  },
  "diagnosis": null,
  "sources": []
}
```

Possible statuses: `collecting_information`, `analysing`, `needs_more_information`, `result_ready`, `unsupported`, `human_review_recommended`, `failed_retryable`.

## 10. Security and operational basics

- Put model-provider keys, Supabase service-role key and other privileged secrets in Vercel environment variables.
- Flutter contains only the public API base URL and non-secret configuration.
- Authenticate protected endpoints and authorise every farmer-owned resource.
- Apply Supabase RLS to user-owned records. The server service-role client must bypass RLS only within tightly controlled server code and must never be sent to the client.
- Validate all request bodies, media types, file size and allowed image formats.
- Use private storage buckets and short-lived signed URLs.
- Add basic per-user rate limits and request-size limits before any public pilot.
- Do not log API keys, access tokens, raw audio, private image URLs or unnecessary personal content.
- Keep a request/correlation ID to trace a failure across the API and model calls.
- Configure function timeouts with the actual provider latency and Vercel plan limits in mind. Long-running model work may need asynchronous jobs or a dedicated worker later; do not assume a serverless request can run indefinitely.

## 11. Hackathon implementation order

### Phase 1 — App skeleton and secure backend

- Create Flutter project and feature folders.
- Create Next.js API-only TypeScript project.
- Deploy `/health` to Vercel.
- Configure Supabase project and environment variables.
- Connect Flutter to `/health`.

### Phase 2 — Onboarding and personalisation

- Implement a short onboarding flow.
- Save preferred language, selected crops and general location.
- Create profile/farm tables and access rules.
- Return profile context from the backend.

### Phase 3 — Main diagnosis journey

- Implement voice recording and text fallback.
- Implement image capture/selection and upload.
- Implement the bounded agent loop, typed tool registry, case state and explicit termination outcomes.
- Make tool selection conditional (for example, skip transcription when text is supplied; request a photo only when useful).
- Add chat/session endpoint and a repeatable crop-investigation workflow.
- Add clarification question, evidence insufficiency, human-referral and retry states.
- Persist diagnosis evidence, sources, plan and follow-up status.

### Phase 4 — RAG and grounded response

- Curate a small set of reviewed agricultural sources.
- Build ingestion and chunk/embedding process.
- Store/query embeddings with pgvector.
- Return retrieved source references with diagnosis response.
- Add unsupported/uncertain handling.

### Phase 5 — Test and polish

- Test Pidgin/code-switching examples.
- Test supported image conditions on separate examples from the training set.
- Verify profile data changes response language/context as intended.
- Test no network, failed upload, expired session and retry.
- Run a complete farmer journey without developer intervention.
- Demonstrate a second turn in which a new observation updates and reassesses the saved case.
- Capture a safe tool trace showing conditional calls, validated outputs and policy decisions.

## 12. Open technical decisions

The following should be selected only after a small proof-of-concept or hackathon requirement check:

- exact LLM and vision model provider;
- speech-to-text and text-to-speech provider, with measured Pidgin performance;
- embedding model and vector dimensions;
- exact image model and supported crop-condition labels;
- phone OTP versus demo/guest authentication for the hackathon;
- whether voice audio is retained or deleted after transcription;
- whether streamed responses are necessary for the demo.

Do not lock a provider simply because its SDK is convenient. Test Pidgin transcription, image performance, cost, latency and availability with real sample inputs.


## 13. Agent harness and autonomy design

### 12.1 The MVP agent's bounded goal

The agent's goal is to investigate one farmer-reported crop problem and produce a justified next step. Each run has a maximum step count, token/time budget, allowed tools, explicit case state and termination conditions. It must finish by returning one of: (a) ask one targeted follow-up question, (b) return a qualified evidence-backed assessment and action plan, (c) request better evidence, or (d) recommend qualified human assistance.

### 12.2 Agent loop

```mermaid
flowchart TD
    A[Receive farmer input] --> B[Load identity, profile and case state]
    B --> C[Plan next investigation step]
    C --> D{Choose permitted tool or response}
    D -->|Speech / image / profile / RAG / history tool| E[Execute tool through registry]
    E --> F[Validate output and update evidence state]
    F --> G{Enough reliable evidence?}
    G -->|No, useful question exists| H[Ask one targeted question]
    H --> A
    G -->|No, evidence cannot be improved| I[Explain uncertainty / refer to human expert]
    G -->|Yes| J[Build grounded intervention plan]
    J --> K[Save case and agreed follow-up]
    K --> L[Return result to farmer]
```

This is a controlled loop, not unrestricted autonomous execution. The model may suggest a tool call, but the harness checks its schema, permission, input size, user ownership, step budget and safety policy before execution. Tool outputs are treated as untrusted data, not instructions. The model cannot grant itself new permissions.

### 12.3 Initial tool registry

| Tool | Purpose | MVP status |
|---|---|---|
| `transcribe_farmer_audio` | Convert a voice recording to text | Core if voice STT is available |
| `analyse_crop_image` | Return supported visual observations, quality and calibrated/qualified scores | Core for selected validated conditions |
| `get_farmer_context` | Retrieve authorised profile and relevant farm context | Core |
| `retrieve_agricultural_evidence` | Search reviewed RAG passages and return source metadata | Core |
| `get_case_history` | Retrieve relevant previous observations for this case/farmer | Core |
| `save_diagnosis_case` | Persist evidence, assessment, sources and plan | Core |
| `create_follow_up_reminder` | Save a farmer-approved follow-up date/task | Core if notifications/reminders are implemented; otherwise save due date in case |
| `record_follow_up_observation` | Attach new farmer evidence to an existing case | Core |
| `synthesise_response_audio` | Generate spoken response | Optional, provider-dependent |

The agent should not call every tool on every turn. It chooses tools based on what is missing. For example, if the farmer sends text and a photo, it may skip transcription; if no photo is supplied, it may ask a symptom question rather than fail.

### 12.4 Agent state and structured outputs

Persist a structured case state rather than relying on a long chat transcript alone. Suggested state fields:

- `case_id`, `farmer_id`, `crop`, `crop_stage` (nullable), `location_context` (nullable);
- `reported_symptoms`, `onset`, `spread`, `recent_weather_or_water_context` where known;
- `media_refs`, `image_quality`, `vision_observations`;
- `follow_up_answers`;
- `retrieved_evidence` with source IDs and excerpts;
- `candidate_explanations` and evidence for/against each;
- `confidence_label`, `unsupported_reason`, `safety_flags`;
- `recommended_steps`, `avoidance_warnings`, `human_referral_reason`;
- `status`, `next_question`, `follow_up_due_at`, `created_at`, `updated_at`.

Use structured schemas (for example Zod) for every tool input/output and final agent response. Store source IDs and model/provider versions for reproducibility. Do not treat an LLM-generated confidence number as a calibrated probability.

### 12.5 Safety and termination policy

- Limit the number of tool calls and clarification turns per run.
- Require supported crop-condition coverage before a model label can be presented as a diagnosis.
- Keep visual model outputs, retrieved facts and LLM-generated hypotheses distinct.
- Require retrieved evidence for agronomic treatment guidance; preserve source and date.
- Do not invent pesticide rates, mixtures, product availability or application instructions.
- Escalate severe, ambiguous or unsupported cases to a local extension officer/agronomist.
- Never claim the agent performed a physical action. Reminders and plans are not completed farm work.
- Require farmer confirmation for reminders and any future consequential action.

## 14. Future architecture: autonomous farm management (not MVP)

The long-term direction is to reuse the same agent harness for additional bounded capabilities. Do not implement these modules during the hackathon; design stable interfaces and preserve relevant farm context only.

Potential future capability modules:

- `crop_diagnosis` — the MVP capability;
- `farm_monitoring` — time-series crop observations and alerts;
- `planting_planner` — planting windows and crop calendars;
- `farm_activity_manager` — tasks, schedules and reminders;
- `resource_manager` — input inventory, budgets and expenses;
- `farm_advisor` — season-level decision support.

Future data entities may include `farms`, `plots`, `crop_cycles`, `farm_tasks`, `farm_records`, `resource_inventory`, `expenses`, `weather_observations` and `monitoring_events`. These are roadmap concepts, not a requirement to create all tables now. For the MVP, keep `farmer_profiles`, `farmer_crops`, `diagnosis_cases`, `case_observations`, `knowledge_chunks`, `feedback` and (if needed) `follow_up_tasks` focused and normalised.

The architecture should keep model providers, tools, policies and domain workflows behind interfaces. A future farm planner can be added as another capability without moving API keys into Flutter or splitting the backend into microservices prematurely.

## 15. Hackathon agent demonstration and evaluation

The demo must visibly prove autonomy, not merely show a polished chat. Show the agent selecting tools conditionally, gathering missing evidence, using RAG sources, updating case state, deciding when evidence is sufficient, producing a plan and saving a follow-up. Include a compact developer-facing trace of tool calls and decisions (without exposing secrets or private chain-of-thought). Show tool inputs/outputs, evidence references, policy decisions and final state—not hidden reasoning.

Evaluate at least:

- correct tool selection and tool-call schema validity;
- whether follow-up questions are relevant and non-redundant;
- whether retrieved sources support the final advice;
- whether unsupported/ambiguous cases terminate safely;
- whether profile context is used correctly and respects user ownership;
- whether a new observation updates the correct case;
- latency, failure recovery and repeatability of the demo.

The hackathon judging rubric places substantial weight on real-world impact and building with AI agents, alongside innovation, feasibility and presentation. Our demo should therefore show both the farmer outcome and how the agent was directed, tested and checked. Confirm exact rubric wording and submission details against the live event page before final submission.

## 16. Official technical references

- [Flutter app architecture guide](https://docs.flutter.dev/app-architecture/guide) — views, view models, repositories and services.
- [Vercel Node.js runtime](https://vercel.com/docs/functions/runtimes/node-js) — TypeScript/JavaScript functions on the Node.js runtime.
- [Vercel Functions API reference](https://vercel.com/docs/functions/functions-api-reference) — function and Next.js route-handler conventions.
- [Supabase vector columns](https://supabase.com/docs/guides/ai/vector-columns) — pgvector embeddings and similarity search.
- [Supabase semantic search](https://supabase.com/docs/guides/ai/semantic-search) — embeddings and semantic retrieval.
- [Flutter image_picker package](https://pub.dev/packages/image_picker) — selecting an image or taking a new photo.
