# Agritalk mobile

Flutter client for the Agritalk voice-first crop investigation prototype. The app supports a clearly marked local demo profile and an authenticated farmer account. Signed-in farmers can record a voice report, review and edit the STT transcript, send it to the authenticated agent, continue follow-up turns, and save the case to their account.

## Configure and run

The Flutter app uses only the Supabase project URL and public anon/publishable key. Never include the Groq, TTS, service-role, or other provider secrets in a mobile build.

```sh
cd mobile
flutter pub get
flutter run \
  --dart-define=AGRITALK_API_BASE_URL=http://10.0.2.2:3000/api/v1 \
  --dart-define=AGRITALK_SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
  --dart-define=AGRITALK_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

`10.0.2.2` reaches the host machine from an Android emulator. For a physical device, use a reachable HTTPS API address. Release builds reject an HTTP API URL. The API base URL must include `/api/v1`.

For a temporary physical-device debug session on the same trusted Wi-Fi, the Android debug build permits cleartext traffic and can use the development machine's LAN address (for example, `http://192.168.1.20:3000/api/v1`). The debug-only manifest enables this; release builds keep Android's cleartext traffic restriction and `AppConfig` requires HTTPS. Start the API with `npm run dev -- --hostname 0.0.0.0` and connect the phone and computer to the same network. Do not use this HTTP configuration for public or release builds.

Configure Supabase Auth email/password sign-in for the same project used by the API. If email confirmation is enabled, a new farmer must confirm their email and then sign in. The API and Supabase must be configured and reachable for account features; without the two Supabase defines, the local demo remains available and account sign-in is hidden.

## Connected account flow

1. Sign up or sign in through Supabase Auth. The SDK persists the session locally.
2. The app loads the farmer profile from `GET /api/v1/me/profile`; a farmer without a profile is sent through account onboarding, which saves to `POST /api/v1/onboarding`.
3. The microphone records mono 16 kHz PCM and wraps it in WAV. `POST /api/v1/speech/transcribe` returns an editable transcript and review warning. The app does not send the transcript until the farmer taps send.
4. A farmer can choose or take a crop photo. The client resizes it before upload and sends it to `POST /api/v1/vision/analyze` with the Supabase access token. Model output and limitations are explicitly labeled; experimental scores are not diagnoses and are not saved as case evidence.
5. Each text turn calls `POST /api/v1/agent/investigate` with the Supabase access token. The API verifies ownership and saves turns in a case; later turns include its case ID.
6. The latest agent reply can be played through `POST /api/v1/speech/synthesize`. Pending memory suggestions are fetched from `GET /api/v1/me/memories` and must be explicitly confirmed or rejected through `PATCH /api/v1/me/memories` before they can personalize later replies.
7. “My Farm” signs out and clears the local profile cache. The backend remains the source of truth for account profile and case ownership.

Android microphone/camera permissions and iOS microphone, camera, and photo-library usage descriptions are configured. The demo path stays local: its sample transcript and scripted replies are labeled simulated and do not create account cases. Experimental crop-model output is labeled and is not presented as a diagnosis.

## Checks

```sh
flutter test
flutter analyze
flutter build web --release \
  --dart-define=AGRITALK_API_BASE_URL=https://YOUR_API_HOST/api/v1 \
  --dart-define=AGRITALK_SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
  --dart-define=AGRITALK_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Flutter unit/widget tests cover demo behavior, API contract parsing, and generated WAV headers. Live sign-in, provider-backed transcription and speech synthesis, memory confirmation, and database persistence require configured Supabase/API credentials and a reachable API; microphone and audio playback require a device smoke test before a production claim.
