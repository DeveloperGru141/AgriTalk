# Agritalk — Product Overview

**Project:** Agritalk  
**Document:** What we are building  
**Status:** Hackathon product brief — working baseline  
**Product direction:** Voice-first autonomous agricultural assistance agent, beginning with crop investigation and expanding toward whole-farm management

---

## 1. Product in one sentence

**Agritalk is an autonomous agricultural assistance agent that helps local farmers investigate crop problems, gather and evaluate evidence, develop practical intervention plans and follow up on outcomes—starting with a focused crop-investigation MVP and evolving toward whole-farm management.**

## 2. The problem

Smallholder and local farmers can notice symptoms on their crops without knowing what is causing them or what action is appropriate. A plant may show spots, yellowing, curling, wilting, holes or poor growth. Similar visible symptoms can have different causes, so guessing or applying an unsuitable treatment can waste money and allow a problem to get worse.

Finding useful advice can also be difficult. Information may be written in technical language, assume reliable internet access, or expect a farmer to describe a problem using terminology they do not know. Text-heavy applications can create another barrier for people who would rather explain what they see by speaking.

Agritalk addresses two connected problems:

1. **The crop-support problem:** helping a farmer investigate an observable crop problem and decide on sensible next steps.
2. **The communication and access problem:** making that support easier to use through natural voice interaction, Nigerian Pidgin and clear explanations.

## 3. Who we are building for

The initial audience is local and smallholder farmers in Nigeria, including farmers who:

- are more comfortable speaking than typing;
- may describe symptoms in Nigerian Pidgin, English or a natural mixture of both;
- may not know formal names for pests, diseases or nutrient problems;
- have different crops, farm sizes, locations, experience levels and available resources;
- may have inconsistent connectivity or limited time to navigate an application.

The product must not assume that every farmer has the same literacy level, phone, connectivity, budget, farming method or access to agricultural inputs.

## 4. The proposed solution

Agritalk is a voice-first mobile interface to an autonomous agricultural assistance agent. A farmer can speak about a crop problem and optionally attach a photograph. The agent does more than generate a conversational answer: it maintains case state, decides what information is missing, selects tools, evaluates evidence, chooses whether to ask another question or prepare a plan, and schedules an agreed follow-up. The system combines:

- speech and language understanding;
- image analysis for supported crop conditions;
- follow-up questions to collect missing context;
- a curated agricultural knowledge base accessed through retrieval-augmented generation (RAG);
- the farmer's voluntarily supplied farm profile and relevant history;
- a response layer that explains findings in the farmer's preferred language and level of detail.

Agritalk should not simply return a disease label. It should help the farmer understand:

1. what the system observed;
2. what the likely explanations are;
3. what additional information would help distinguish them;
4. what safe, practical steps may be appropriate;
5. when the evidence is too weak and a local extension officer or qualified agronomist should be consulted.

## 5. Initial crop scope

The initial product is designed around six crops selected for the hackathon:

1. Maize
2. Cassava
3. Tomato
4. Rice
5. Yam
6. Pepper

These six crops define the initial onboarding choices and product scope. They do **not** mean that the first ML model will reliably diagnose every disease, pest or deficiency affecting all six crops.

For the MVP, the team must choose a smaller, explicit set of crop-condition combinations for which we can obtain suitable data, validate model performance and curate reliable recommendations. Unsupported crops or conditions must produce an honest limitation response rather than a fabricated diagnosis.

## 6. Core user experience

### 6.1 Voice-first, not voice-only

The primary interaction is speaking. A farmer should be able to tap one prominent microphone control, explain the issue naturally and hear or read the response. The farmer can also attach a photograph, type a short message or use simple selection chips when speaking is inconvenient.

### 6.2 Nigerian Pidgin first

The first language to test is Nigerian Pidgin, with natural Pidgin-English code-switching supported from the beginning. The assistant must understand common local descriptions instead of requiring formal agricultural vocabulary.

The system should preserve the farmer's meaning when normalising a question for retrieval or model processing. The response should use the farmer's chosen language and should not imitate a dialect in a caricatured or disrespectful way.

### 6.3 Ask before assuming

