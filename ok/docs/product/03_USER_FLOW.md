# Agritalk — User Flow and Screen-by-Screen UX

**Document:** Farmer journey and navigation specification  
**Primary design goal:** A local farmer should always know what to do next, where they are, and how to return home without losing their work. The experience must also make the agent’s investigation, decisions and follow-through understandable without exposing technical internals.

---

## 1. UX principles

Agritalk must feel like a helpful autonomous crop-investigation assistant, not a complicated farm-management system. The MVP is deliberately limited to one crop-problem workflow; whole-farm planning and operations are future roadmap capabilities.

1. **One main action per screen.** Avoid presenting several equally important buttons.
2. **Speak first, type if needed.** The microphone is the clearest primary action, but typing and simple choices remain available.
3. **Use everyday words.** Do not ask farmers for technical terms they may not know.
4. **Ask only what is needed now.** Use progressive onboarding and ask diagnosis questions only when relevant.
5. **Show the next step.** Every screen must have a clear primary action, visible back/home route, or a helpful empty/error state.
6. **Never punish “I don't know.”** Include “Not sure” or “I don't know” whenever a question might be difficult.
7. **Keep work safe.** Preserve a draft if the farmer navigates away or loses connectivity.
8. **Design for low digital confidence.** Large touch targets, high contrast, few icons without labels, short sentences and audio guidance.
9. **No false certainty.** Explain when Agritalk needs another answer or cannot confidently identify a problem.
10. **Personalisation should be quiet and useful.** Use profile details to improve language and relevance without repeatedly reminding the farmer that data is being used.

## 2. Global navigation

Use a simple bottom navigation with three clearly labelled destinations:

- **Home** — start a crop conversation or continue a recent one.
- **My Farm** — view and edit crops and farm details.
- **History** — revisit previous diagnoses and follow-ups.

A clearly labelled **Profile / Settings** entry is available from the top of Home and My Farm. Avoid adding more bottom-navigation tabs for the MVP.

A persistent **Home** route must be available from secondary screens. If the farmer leaves an unfinished diagnosis, ask whether to keep the draft or discard it. Never silently erase a voice transcript or selected photo.

## 3. First-time journey at a glance

```mermaid
flowchart TD
    A[App launch] --> B[Welcome screen]
    B --> C{Continue how?}
    C -->|Phone sign-in if enabled| D[Verify phone]
    C -->|Hackathon demo| E[Demo farmer profile]
    D --> F[Choose language]
    E --> F
    F --> G[Farm basics: crops + optional location]
    G --> H[Home]
    H --> I[Talk about a crop]
    H --> J[My Farm]
    H --> K[History]
```

The exact authentication option depends on what is configured for the hackathon. If phone OTP is not ready, provide a clearly labelled demo mode rather than blocking testing. Do not ask a farmer to create a complicated password just to try the product.

## 4. Onboarding screens

Onboarding should be deliberately short: after welcome/identity, the farmer makes two useful choices—language and farm basics. Do not turn onboarding into a survey. Ask about farm size, planting stage, water access, soil or resources later, only when those details help with a specific diagnosis or the farmer chooses to complete their profile.

### Screen 0 — Welcome

**Purpose:** Explain the product in a few seconds and establish trust.

**Content:**

- Agritalk name and simple illustration.
- Short explanation: “Talk to Agritalk about a problem with your crops. You can also take a picture.”
- A short privacy reassurance: “Your farm details help us give more relevant advice. You can edit them later.”

**Primary button:** `Get started`  
**Secondary option:** `Try demo` (for hackathon testing, if enabled)

**Transitions:**

- `Get started` → Sign-in/identity screen if real account creation is enabled; otherwise → Language.
- `Try demo` → create/select a clearly labelled demo profile → Language.

**Do not:** show a long feature tour, ask for permissions immediately, or make the user read paragraphs.

### Screen 1 — Sign in or demo identity

**Purpose:** Give the farmer a way to keep their profile and diagnosis history.

