# Agritalk — Product Roadmap

**Purpose:** Preserve the long-term product vision while protecting the hackathon MVP from scope creep.

## Product vision

Agritalk evolves from an autonomous crop-investigation agent into an autonomous farming companion that helps local farmers make better decisions throughout the growing season. Voice is the accessible interface; the agent, its tools, farm context and follow-through are the product.

## Phase 1 — Hackathon MVP: Autonomous crop investigation

**Goal:** Prove that Agritalk can autonomously investigate one crop problem and help a farmer decide what to do next.

### Capabilities

- Pidgin-first voice and text input, with English fallback.
- Crop photo upload and analysis for a narrow, validated set of crop-condition classes.
- Farmer onboarding and minimal farm profile.
- Tool-using agent harness with bounded planning, conditional tool selection and explicit case state.
- Follow-up questions chosen based on missing evidence.
- Curated agricultural RAG with source traceability.
- Evidence-backed assessment, uncertainty handling and safe intervention plan.
- Diagnosis case persistence and farmer-approved follow-up reminder/observation.
- Reassessment when new evidence is submitted.

### Explicit exclusions

- Full farm dashboard or farm operations management.
- Planting/harvest calendar and whole-season task scheduling.
- Inventory, input purchasing, expense/accounting or marketplace features.
- Proactive whole-farm monitoring or automated field actions.
- Multiple specialised autonomous agents or microservices.
- Claims of diagnosing all diseases across all six onboarding crops.

### MVP success evidence

- A farmer can complete the main journey without developer help.
- The agent chooses tools conditionally rather than running a fixed script.
- Follow-up questions improve evidence quality and are relevant.
- Retrieved sources support the final guidance.
- Unsupported/ambiguous cases are handled honestly and safely.
- A saved case can accept a new observation and be reassessed.
- The demo can show tool activity, policy validation and test evidence without exposing hidden reasoning or secrets.

### Current implementation checkpoint (2026-12-18)

The backend foundation includes authenticated onboarding/profile routes, a bounded Groq tool-using evidence agent with profile-backed context and a database quota, persisted case turns with owner-scoped RLS, Groq transcription, YarnGPT synthesis, and a review-gated lexical source registry. The agent can autonomously decide when to retrieve evidence and whether to ask for more information; it cannot produce a supported assessment without retrieved reviewed sources. The registry is currently empty. The six-crop registry now aligns profile, agent, RAG, vision, Python ML and Flutter request contracts; image analysis remains disabled. Authenticated case list/read and follow-up observation APIs have been added. All 16 migrations are applied remotely. The current API unit suite (116 tests), typecheck and production build pass; the Flutter suite (10 tests) and ML suite (44 tests plus Ruff) pass.

Phase 1 is not complete. The knowledge registry has no approved source records; four institutional candidate PDFs still need rights and Nigerian agronomy review. Farmer-submitted observations, lifecycle transitions, consented reminders, image upload/inference, structured request-correlated observability, human-reviewed speech evaluation, and hosted Supabase Auth/Storage integration tests remain open. The Supabase MCP is responding; the cause of earlier transient transport failures is unknown. Continue inside Phase 1; do not start Phase 2 farm-operations features until farmers validate the investigation workflow and the Phase 1 exit evidence is demonstrated.

## Phase 2 — Farm operations assistant

**Entry condition:** The crop-investigation workflow has been tested with farmers, the team understands recurring needs and the data model is trustworthy.

Potential capabilities:

- Farm and plot management, including multiple plots and crop cycles.
- Planting and harvesting calendars based on location, season and crop.
- Farm activity planner with tasks, reminders and completion tracking.
- Crop-health observation timeline and opt-in monitoring alerts.
- Farm records for planting, inputs, treatments, observations and harvests.
- Resource and expense tracking, including input inventory and budget constraints.
- Weather-aware recommendations when reliable, current forecast data is available.
- Irrigation and nutrient-management planning grounded in local agronomic sources.

The agent should coordinate these capabilities through typed tools and explicit permissions. It may draft plans and reminders autonomously, but the farmer remains in control of consequential decisions.

## Phase 3 — Autonomous farming companion

Potential capabilities:

- Season-long farm context and proactive decision support.
- Cross-plot monitoring and anomaly prioritisation.
- Adaptive activity plans that respond to new observations, weather and farmer constraints.
- Harvest planning and post-harvest records.
- Farm performance summaries and decision-support insights.
- Optional integrations with trusted agricultural services, extension officers or approved input providers.

This phase requires field validation, robust data governance, reliable integrations and explicit action permissions. It must not be represented as physical autonomy unless connected systems actually perform verified actions.

## Architecture principles across phases

1. Keep Flutter as the farmer-facing interface; keep secrets and agent execution server-side.
2. Keep the Node.js/TypeScript backend modular, with typed tool contracts and domain boundaries.
3. Keep the agent harness bounded, observable, testable and policy-controlled.
4. Store farm context, diagnosis cases, observations and task state as structured data—not only chat history.
5. Record source metadata and freshness for agricultural, weather and other external evidence.
6. Require farmer consent for data use, notifications and consequential actions.
7. Make the agent explain what it did, what evidence it used and what remains uncertain.
8. Add new capabilities only when user research and validation justify them; do not prematurely split into microservices.

## Future capability modules (conceptual)

- `crop_diagnosis`
- `farm_monitoring`
- `planting_planner`
- `farm_activity_manager`
- `resource_manager`
- `farm_advisor`

These are future capability boundaries, not a requirement to create separate agents now. One orchestrator can route to modular tools/workflows as the product grows.

## Roadmap decision rule

A capability enters the next build phase only when there is evidence of farmer demand, a clear data source, a safe action boundary, measurable value and a feasible implementation path.
