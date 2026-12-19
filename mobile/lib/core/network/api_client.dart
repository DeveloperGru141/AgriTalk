import 'package:dio/dio.dart';

import '../config/app_config.dart';

class ApiClient {
  ApiClient()
      : _dio = Dio(
          BaseOptions(
            baseUrl: AppConfig.apiBaseUrl,
            connectTimeout: const Duration(seconds: 8),
            receiveTimeout: const Duration(seconds: 8),
            sendTimeout: const Duration(seconds: 8),
            headers: const {'Accept': 'application/json'},
          ),
        );

  final Dio _dio;

  Future<void> checkHealth() async {
    try {
      final response = await _dio.get<Object?>('health');
      final payload = response.data;
      if (response.statusCode != 200 ||
          payload is! Map<String, dynamic> ||
          payload['status'] != 'ok') {
        throw const ApiRequestException();
      }
    } on DioException {
      throw const ApiRequestException();
    }
  }

  void close() => _dio.close(force: true);
}

class ApiRequestException implements Exception {
  const ApiRequestException();
}