**Recommended real-user option:** phone-number sign-in with OTP, if the SMS provider and Supabase configuration are tested. Keep the screen simple and explain why a phone number is needed.

**Hackathon fallback:** `Continue with demo profile`. A demo profile must be visibly marked as demo and must not be mistaken for a real private farmer account.

**Transitions:**

- Successful verification/demo selection → Language.
- Failed OTP → show a clear error, allow resend and edit number.
- Network unavailable → retain the number and show retry; do not pretend verification succeeded.

### Screen 2 — Choose how Agritalk should speak

**Purpose:** Establish the farmer's preferred response language before the assistant starts talking.

**Question:** “Which language would you like Agritalk to use?”

**Options:**

- Nigerian Pidgin (recommended for the first pilot)
- English

Use large selectable cards with a short spoken/text example for each option if possible.

**Primary button:** `Continue`  
**Secondary:** `Change later` is not needed here; choosing a default is required for a good first response.

**Transitions:** Continue → Crops.

### Screen 3 — Tell us about your farm

**Purpose:** Collect only the information needed to make the first answer relevant, on one simple screen.

**First question:** “Which crops do you grow?”

**Options:** maize, cassava, tomato, rice, yam and pepper. Multiple selection is allowed. Use large, labelled crop cards with a clear selected state. Include `I'm not sure` and `I grow another crop` only if the MVP can handle an unsupported-crop response honestly.

**Optional location row:** “Where is your farm?” with State and LGA/community fields that expand only when the farmer taps `Add location`. GPS can be offered as an optional convenience, never requested in the background. Explain that location helps make guidance more relevant.

**Primary button:** `Continue`  
**Secondary:** `Skip for now` for crops/location if the farmer is not ready.

**Transitions:** Continue/Skip → Home. Do not add a separate profile-confirmation screen. Show a small confirmation on Home, where the farmer can edit the details later.

**Progressive profile rule:** Do not ask farm size, soil type, planting stage or water access during first-run setup. Ask those details only when they are useful for a particular diagnosis or when the farmer opens My Farm.

## 5. Home screen

**Purpose:** Make the next useful action obvious.

### Layout priority

1. Friendly greeting using the preferred language.
2. One prominent primary button: **`Talk about a crop`**.
3. Secondary button: **`Add a crop photo`** or a clear photo shortcut.
4. A small **My crops** row based on onboarding selections.
5. A compact **Recent diagnosis** card, only when one exists.
6. Bottom navigation: Home / My Farm / History.

Do not put analytics dashboards, weather, market prices, farming articles or many feature cards on the initial Home screen. They distract from the central job: getting help with a crop problem.

**Transitions:**

- Talk about a crop → Diagnosis conversation.
- Add a crop photo → Photo capture/selection, then Diagnosis conversation.
- My crops → My Farm or start a diagnosis with that crop preselected.
- Recent diagnosis → Diagnosis detail.
- Bottom navigation → corresponding section.

## 6. Main autonomous crop-investigation journey

The diagnosis journey should feel like one guided conversation, not a maze of unrelated forms. Keep clarification questions inside the conversation screen whenever possible.

### Screen 5 — Diagnosis conversation

**Purpose:** Let the farmer state a goal/problem and give the agent enough starting evidence to begin an investigation.

**Top area:**

- Clear title: “Let's check your crop”.
- Crop selector showing a crop from the farmer's profile if known; farmer can change it.
- Visible progress/status text when the agent is working.

**Main area:**

- Conversation messages with large readable text.
- One prominent microphone button.
- A clearly labelled photo attachment button.
- A text field as an alternative, not the main interaction.

**First prompt:** “Tell me what is happening to your crop. You can speak or send a picture.”

**Voice interaction:**

1. Farmer taps microphone.
2. Show a clear recording state and elapsed time.
3. Farmer taps stop.
4. Show the captured transcript when available, with `Send`, `Record again` and `Edit words` options.
5. On send, show that Agritalk is checking the information.

Do not make a farmer hold a tiny button throughout a long explanation. Use a clear tap-to-start/tap-to-stop pattern.

