import 'package:dio/dio.dart';
import 'dart:typed_data';

import '../config/app_config.dart';
import 'api_contracts.dart';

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

  Future<Map<String, Object?>> getFarmerProfile(String accessToken) async {
    final response = await _authorizedGet('me/profile', accessToken);
    final payload = _map(response.data);
    return _map(payload['profile']);
  }

  Future<Map<String, Object?>> saveOnboarding({
    required String accessToken,
    required String language,
    required List<String> crops,
    String? state,
    String? lga,
  }) async {
    final response = await _dio.post<Object?>(
      'onboarding',
      data: {
        'preferredLanguage': language,
        'crops': crops,
        if (state != null && state.trim().isNotEmpty) 'state': state.trim(),
        if (lga != null && lga.trim().isNotEmpty) 'lga': lga.trim(),
      },
      options: Options(headers: _authHeaders(accessToken)),
    );
    return _map(_map(response.data)['profile']);
  }

  Future<TranscriptionResponse> transcribeAudio({
    required String accessToken,
    required Uint8List wavBytes,
    required String language,
  }) async {
    final form = FormData.fromMap({
      'audio': MultipartFile.fromBytes(wavBytes,
          filename: 'farmer-report.wav',
          contentType: DioMediaType('audio', 'wav')),
      'language': language,
    });
    final response = await _dio.post<Object?>(
      'speech/transcribe',
      data: form,
      options: Options(headers: _authHeaders(accessToken)),
    );
    return TranscriptionResponse.fromJson(response.data);
  }

  Future<AgentInvestigationResponse> investigate({
    required String accessToken,
    required AgentInvestigationRequest request,
  }) async {
    final response = await _dio.post<Object?>(
      'agent/investigate',
      data: request.toJson(),
      options: Options(headers: _authHeaders(accessToken)),
    );
    return AgentInvestigationResponse.fromJson(response.data);
  }

  Future<TtsAudioResponse> synthesizeSpeech({
    required String accessToken,
    required String text,
    required String language,
  }) async {
    final response = await _dio.post<List<int>>(
      'speech/synthesize',
      data: TextToSpeechRequest(text: text, language: language).toJson(),
      options: Options(
        headers: {
          ..._authHeaders(accessToken),
          'Accept': 'audio/mpeg',
        },
        responseType: ResponseType.bytes,
      ),
    );
    return TtsAudioResponse.fromDio(response);
  }

  Future<FarmerMemoryListResponse> getFarmerMemories(String accessToken) async {
    final response = await _authorizedGet('me/memories', accessToken);
    return FarmerMemoryListResponse.fromJson(response.data);
  }

  Future<MemoryReviewResponse> reviewFarmerMemory({
    required String accessToken,
    required String memoryId,
    required String decision,
  }) async {
    final response = await _dio.patch<Object?>(
      'me/memories',
      data: {'memoryId': memoryId, 'decision': decision},
      options: Options(headers: _authHeaders(accessToken)),
    );
    return MemoryReviewResponse.fromJson(response.data);
  }

  Future<VisionAnalysisResponse> analyzeImage({
    required String accessToken,
    required String crop,
    required Uint8List imageBytes,
    required String fileName,
    required String mediaType,
  }) async {
    final mediaParts = mediaType.split('/');
    if (mediaParts.length != 2 || imageBytes.isEmpty) {
      throw const FormatException('Invalid image upload.');
    }
    final form = FormData.fromMap({
      'crop': crop,
      'image': MultipartFile.fromBytes(
        imageBytes,
        filename: fileName,
        contentType: DioMediaType(mediaParts[0], mediaParts[1]),
      ),
    });
    final response = await _dio.post<Object?>(
      'vision/analyze',
      data: form,
      options: Options(headers: _authHeaders(accessToken)),
    );
    return VisionAnalysisResponse.fromJson(response.data);
  }

  Future<Response<Object?>> _authorizedGet(String path, String accessToken) =>
      _dio.get<Object?>(path,
          options: Options(headers: _authHeaders(accessToken)));

  Map<String, String> _authHeaders(String token) {
    if (token.trim().isEmpty) throw const ApiRequestException();
    return {'Authorization': 'Bearer $token'};
  }

  Map<String, Object?> _map(Object? value) {
    if (value is Map<String, Object?>) return value;
    if (value is Map) return value.map((key, value) => MapEntry('$key', value));
    throw const ApiRequestException();
  }

  void close() => _dio.close(force: true);
}

class ApiRequestException implements Exception {
  const ApiRequestException();
}
