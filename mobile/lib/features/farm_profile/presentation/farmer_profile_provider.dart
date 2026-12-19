import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/demo_profile_store.dart';
import '../domain/farmer_profile.dart';

final demoProfileStoreProvider = Provider<DemoProfileStore>(
  (ref) => DemoProfileStore(SharedPreferencesAsync()),
);

final farmerProfileProvider =
    AsyncNotifierProvider<FarmerProfileController, FarmerProfile?>(
  FarmerProfileController.new,
);

class FarmerProfileController extends AsyncNotifier<FarmerProfile?> {
  @override
  Future<FarmerProfile?> build() => ref.watch(demoProfileStoreProvider).read();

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