**Photo interaction:**

1. Tap `Add photo`.
2. Open a simple bottom sheet: `Take a photo` / `Choose from phone` / `Cancel`.
3. Show preview with `Use photo` and `Take again`.
4. Return to the conversation with the photo attached.
5. Explain that a clear photo of the affected part is most useful.

**Transitions:**

- Send voice/text/photo → Investigation state in the same screen.
- Agent asks a question → farmer answers in the same screen.
- Enough evidence → Diagnosis result.
- Back/Home → preserve draft and ask whether to continue later or discard.

### Screen 6 — Investigation / clarification (same conversation screen)

**Purpose:** Let the agent gather only the missing information needed to improve the result. The agent decides whether to inspect the image, retrieve farm context, search agricultural knowledge or ask the farmer another question.

The assistant may ask one question at a time, with large answer choices and voice response available. Examples:

- “When did you first notice this?”
- “Is it affecting one plant or many plants?”
- “Are the older leaves or the new leaves affected?”
- “Have you noticed insects?”

Include `I'm not sure` and allow the farmer to answer by speaking. Do not ask all questions as a long questionnaire.

**Processing states:**

- “Listening to your message…”
- “Checking the picture…”
- “Looking for trusted farming guidance…”

Use one short status message at a time. Do not show technical terms such as embeddings, vector search or model inference. For the hackathon demo, provide an optional compact “What Agritalk checked” panel showing user-safe tool activity (photo checked, farm context considered, trusted guidance found). This is a transparency summary, not hidden chain-of-thought.

**Transitions:**

- Answer submitted → next question or result.
- More evidence needed → remain in conversation.
- Unsupported/unclear case → supportive uncertainty response and next options.
- Network/model failure → keep the last message and offer `Try again`.

### Screen 7 — Diagnosis result

**Purpose:** Present the outcome of the agent’s investigation, explain the evidence and turn it into a clear next action.

The result should be scannable, with plain language and audio playback if available.

**Recommended order:**

1. **What we think may be happening** — likely condition or possible causes.
2. **How sure are we?** — simple labels such as “Possible”, “Likely” or “Not enough information”; do not expose a false numeric probability.
3. **What we noticed** — symptoms in the photo and farmer's answers that support the explanation.
4. **What to do now** — a short numbered set of safe, actionable steps.
5. **What to avoid** — only when a source-backed warning is relevant.
6. **Sources used** — short source names, optionally expandable.
7. **Follow-up plan** — when to check again and what observation to report.
8. **When to get local help** — show when the case is serious, uncertain or outside validated scope.

**Primary action:** `Save case and follow-up` (or `Ask another question` if evidence is incomplete).  
**Secondary actions:** `Hear this advice`, `View sources`, `Report if this helped`.

**Transitions:**

- Ask a follow-up → reopen the same conversation.
- Save result → confirmation and stay on result.
- Home → Home; diagnosis remains in History.
- History → History list.

**Uncertain result state:** If evidence is insufficient, do not force a disease label. Say what is unclear, ask for a clearer photo or another answer, or recommend a local agricultural extension officer.

## 7. My Farm screens (MVP profile, not farm-management operations)

### Screen 8 — My Farm overview

**Purpose:** Give the farmer a simple place to see and update the profile context used by the investigation agent. This is not a farm operations dashboard in the MVP.

Show:

- selected crops as large cards;
- farm location, if supplied;
- simple farm context such as water access or current crop stage, if supplied;
- a clear `Edit farm details` button.

Avoid a complex map or analytics dashboard in the MVP.

**Transitions:**

- Tap a crop → crop detail/edit or start diagnosis for that crop.
- Edit farm details → Edit Farm screen.
- Add crop → crop selector.

### Screen 9 — Edit Farm

**Purpose:** Let the farmer correct or add information at any time.

Use the same simple controls used in onboarding. Show a save button and a clear cancel/back action. Confirm when changes are saved.

**Transitions:** Save → My Farm overview. Cancel → My Farm overview without changing saved values.

## 8. Case history and follow-up screens

