# Agritalk mobile

Flutter client. The demo path includes local onboarding, a dark sage field-notes dashboard, and an animated guided crop-investigation preview. The preview has a sample Pidgin transcript and scripted follow-up replies; it is clearly marked simulated and does not call the authenticated agent, capture live audio, or save a case. `lib/core/network/api_contracts.dart` contains validated request/response parsers for agent investigations, reviewed citations, farmer memory, editable STT, TTS audio, API errors, and the vision response contract. Authenticated API workflows are not yet connected to the demo UI.

## Local development

```sh
flutter pub get
flutter run --dart-define=AGRITALK_API_BASE_URL=http://10.0.2.2:3000/api/v1
```

`10.0.2.2` targets the host machine from an Android emulator. For another device, set `AGRITALK_API_BASE_URL` to a reachable URL. Release builds require an HTTPS URL. The base URL is public configuration; never pass provider keys or Supabase service credentials to Flutter.

The demo profile is saved with local preferences on this device only. It is not a Supabase account, is not shared across devices, and is not sent to the API as an identity. Keep this boundary until the app has a verified Supabase Auth session.

## Contract checks

```sh
flutter test
flutter analyze
```
