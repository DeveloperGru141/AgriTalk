import 'package:dio/dio.dart';
import '../crops/crop.dart';

class AgentInvestigationRequest {
  const AgentInvestigationRequest({
    required this.crop,
    required this.message,
    this.language,
    this.caseId,
  });

  final String crop;
  final String message;
  final String? language;
  final String? caseId;

  Map<String, Object?> toJson() {
    if (!Crop.values.any((value) => value.name == crop) ||
        message.trim().isEmpty ||
        message.length > 4000) {
      throw const FormatException('Invalid investigation request.');
    }
    if (language != null && !_languages.contains(language)) {
      throw const FormatException('Invalid response language.');
    }
    if (caseId != null && !_isUuid(caseId!)) {
      throw const FormatException('Invalid case identifier.');
    }
    return {
      'crop': crop,
      'message': message.trim(),
      if (language != null) 'language': language,
      if (caseId != null) 'caseId': caseId,
    };
  }
}

class AgentInvestigationResponse {
  const AgentInvestigationResponse({
    required this.caseId,
    required this.status,
    required this.answer,
    required this.citations,
    required this.memorySuggestions,
    this.followUpQuestion,
  });

  final String caseId;
  final String status;
  final String answer;
  final String? followUpQuestion;
  final List<AgentCitation> citations;
  final List<MemorySuggestion> memorySuggestions;

  factory AgentInvestigationResponse.fromJson(Object? value) {
    final root = _asMap(value, 'agent response');
    final result = _asMap(root['result'], 'agent result');
    final status = _requiredString(result['status'], 'status');
    if (!{'needs_more_information', 'assessment_ready', 'escalated'}
        .contains(status)) {
      throw const FormatException('Unsupported investigation status.');
    }
    final answer = _requiredString(result['answer'], 'answer');
    final followUp = result['followUpQuestion'];
    if (followUp != null && followUp is! String) {
      throw const FormatException('Invalid follow-up question.');
    }
    final citations = _asList(result['citations'], 'citations')
        .map(AgentCitation.fromJson)
        .toList(growable: false);
    final suggestions =
        _asList(result['memorySuggestions'], 'memory suggestions')
            .map(MemorySuggestion.fromJson)
            .toList(growable: false);
    if (status == 'assessment_ready' && citations.isEmpty) {
      throw const FormatException(
          'An assessment must include evidence citations.');
    }
    if (status == 'needs_more_information' &&
        (followUp is! String || followUp.trim().isEmpty)) {
      throw const FormatException('A follow-up question is required.');
    }
    return AgentInvestigationResponse(
      caseId: _uuid(root['caseId'], 'caseId'),
      status: status,
      answer: answer,
      followUpQuestion: followUp as String?,
      citations: citations,
      memorySuggestions: suggestions,
    );
  }
}

class TextToSpeechRequest {
  const TextToSpeechRequest({required this.text, required this.language});
  final String text;
  final String language;

  Map<String, Object?> toJson() {
    if (text.trim().isEmpty ||
        text.length > 4000 ||
        !_ttsLanguages.contains(language)) {
      throw const FormatException('Invalid text-to-speech request.');
    }
    return {'text': text.trim(), 'language': language};
  }
}

class AgentCitation {
  const AgentCitation(
      {required this.id,
      required this.title,
      required this.publisher,
      required this.url,
      this.section,
      this.page});
  final String id;
  final String title;
  final String publisher;
  final Uri url;
  final String? section;
  final int? page;

  factory AgentCitation.fromJson(Object? value) {
    final map = _asMap(value, 'citation');
    final url =
        Uri.tryParse(_requiredString(map['canonicalUrl'], 'citation URL'));
    if (url == null ||
        !{'http', 'https'}.contains(url.scheme) ||
        url.host.isEmpty) {
      throw const FormatException('Invalid citation URL.');
    }
    final page = map['page'];
    if (page != null && (page is! int || page < 1)) {
      throw const FormatException('Invalid citation page.');
    }
    return AgentCitation(
      id: _uuid(map['id'], 'citation id'),
      title: _requiredString(map['title'], 'citation title'),
      publisher: _requiredString(map['publisher'], 'citation publisher'),
      url: url,
      section: map['section'] as String?,
      page: page as int?,
    );
  }
}

class MemorySuggestion {
  const MemorySuggestion(
      {required this.category,
      required this.content,
      required this.supportingQuote});
  final String category;
  final String content;
  final String supportingQuote;

  factory MemorySuggestion.fromJson(Object? value) {
    final map = _asMap(value, 'memory suggestion');
    final category = _requiredString(map['category'], 'memory category');
    if (!_memoryCategories.contains(category)) {
      throw const FormatException('Invalid memory category.');
    }
    return MemorySuggestion(
      category: category,
      content: _requiredString(map['content'], 'memory content'),
      supportingQuote:
          _requiredString(map['supportingQuote'], 'supporting quote'),
    );
  }
}