### Screen 10 — History list

**Purpose:** Help farmers find previous checks without searching through long conversations.

Each history card should show:

- crop;
- date in a familiar format;
- short problem summary;
- result status, such as “Possible issue identified” or “Needs follow-up”.

Provide a simple empty state: “You haven't checked a crop yet. Start by telling Agritalk what you noticed.” with a `Talk to Agritalk` button.

**Transitions:** Tap a card → Diagnosis detail. Empty-state button → Diagnosis conversation.

### Screen 11 — Previous diagnosis detail

**Purpose:** Reopen the saved result and its relevant conversation context.

Show the original summary, sources, recommendations, photos if retained, and follow-up history. Clearly mark older advice as a past result; do not imply that the crop's current condition is unchanged.

**Primary action:** `Update Agritalk` / `Add follow-up`.

**Transitions:** Add follow-up → Follow-up input, then return to updated diagnosis. Home/History remains accessible.

### Screen 12 — Follow-up observation

**Purpose:** Let the farmer report whether the crop improved, worsened or stayed the same so the agent can reassess the original case using new evidence.

Ask one plain question: “How is the crop now?”

Choices: `Getting better`, `No change`, `Getting worse`, `Not sure`.

Allow optional voice note/photo. Submit and save the observation to the original diagnosis. The agent should compare it with previous evidence, retrieve updated relevant guidance if needed, and either update the assessment or explain why the evidence remains inconclusive.

**Transitions:** Submit → Updated diagnosis detail. Failure → keep draft and retry.

## 9. Profile and settings screens

### Screen 13 — Profile / Settings

Keep this small. Include:

- language preference;
- notification/audio preference if implemented;
- edit farm details;
- privacy and data controls;
- help/support;
- sign out.

### Screen 14 — Privacy and data controls

Explain in plain language what profile information and diagnosis history are stored. Provide controls to:

- view/edit profile information;
- delete a saved photo or diagnosis where supported;
- clear conversation history;
- request account/data deletion according to the app's implemented policy.

Ask for confirmation before destructive actions. Do not imply data has been deleted until the backend confirms success.

## 10. Error, empty and low-connectivity states

These are part of the user flow, not afterthoughts.

| Situation | What the farmer sees | Recovery action |
|---|---|---|
| No internet before starting | “Internet is not available. You can still prepare your message or try again when connected.” | Save draft locally; `Try again` |
| Upload fails | “Your photo did not send.” | Keep preview; `Retry upload` / `Remove photo` |
| Audio permission denied | Explain why microphone access is needed | `Open settings` and `Type instead` |
| Camera permission denied | Explain why camera access is needed | `Open settings` and `Choose from phone` |
| Speech not understood | “I didn't catch that. Try speaking again or type a few words.” | `Record again` / `Type instead` |
| Image unclear | “This picture is not clear enough to check.” | Show simple photo tips; `Take another photo` |
| Crop/condition unsupported | Explain the current limitation without blaming the farmer | `Ask a general question` / `Find local help` |
| Evidence insufficient | Explain what is missing | Ask one follow-up or request a better image |
| Backend/model timeout | “Agritalk is taking longer than expected.” | Preserve input; `Try again` |
| Session expired | “Please reconnect to continue.” | Re-authenticate and return to saved draft |
| No history | Friendly empty-state message | `Talk to Agritalk` |

## 11. Rules that prevent a farmer from getting lost

- Every screen has a visible title or clear spoken context.
- Every non-modal screen has an obvious next action and a consistent back route.
- Bottom navigation remains stable on Home, My Farm and History.
- A diagnosis conversation is treated as a saved session, not a disposable form.
- Onboarding progress is visible (for example, “Step 2 of 4”).
- Optional steps are labelled `Skip for now`.
- Do not show more than one new question at once during diagnosis.
- Use the same words for the same actions everywhere: `Talk`, `Add photo`, `Continue`, `Back`, `Home`.
- Use text labels beside icons. Do not rely on icons alone.
- Large microphone and camera controls must have accessible labels and clear recording/upload states.
- If the farmer leaves mid-task, restore the draft and offer `Continue where you stopped`.
- If the app cannot complete a task, explain what happened and show a recovery action. Never leave a blank screen or endless spinner.