If a farmer says that leaves are yellow, Agritalk should not jump immediately to one disease. It may ask where the yellowing appears, how long it has been happening, whether other plants are affected, or whether the farmer has noticed insects or recent water stress.

### 6.4 Practical, locally aware guidance

Recommendations should consider the farmer's crop, location where provided, growth stage, farming context and available resources. The system should avoid assuming that a particular chemical, product, machine or service is available or affordable. Where treatment advice is given, it must be grounded in approved, credible agricultural guidance and include appropriate safety cautions.

## 7. Personalisation and onboarding are core features

Personalisation is not an optional cosmetic feature. Agritalk should understand enough about each farmer to make its questions and explanations relevant.

### Onboarding collects a small, useful profile

The first-run setup should be short and progressive. Ask for information in plain language, one small step at a time. The farmer can skip non-essential questions and update their answers later.

Initial profile fields:

- preferred response language: Nigerian Pidgin or English for the first release;
- general farm location: state and LGA/community, with GPS optional;
- crops the farmer grows: maize, cassava, tomato, rice, yam and/or pepper;
- optional farm context: planting stage, farm size band, irrigation/water access, soil information if known, and relevant constraints or resources.

Do not make the farmer answer technical questions they may not understand. Offer choices such as **“I don't know”** and **“Not sure”**. Ask more detailed questions only when they are relevant to a diagnosis.

### How the profile changes responses

A farmer's profile can help Agritalk:

- use the farmer's preferred language and response style;
- ask about crops the farmer actually grows;
- prioritise regionally relevant knowledge where a reliable source supports it;
- avoid recommending resources the farmer has said they cannot access;
- remember previous diagnoses and follow-up outcomes when relevant;
- avoid asking the same background questions repeatedly.

Personalisation must not alter the underlying evidence, invent a diagnosis, or hide uncertainty. The farmer can view, correct and delete profile information and can reset conversation memory.

## 8. RAG: grounded agricultural knowledge

Agritalk will use retrieval-augmented generation to ground explanations and recommendations in a curated agricultural knowledge base.

The first knowledge corpus should be small and carefully checked rather than broad and unverified. Candidate sources include Nigerian agricultural research and extension organisations, universities, recognised international agricultural organisations, crop-protection guidance and other authoritative publications.

Each stored knowledge item should retain source metadata, such as:

- source title and organisation;
- source URL or document reference;
- publication/revision date where available;
- crop and condition tags;
- relevant region or climate context where supported;
- content owner/reviewer and review status.

At answer time, the backend retrieves relevant passages using the crop, symptoms, farmer context and the question. The agent uses those passages to construct an explanation and practical next steps. It should show source names or references where possible.

If useful evidence cannot be retrieved, Agritalk should say so and ask a follow-up question or recommend human assistance. It must not pretend that a generated answer came from a source that was not retrieved.

## 9. Autonomy: what makes Agritalk an agent rather than a chatbot

A chatbot primarily responds to the latest message. Agritalk must manage a bounded goal over multiple steps: investigate a crop problem and help the farmer decide what to do next. The agent should be able to:

1. **Plan an investigation:** identify the evidence needed for the current case.
2. **Select and call tools:** use speech transcription, image analysis, farmer-profile retrieval, agricultural RAG and case-history tools as appropriate.
3. **Ask targeted questions:** request missing evidence one question at a time rather than guessing.
4. **Evaluate evidence:** compare model observations, farmer answers and retrieved sources; detect contradictions and unsupported conditions.
5. **Choose the next action:** continue investigating, return a qualified result, request a better image or recommend human expertise.
6. **Create a practical plan:** provide prioritised, evidence-grounded next steps.
7. **Maintain continuity:** save the case, create a farmer-approved follow-up reminder and reassess new observations against the previous case.

The agent operates within explicit permissions. It may autonomously retrieve information, analyse submitted evidence, draft plans and create reminders the farmer has agreed to. It must not claim to perform physical farm work, purchase inputs, apply chemicals or contact third parties unless a future, separately authorised capability actually exists. High-impact or hazardous recommendations require validated sources and appropriate safeguards.

