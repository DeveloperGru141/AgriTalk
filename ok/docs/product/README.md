# Agritalk Project Documents

This folder contains the current product, architecture, user-experience and roadmap baseline for Agritalk. It distinguishes the hackathon MVP from the larger product vision so that the team can build ambitiously without overbuilding.

## Documents

1. [Product overview](01_PRODUCT_OVERVIEW.md) — farmer problem, autonomous-agent product definition, MVP boundary, Pidgin-first experience, RAG, personalization, trust and long-term direction.
2. [Technical architecture](02_TECHNICAL_ARCHITECTURE.md) — Flutter/Dart client, separate Node.js/TypeScript agent harness on Vercel, Supabase, RAG, tool registry, bounded agent loop, security and future extension points.
3. [User flow](03_USER_FLOW.md) — screen-by-screen farmer journey, autonomous investigation states, case persistence, follow-up and recovery paths.
4. [Product roadmap](04_PRODUCT_ROADMAP.md) — what we build now, what comes next and the long-term autonomous farm-management vision.

## Product definition

**Agritalk is an autonomous agricultural assistance agent that investigates crop problems, gathers and evaluates evidence, develops practical intervention plans and follows up with farmers. It begins with a focused crop-investigation MVP and is designed to evolve into an autonomous farm-management assistant.**

## Hackathon MVP boundary

The MVP demonstrates one complete workflow: farmer report → image/voice evidence → agent-selected tools → targeted clarification → grounded assessment → intervention plan → saved case → follow-up observation and reassessment. It is not a generic chatbot and it is not yet a full farm-management platform.

## Current technical baseline

- Flutter + Dart mobile application.
- Separate Node.js + TypeScript backend/agent harness deployed to Vercel.
- Supabase Auth, PostgreSQL, Storage and pgvector.
- Groq as the primary LLM inference candidate, subject to free-tier/model validation.
- Azure Speech `en-NG-AbeoNeural` as the prototype TTS voice for Nigerian English and Pidgin, based on the project owner's listening test; configure the Azure Speech key and region server-side.
- STT candidate selection based on Nigerian Pidgin and code-switching tests (benchmark Dynamic ASR and Whisper; do not assume either is validated).
- Vision limited to explicitly tested crop-condition classes.
- Nigerian Pidgin first, with natural Pidgin-English code-switching and English fallback.
- Initial crop choices: maize, cassava, tomato, rice, yam and pepper; validated diagnostic coverage will be narrower.
- Curated agricultural RAG with source metadata and reviewed content.
- Farmer onboarding, profile-aware personalization and diagnosis continuity.
- One modular backend and bounded agent workflow; no premature microservices or multiple agents.

## Long-term direction

After validating crop investigation with farmers, Agritalk can expand into planting calendars, crop monitoring, farm activity planning, reminders, farm records, resource/expense tracking, weather-aware guidance and season-level decision support. These capabilities belong in the roadmap, not the hackathon MVP.

## Hackathon judging alignment

The current positioning targets the Build track. The demo should make both the farmer impact and the agent-building process visible: conditional tool selection, evidence gathering, RAG grounding, policy checks, case persistence, testing and safe handling of uncertainty. The organisers’ judging criteria include impact, building with AI agents, innovation, feasibility and presentation; verify exact live wording and submission instructions before final delivery.
