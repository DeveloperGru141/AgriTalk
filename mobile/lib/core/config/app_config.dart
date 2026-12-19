import 'package:flutter/foundation.dart';

class AppConfig {
  const AppConfig._();

  static const _configuredApiBaseUrl = String.fromEnvironment(
    'AGRITALK_API_BASE_URL',
  );

  static String get apiBaseUrl {
    final configured = _configuredApiBaseUrl.trim();
    final uri = Uri.tryParse(configured);
    if (configured.isEmpty ||
        uri == null ||
        !uri.hasAuthority ||
        !{'http', 'https'}.contains(uri.scheme)) {
      throw const ApiConfigurationException();
    }
    if (kReleaseMode && uri.scheme != 'https') {
      throw const ApiConfigurationException();
    }
    return '${configured.replaceFirst(RegExp(r'/+$'), '')}/';
  }
}

class ApiConfigurationException implements Exception {
  const ApiConfigurationException();
}