class TranscriptionResponse {
  const TranscriptionResponse(
      {required this.transcript,
      required this.model,
      required this.languageHint,
      required this.editable,
      required this.useWarning});
  final String transcript;
  final String model;
  final String languageHint;
  final bool editable;
  final String useWarning;

  factory TranscriptionResponse.fromJson(Object? value) {
    final map = _asMap(value, 'transcription response');
    final language = _requiredString(map['languageHint'], 'languageHint');
    if (!_languages.contains(language) || map['editable'] != true) {
      throw const FormatException(
          'Unsupported or non-editable transcript response.');
    }
    return TranscriptionResponse(
      transcript: _requiredString(map['transcript'], 'transcript'),
      model: _requiredString(map['model'], 'model'),
      languageHint: language,
      editable: true,
      useWarning: _requiredString(map['useWarning'], 'useWarning'),
    );
  }
}

class FarmerMemoryItem {
  const FarmerMemoryItem(
      {required this.id,
      required this.category,
      required this.content,
      required this.status,
      required this.createdAt,
      this.confirmedAt,
      this.sourceCaseId});
  final String id;
  final String category;
  final String content;
  final String status;
  final DateTime createdAt;
  final DateTime? confirmedAt;
  final String? sourceCaseId;

  factory FarmerMemoryItem.fromJson(Object? value) {
    final map = _asMap(value, 'farmer memory');
    final category = _requiredString(map['category'], 'memory category');
    final status = _requiredString(map['status'], 'memory status');
    if (!_memoryCategories.contains(category) ||
        !{'pending', 'confirmed'}.contains(status)) {
      throw const FormatException('Invalid farmer memory status or category.');
    }
    return FarmerMemoryItem(
      id: _uuid(map['id'], 'memory id'),
      category: category,
      content: _requiredString(map['content'], 'memory content'),
      status: status,
      createdAt: _dateTime(map['createdAt'], 'createdAt'),
      confirmedAt: map['confirmedAt'] == null
          ? null
          : _dateTime(map['confirmedAt'], 'confirmedAt'),
      sourceCaseId: map['sourceCaseId'] == null
          ? null
          : _uuid(map['sourceCaseId'], 'sourceCaseId'),
    );
  }
}

class FarmerMemoryListResponse {
  const FarmerMemoryListResponse(this.memories);
  final List<FarmerMemoryItem> memories;

  factory FarmerMemoryListResponse.fromJson(Object? value) {
    final root = _asMap(value, 'farmer memory list');
    return FarmerMemoryListResponse(
      _asList(root['memories'], 'memories')
          .map(FarmerMemoryItem.fromJson)
          .toList(growable: false),
    );
  }
}

class MemoryReviewResponse {
  const MemoryReviewResponse(this.status);
  final String status;

  factory MemoryReviewResponse.fromJson(Object? value) {
    final map = _asMap(value, 'memory review response');
    final status = _requiredString(map['status'], 'memory review status');
    if (!{'confirmed', 'rejected'}.contains(status)) {
      throw const FormatException('Invalid memory review result.');
    }
    return MemoryReviewResponse(status);
  }
}

class VisionPrediction {
  const VisionPrediction(
      {required this.label, required this.score, required this.scoreType});
  final String label;
  final double score;
  final String scoreType;

  factory VisionPrediction.fromJson(Object? value) {
    final map = _asMap(value, 'vision prediction');
    final score = map['score'];
    final scoreType = _requiredString(map['scoreType'], 'scoreType');
    if (score is! num ||
        score < 0 ||
        score > 1 ||
        !{'uncalibrated_model_score', 'calibrated_score'}.contains(scoreType)) {
      throw const FormatException('Invalid vision prediction.');
    }
    return VisionPrediction(
        label: _requiredString(map['label'], 'label'),
        score: score.toDouble(),
        scoreType: scoreType);
  }
}

class VisionAnalysisResponse {
  const VisionAnalysisResponse({
    required this.requestId,
    required this.status,
    required this.imageQuality,
    required this.predictions,
    required this.limitations,
    this.modelId,
    this.modelVersion,
    this.modelStage,
  });
  final String requestId;
  final String status;
  final String imageQuality;
  final List<VisionPrediction> predictions;
  final List<String> limitations;
  final String? modelId;
  final String? modelVersion;
  final String? modelStage;

