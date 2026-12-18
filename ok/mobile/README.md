# Agritalk mobile

Flutter client. Android and iOS wrappers are generated; the first screen currently checks the API health route and presents loading, connected, retry, and unavailable states. Onboarding, farm profile, and demo identity are implemented locally; diagnosis is the next product feature.

## Local development

```sh
flutter pub get
flutter run --dart-define=AGRITALK_API_BASE_URL=http://10.0.2.2:3000/api/v1
```

`10.0.2.2` targets the host machine from an Android emulator. For another device, set `AGRITALK_API_BASE_URL` to a reachable URL. Release builds require an HTTPS URL. The base URL is public configuration; never pass provider keys or Supabase service credentials to Flutter.

The demo profile is saved with local preferences on this device only. It is not a Supabase account, is not shared across devices, and is not sent to the API as an identity. Supabase-backed profile persistence follows after project setup.
