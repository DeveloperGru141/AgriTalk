import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/demo_profile_store.dart';
import '../domain/farmer_profile.dart';
import '../../../core/auth/auth_providers.dart';
import '../../../core/network/api_providers.dart';

final demoProfileStoreProvider = Provider<DemoProfileStore>(
  (ref) => DemoProfileStore(SharedPreferencesAsync()),
);

final farmerProfileProvider =
    AsyncNotifierProvider<FarmerProfileController, FarmerProfile?>(
  FarmerProfileController.new,
);

class FarmerProfileController extends AsyncNotifier<FarmerProfile?> {
  @override
  Future<FarmerProfile?> build() async {
    // Keep this provider subscribed to sign-in and sign-out transitions. The
    // Supabase session getter below supplies the initial value before the auth
    // stream's first event arrives.
    ref.watch(authStateProvider);
    final store = ref.watch(demoProfileStoreProvider);
    final cached = await store.read();
    final token =
        ref.read(supabaseClientProvider)?.auth.currentSession?.accessToken;
    if (token == null) return cached?.isDemo == true ? cached : null;
    try {
      final profile = FarmerProfile.fromApiJson(
        await ref.read(apiClientProvider).getFarmerProfile(token),
      );
      await store.write(profile);
      return profile;
    } catch (_) {
      // A cached account profile has no owner identifier, so it must never be
      // shown when the authenticated profile request fails. Only local demo
      // identities may be used without a successful backend read.
      if (cached?.isDemo == true) return null;
      rethrow;
    }
  }

  Future<bool> save(FarmerProfile profile) async {
    state = const AsyncLoading();
    final result = await AsyncValue.guard(() async {
      await ref.read(demoProfileStoreProvider).write(profile);
      return profile;
    });
    state = result;
    return result.hasValue;
  }

  Future<void> clear() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      await ref.read(demoProfileStoreProvider).clear();
      return null;
    });
  }
}