### MVP autonomy boundary

The hackathon MVP proves one complete autonomous workflow: **crop-problem investigation → evidence gathering → clarification → grounded assessment → intervention plan → saved case → follow-up observation/reminder**. It does not attempt to autonomously manage the farmer’s entire operation. The agent should use a real tool loop with conditional decisions, not a hard-coded sequence disguised as autonomy.

## 10. What makes Agritalk different

Agritalk's differentiation is the combined farmer experience, not any single technology in isolation.

| Basic plant-identification experience | Agritalk's intended experience |
|---|---|
| Starts and ends with a photo | Accepts natural voice descriptions and optional photos |
| Returns a label | Investigates symptoms and asks follow-up questions |
| Treats every user the same | Uses a farmer-approved profile and relevant history |
| May give generic advice | Retrieves agricultural evidence and adapts the explanation to the farm context |
| Can sound certain from weak evidence | Communicates uncertainty and asks for more information |
| One-time output | Supports diagnosis history and follow-up observations |

We should not claim that Agritalk is the first or only product with these capabilities. Our claim is that we are deliberately combining them around the needs and communication habits of local farmers.

## 11. MVP feature scope

### Must work in the hackathon demonstration

- A simple Flutter Android application.
- Clear first-run onboarding with language and farm profile setup.
- Nigerian Pidgin and English interaction, including code-switching tests.
- Farmer can describe a crop problem by voice; text fallback is available.
- Farmer can attach a crop photograph.
- The agent can ask at least one useful follow-up question.
- Image analysis works for a clearly defined, tested subset of crop conditions.
- A small curated RAG corpus supplies relevant evidence and source references.
- Responses use farmer profile information where appropriate.
- A diagnosis summary gives likely cause(s), evidence, next steps and uncertainty.
- The farmer can access a recent diagnosis or follow-up.
- The agent conditionally selects at least two relevant tools and can explain why it needs another piece of evidence.
- The agent can choose between asking another question, returning a qualified assessment, or escalating an uncertain case.
- A saved case supports a follow-up reminder/observation and reassessment.
- API keys remain on the backend, not inside the mobile binary.

### Good to have, after the core path works

- Audio playback of responses.
- Diagnosis history across sessions.
- Farmer feedback on whether advice helped.
- Saved farm observations and photo timeline.
- Better low-connectivity handling and queued uploads.
- A visible agent activity/evidence timeline for the demo, showing which tools ran and what evidence informed the result.
- More crops, languages and regional knowledge coverage.

### Not part of the first MVP

- A claim to diagnose every condition across all six crops.
- Automated pesticide prescriptions without validated, locally applicable guidance.
- Marketplace, payments, input purchasing or logistics.
- Full farm-management or accounting software (future roadmap, not MVP).
- Autonomous planting calendars, whole-season scheduling, resource/expense management, weather-triggered operations or proactive farm-wide monitoring (future roadmap).
- Social feeds or farmer-to-farmer messaging.
- Training a large foundation model from scratch.
- A microservice architecture or a separate deployment for every AI component.

## 12. Safety and trust principles

1. **Evidence before confidence:** diagnoses are hypotheses supported by evidence, not unquestionable facts.
2. **No invented sources:** only cite knowledge that was actually retrieved.
3. **No unsafe certainty:** when symptoms are ambiguous, ask questions or recommend a qualified local adviser.
4. **Practical recommendations:** prefer clear, low-risk steps; treatment advice must be grounded in reviewed sources and relevant safety rules.
5. **Profile privacy:** collect only information that improves the service, explain why it is requested, and allow correction or deletion.
6. **Farmer control:** the farmer can skip optional onboarding, change language, edit farm details and clear personal history.
7. **Respectful language:** use simple, respectful communication without making assumptions about education or ability.

## 13. Success measures for the hackathon

The team should demonstrate and measure:

- onboarding completion and whether farmers understand each question;
- whether the app can correctly capture and interpret a sample Pidgin/code-switched request;
- whether image analysis recognises the supported conditions on a held-out test set;
- whether follow-up questions improve the quality of the diagnosis;
- whether RAG retrieves relevant, trustworthy passages;
- whether profile details change the answer in a useful and correct way;
- whether a farmer can complete the primary journey without getting stuck;
- whether the system clearly acknowledges unsupported or uncertain cases.

