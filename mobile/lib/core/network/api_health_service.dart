import 'dart:async';
import 'dart:convert';
import 'dart:io';

import '../config/app_config.dart';

class ApiHealthService {
  ApiHealthService({HttpClient? client}) : _client = client ?? HttpClient();

  final HttpClient _client;
  static const _timeout = Duration(seconds: 6);

  Future<void> check() async {
    final baseUrl = AppConfig.apiBaseUrl.replaceFirst(RegExp(r'/$'), '');
    final request =
        await _client.getUrl(Uri.parse('$baseUrl/health')).timeout(_timeout);
    request.headers.set(HttpHeaders.acceptHeader, 'application/json');

    final response = await request.close().timeout(_timeout);
    final body = await utf8.decoder.bind(response).join().timeout(_timeout);
    if (response.statusCode != HttpStatus.ok) {
      throw const ApiUnavailableException();
    }

    final payload = jsonDecode(body);
    if (payload is! Map<String, dynamic> || payload['status'] != 'ok') {
      throw const ApiUnavailableException();
    }
  }

  void dispose() => _client.close(force: true);
}

class ApiUnavailableException implements Exception {
  const ApiUnavailableException();
}