## 12. Primary journey acceptance checklist

A farmer/tester should be able to complete this journey without help from a developer:

- [ ] Open the app and understand what Agritalk does.
- [ ] Start with a real account or clearly marked demo profile.
- [ ] Choose Pidgin or English.
- [ ] Select crops and optionally add location/farm context.
- [ ] Reach Home without completing every optional question.
- [ ] Start a crop check using one obvious action.
- [ ] Speak a symptom description in Pidgin or mixed Pidgin-English.
- [ ] Attach a photo or continue without one.
- [ ] Answer a clarifying question or choose “I'm not sure”.
- [ ] Receive a grounded result or a clear uncertainty response.
- [ ] Understand the next practical action.
- [ ] Return Home without losing the diagnosis.
- [ ] Find the saved result in History.
- [ ] Edit farm details or language later.
- [ ] Recover from an interrupted network request without starting over.

## 13. Suggested first prototype screen order

Implement and test in this order:

1. Welcome and identity/demo entry.
2. Language selection.
3. Farm basics (crop selection plus optional location on one screen).
4. Home.
5. Diagnosis conversation with microphone and photo attachment.
6. Investigation/clarification state inside the conversation.
7. Diagnosis result.
8. My Farm overview/edit.
9. History list/detail.
10. Profile/privacy settings.

For the earliest clickable prototype, authentication can be a clearly marked demo profile. Before testing with real farmers or storing real personal information, implement and test the selected authentication, access control and privacy flows.


## 14. Agent autonomy made visible in the user experience

The farmer should experience Agritalk as an assistant that takes responsibility for progressing a bounded investigation, while remaining transparent and under the farmer’s control. The interface should show meaningful progress, not a generic “AI is thinking” spinner.

### User-visible investigation states

1. **Understanding your report** — speech transcript or typed description is being interpreted.
2. **Checking the crop photo** — image quality and supported visual observations are being assessed.
3. **Looking at your farm context** — only relevant profile/history details are being used.
4. **Checking trusted farming guidance** — retrieved source material is being reviewed.
5. **Need one more detail** — the agent asks one targeted question and explains why it matters in simple language.
6. **Preparing your next steps** — evidence is sufficient for a qualified plan.
7. **Saved for follow-up** — the case and farmer-approved reminder/next check are stored.

Do not show internal chain-of-thought, raw prompts, private model reasoning or API details. A “What Agritalk checked” summary may show tool names, evidence categories and source references to build trust.

### Agent decision outcomes

The agent must be able to select among four visible outcomes:

- **Continue investigation:** ask one useful question or request a clearer image.
- **Return a qualified assessment:** show possible explanations, supporting evidence, limitations and safe next steps.
- **Escalate:** recommend a local extension officer/agronomist when the case is severe, ambiguous or outside validated coverage.
- **Stop safely:** explain that the available evidence cannot support a reliable conclusion.

### Follow-up loop

A saved case includes its original symptoms, image references (if retained), relevant answers, evidence sources, assessment, action plan and follow-up status. At the agreed time, the farmer can open the reminder or return to History and report “better”, “no change”, “worse” or “not sure”, optionally with a new photo or voice note. The agent reassesses the case; it does not assume that an earlier recommendation worked.

## 15. Future experience (roadmap only — do not build for MVP)

Agritalk is intended to evolve into an autonomous farm-management assistant. Future screens may include a farm dashboard, plots, crop-cycle timelines, planting/harvest calendar, farm activity planner, resource/expense records, monitoring alerts and season summaries. These are explicitly excluded from the hackathon MVP.

The MVP may retain only the minimum farm profile and diagnosis follow-up data needed to support the current investigation workflow. Do not add future dashboard tabs, schedules, inventory screens or accounting flows now. Keep the current navigation simple: Home, My Farm (profile/context) and History (cases).