  factory VisionAnalysisResponse.fromJson(Object? value) {
    final map = _asMap(value, 'vision analysis response');
    if (map['contractVersion'] != '1') {
      throw const FormatException('Unsupported vision contract version.');
    }
    final status = _requiredString(map['status'], 'vision status');
    const statuses = {
      'prediction_available',
      'experimental_prediction',
      'abstained',
      'unsupported_crop',
      'poor_image_quality'
    };
    if (!statuses.contains(status)) {
      throw const FormatException('Unsupported vision status.');
    }
    final quality = _asMap(map['imageQuality'], 'image quality');
    final qualityStatus =
        _requiredString(quality['status'], 'image quality status');
    if (!{'acceptable', 'uncertain', 'poor'}.contains(qualityStatus)) {
      throw const FormatException('Invalid image quality status.');
    }
    final predictions = _asList(map['predictions'], 'predictions')
        .map(VisionPrediction.fromJson)
        .toList(growable: false);
    final limitations = _asList(map['limitations'], 'limitations')
        .map((item) => _requiredString(item, 'limitation'))
        .toList(growable: false);
    final model =
        map['model'] == null ? null : _asMap(map['model'], 'model identity');
    final modelStage =
        model == null ? null : _requiredString(model['stage'], 'model stage');
    if (modelStage != null &&
        !{'experimental', 'evaluated', 'production_approved'}
            .contains(modelStage)) {
      throw const FormatException('Invalid model stage.');
    }
    if (status == 'prediction_available' &&
        (modelStage != 'production_approved' ||
            qualityStatus != 'acceptable' ||
            predictions.isEmpty)) {
      throw const FormatException('Prediction is not eligible to display.');
    }
    if (status == 'experimental_prediction' &&
        (modelStage != 'experimental' ||
            qualityStatus != 'acceptable' ||
            predictions.isEmpty ||
            limitations.isEmpty)) {
      throw const FormatException('Experimental output requires visible limitations.');
    }
    if (!{'prediction_available', 'experimental_prediction'}.contains(status) &&
        (predictions.isNotEmpty || limitations.isEmpty)) {
      throw const FormatException('Invalid vision abstention response.');
    }
    if (status == 'poor_image_quality' && qualityStatus != 'poor') {
      throw const FormatException(
          'Poor-image response has inconsistent quality metadata.');
    }
    return VisionAnalysisResponse(
      requestId: _uuid(map['requestId'], 'requestId'),
      status: status,
      imageQuality: qualityStatus,
      predictions: predictions,
      limitations: limitations,
      modelId:
          model == null ? null : _requiredString(model['modelId'], 'modelId'),
      modelVersion: model == null
          ? null
          : _requiredString(model['version'], 'model version'),
      modelStage: modelStage,
    );
  }
}

class TtsAudioResponse {
  const TtsAudioResponse({required this.bytes, required this.language});
  final List<int> bytes;
  final String language;

  factory TtsAudioResponse.fromDio(Response<List<int>> response) {
    final contentType = response.headers
        .value(Headers.contentTypeHeader)
        ?.split(';')
        .first
        .trim();
    final language = response.headers.value('x-agritalk-speech-language');
    if (response.statusCode != 200 ||
        contentType != 'audio/mpeg' ||
        language == null ||
        !_ttsLanguages.contains(language) ||
        response.data == null ||
        response.data!.isEmpty) {
      throw const FormatException('Invalid speech audio response.');
    }
    return TtsAudioResponse(
        bytes: List.unmodifiable(response.data!), language: language);
  }
}

class ApiErrorResponse {
  const ApiErrorResponse(this.code);
  final String code;

  factory ApiErrorResponse.fromJson(Object? value) {
    final root = _asMap(value, 'API error');
    final error = root['error'];
    if (error is String && error.trim().isNotEmpty) {
      return ApiErrorResponse(error.trim());
    }
    final map = error is Map ? _asMap(error, 'API error details') : root;
    return ApiErrorResponse(_requiredString(map['code'], 'error code'));
  }
}

const _languages = {'pidgin', 'english'};
const _ttsLanguages = {'pidgin', 'nigerian_english'};
const _memoryCategories = {
  'communication_preference',
  'farm_product',
  'crop_variety',
  'farm_constraint',
  'advice_preference',
};

Map<String, dynamic> _asMap(Object? value, String name) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) {
    return value.map((key, value) => MapEntry(key.toString(), value));
  }
  throw FormatException('Invalid $name object.');
}

List<Object?> _asList(Object? value, String name) {
  if (value is List) return value.cast<Object?>();
  throw FormatException('Invalid $name list.');
}

String _requiredString(Object? value, String name) {
  if (value is String && value.trim().isNotEmpty) return value.trim();
  throw FormatException('Invalid $name.');
}

String _uuid(Object? value, String name) {
  final text = _requiredString(value, name);
  if (!_isUuid(text)) throw FormatException('Invalid $name.');
  return text;
}

bool _isUuid(String value) => RegExp(
        r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$')
    .hasMatch(value);

DateTime _dateTime(Object? value, String name) {
  if (value is String) {
    final parsed = DateTime.tryParse(value);
    if (parsed != null) return parsed.toUtc();
  }
  throw FormatException('Invalid $name date.');
}
