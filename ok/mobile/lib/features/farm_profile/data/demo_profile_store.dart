import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../domain/farmer_profile.dart';

class DemoProfileStore {
  DemoProfileStore(this._preferences);

  static const _profileKey = 'agritalk.demo_profile.v1';
  final SharedPreferencesAsync _preferences;

  Future<FarmerProfile?> read() async {
    final encoded = await _preferences.getString(_profileKey);
    if (encoded == null) return null;

    try {
      final decoded = jsonDecode(encoded);
      if (decoded is! Map<String, dynamic>) return null;
      return FarmerProfile.fromJson(decoded);
    } on FormatException {
      return null;
    }
  }

  Future<void> write(FarmerProfile profile) =>
      _preferences.setString(_profileKey, jsonEncode(profile.toJson()));

  Future<void> clear() => _preferences.remove(_profileKey);
}
