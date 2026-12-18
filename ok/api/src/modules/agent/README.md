# Agent module boundary

# Agent module boundary

`POST /api/v1/agent/investigate` verifies the Supabase farmer, loads that farmer's selected crops and language, applies an atomic per-user quota, and runs the Groq-backed bounded loop. It persists each user/agent turn in an owner-scoped case; a follow-up request loads up to ten most recent turns through RLS. The current loop can select the reviewed-knowledge search tool; image inspection and speech transcription are not available tools yet.

The harness validates tool inputs and final JSON, limits provider turns and evidence calls, and permits assessment citations only when they point to reviewed sources returned by the repository. Traces contain event names, durations and result counts, not farmer text or hidden reasoning. Model failures and unsupported evidence produce a safe follow-up response.

The Supabase knowledge registry is currently empty. Until reviewed and reuse-cleared agricultural sources are ingested, the agent must not provide a diagnosis or treatment assessment. Farmer-approved follow-up reminders and lifecycle controls remain to be added; do not treat one request/response as the completed MVP journey.