Avoid claiming yield increases, reduced losses or improved income from a hackathon prototype. Those are longer-term outcomes that require field evaluation.

## 14. Product and architecture decisions recorded

| Decision | Current choice | Reason |
|---|---|---|
| Mobile application | Flutter + Dart | One mobile codebase and a consistent, accessible experience |
| Backend | Separate Node.js + TypeScript API on Vercel | Keeps credentials and agent logic server-side while remaining quick to prototype |
| Backend shape | One modular API application, not microservices | Lower setup and deployment overhead for the hackathon |
| Data layer | Supabase Auth + PostgreSQL + Storage + pgvector | One managed data platform for identity, profiles, files and vector retrieval |
| Agent orchestration | TypeScript agent harness with bounded planning/tool loop | The agent can select tools, track case state, validate evidence and decide the next step |
| RAG | Curated corpus + embeddings + pgvector retrieval | Grounds answers in reviewed agricultural material |
| Personalisation | Farmer profile + relevant conversation/diagnosis context | Makes advice and questions more relevant to each farmer |
| Initial language | Nigerian Pidgin with English/code-switching | Matches the first target interaction and test plan |
| Initial crops | Maize, cassava, tomato, rice, yam and pepper | Agreed initial crop scope; actual diagnosis coverage will be narrower and validated |

### Why keep a separate backend even for a hackathon?

The hackathon has no production users yet, and we want to prototype quickly. We are still choosing a separate backend because it is a small amount of additional structure now and gives us a clean boundary for API keys, RAG, farmer profiles and agent workflows. We do not need to over-engineer it: one Node.js/TypeScript project on Vercel is enough. If the project grows, we can expand or move backend components without rewriting the Flutter application.

**Never bundle provider API keys, database service-role keys or privileged secrets into the Flutter application.** Mobile application packages can be inspected. The app should call our authenticated backend API instead.

## 15. Current assumptions to verify against the hackathon brief

- Required platform(s), submission format and judging criteria.
- Whether a working Android APK, public demo or deployed API is required.
- Whether there are required AI providers, models or partner tools.
- Whether there are restrictions on external APIs, paid services or cloud platforms.
- The actual hackathon timeline and any required technical deliverables.
- Whether the team must demonstrate live use with farmers or can use scripted test scenarios.

These are open items, not confirmed hackathon rules.


## 16. Long-term product vision: autonomous farm management

Agritalk should eventually grow from a crop-investigation agent into a persistent assistant that helps a farmer manage the entire growing season. This is a product direction, **not part of the hackathon MVP**. Potential future capabilities include:

- planting, input and harvesting calendars tailored to crop, location and season;
- crop-health monitoring across plots and time, including proactive alerts where reliable observations exist;
- farm activity planning and task reminders;
- farm records for planting dates, treatments, observations, harvests and costs;
- resource and expense tracking, with budget-aware planning;
- weather-aware recommendations when trustworthy forecast data is available;
- irrigation, soil fertility and nutrient-management planning grounded in local agronomy;
- season-level summaries and decision support.

The future system should coordinate specialised capabilities through the same agent harness, but we should not create multiple independent agents or implement these modules during the hackathon. The MVP should establish reliable identity, farm context, case history, tool contracts, permissions and auditability so these capabilities can be added later.

### Product evolution

1. **Now — Crop investigation agent:** investigates a reported crop problem and follows up on the case.
2. **Next — Farm operations assistant:** helps organise activities, schedules, records and monitoring across a farm.
3. **Long term — Autonomous farming companion:** maintains season-long context and proactively supports decisions, while keeping the farmer in control of consequential actions.

### Future autonomy principles

- Proactive actions must be based on current, relevant data and explain their rationale.
- The farmer controls notification frequency, permissions and connected data sources.
- Plans are recommendations until the farmer approves an action with real-world consequences.
- Weather, market, input and agronomic data must carry freshness and source metadata.
- The agent must distinguish reminders and plans from completed physical actions.
