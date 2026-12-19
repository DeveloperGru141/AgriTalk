import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:agritalk_mobile/core/network/api_contracts.dart';
import 'package:agritalk_mobile/core/crops/crop.dart';

const caseId = 'c3a7bb82-663a-4de3-8198-0223b624752e';
const sourceId = '68d3d7d0-d1ed-437d-bc00-6de7b1e04dd8';
const memoryId = 'b5a8732e-64b4-4e32-9e48-04028cae20f2';

void main() {
  group('agent request/response contracts', () {
    test('serializes only supported crop report fields', () {
      const request = AgentInvestigationRequest(
        crop: 'maize',
        message: '  Leaves are yellow.  ',
        language: 'pidgin',
        caseId: caseId,
      );
      expect(request.toJson(), {
        'crop': 'maize',
        'message': 'Leaves are yellow.',
        'language': 'pidgin',
        'caseId': caseId,
      });
      for (final crop in Crop.values.map((value) => value.name)) {
        expect(
            AgentInvestigationRequest(crop: crop, message: 'Help')
                .toJson()['crop'],
            crop);
      }
      expect(
          () =>
              const AgentInvestigationRequest(crop: 'plantain', message: 'Help')
                  .toJson(),
          throwsFormatException);
      expect(
          () => const AgentInvestigationRequest(crop: 'maize', message: ' ')
              .toJson(),
          throwsFormatException);
      expect(
          () => const AgentInvestigationRequest(
                  crop: 'maize', message: 'Help', language: 'hausa')
              .toJson(),
          throwsFormatException);
    });

    test('serializes TTS requests to the server language contract', () {
      expect(
          const TextToSpeechRequest(
                  text: '  How your farm dey? ', language: 'pidgin')
              .toJson(),
          {
            'text': 'How your farm dey?',
            'language': 'pidgin',
          });
      expect(
          () => const TextToSpeechRequest(
                  text: 'Hello', language: 'en-NG-AbeoNeural')
              .toJson(),
          throwsFormatException);
    });

    test('parses a grounded assessment and confirmed-memory suggestions', () {
      final result = AgentInvestigationResponse.fromJson({
        'caseId': caseId,
        'result': {
          'status': 'assessment_ready',
          'answer': 'Check the underside of affected leaves.',
          'followUpQuestion': null,
          'citations': [
            {
              'id': sourceId,
              'title': 'Maize field guide',
              'publisher': 'Extension Service',
              'canonicalUrl': 'https://example.org/guide',
              'section': 'Leaf symptoms',
              'page': 4,
            }
          ],
          'memorySuggestions': [
            {
              'category': 'farm_product',
              'content': 'Grows pepper for sale',
              'supportingQuote': 'I grow pepper for sale',
            }
          ],
        },
      });
      expect(result.caseId, caseId);
      expect(result.citations.single.page, 4);
      expect(result.citations.single.url.scheme, 'https');
      expect(result.memorySuggestions.single.category, 'farm_product');
    });

    test(
        'fails closed for uncited assessment, malformed citation, unknown status, and missing follow-up',
        () {
      Map<String, Object?> response(String status,
              {List<Object?> citations = const [],
              Object? followUp = 'When did this start?'}) =>
          {
            'caseId': caseId,
            'result': {
              'status': status,
              'answer': 'Please share more detail.',
              'followUpQuestion': followUp,
              'citations': citations,
              'memorySuggestions': <Object?>[],
            },
          };
      expect(
          () =>
              AgentInvestigationResponse.fromJson(response('assessment_ready')),
          throwsFormatException);
      expect(() => AgentInvestigationResponse.fromJson(response('unknown')),
          throwsFormatException);
      expect(
          () => AgentInvestigationResponse.fromJson(
              response('needs_more_information', followUp: null)),
          throwsFormatException);
      expect(
          () => AgentInvestigationResponse.fromJson(
                  response('assessment_ready', citations: [
                {
                  'id': sourceId,
                  'title': 'Guide',
                  'publisher': 'Publisher',
                  'canonicalUrl': 'javascript:alert(1)'
                },
              ])),
          throwsFormatException);
    });
  });

  test('parses editable STT response and rejects malformed language flags', () {
    final parsed = TranscriptionResponse.fromJson({
      'transcript': 'My cassava leaves dey curl.',
      'model': 'whisper-large-v3',
      'languageHint': 'pidgin',
      'editable': true,
      'useWarning': 'Review before sending.',
    });
    expect(parsed.transcript, 'My cassava leaves dey curl.');
    expect(parsed.editable, isTrue);
    expect(
        () => TranscriptionResponse.fromJson({
              'transcript': 'hello',
              'model': 'whisper-large-v3',
              'languageHint': 'hausa',
              'editable': false,
              'useWarning': 'review',
            }),
        throwsFormatException);
  });

  test('parses farmer-owned notes with timestamps and validates statuses', () {
    final note = FarmerMemoryItem.fromJson({
      'id': memoryId,
      'category': 'communication_preference',
      'content': 'Prefers short steps',
      'status': 'confirmed',
      'sourceCaseId': caseId,
      'createdAt': '2026-12-18T10:00:00Z',
      'confirmedAt': '2026-12-18T10:05:00Z',
    });
    expect(note.status, 'confirmed');
    expect(note.createdAt.isUtc, isTrue);
    expect(
        () => FarmerMemoryItem.fromJson({
              'id': memoryId,
              'category': 'farm_product',
              'content': 'Pepper',
              'status': 'rejected',
              'sourceCaseId': null,
              'createdAt': 'invalid',
              'confirmedAt': null,
            }),
        throwsFormatException);
    final list = FarmerMemoryListResponse.fromJson({
      'memories': [
        {
          'id': memoryId,
          'category': 'farm_product',
          'content': 'Grows pepper',
          'status': 'pending',
          'sourceCaseId': null,
          'createdAt': '2026-12-18T10:00:00Z',
          'confirmedAt': null
        },
      ]
    });
    expect(list.memories, hasLength(1));
    expect(MemoryReviewResponse.fromJson({'status': 'rejected'}).status,
        'rejected');
    expect(() => MemoryReviewResponse.fromJson({'status': 'pending'}),
        throwsFormatException);
  });

  test('parses vision abstentions and prevents unapproved model predictions',
      () {
    final abstained = VisionAnalysisResponse.fromJson({
      'contractVersion': '1',
      'requestId': caseId,
      'status': 'abstained',
      'model': null,
      'imageQuality': {
        'status': 'uncertain',
        'reasons': ['blur']
      },
      'predictions': [],
      'limitations': ['No validated model is available.'],
    });
    expect(abstained.status, 'abstained');
    expect(
        () => VisionAnalysisResponse.fromJson({
              'contractVersion': '1',
              'requestId': caseId,
              'status': 'prediction_available',
              'model': {
                'modelId': 'demo-maize',
                'version': '0.0.1',
                'stage': 'experimental'
              },
              'imageQuality': {'status': 'acceptable', 'reasons': []},
              'predictions': [
                {
                  'label': 'rust',
                  'score': 0.9,
                  'scoreType': 'uncalibrated_model_score'
                }
              ],
              'limitations': [],
            }),
        throwsFormatException);
  });

  test('parses explicitly flagged experimental model scores with their limitation', () {
    final response = VisionAnalysisResponse.fromJson({
      'contractVersion': '1',
      'requestId': caseId,
      'status': 'experimental_prediction',
      'model': {
        'modelId': 'agritalk-cassava-mobilenet-v3-small',
        'version': '0.1.0',
        'stage': 'experimental',
      },
      'imageQuality': {'status': 'acceptable', 'reasons': ['focus_not_assessed']},
      'predictions': [
        {
          'label': 'cassava_cm_cassava_mosaic',
          'score': 0.7,
          'scoreType': 'uncalibrated_model_score',
        }
      ],
      'limitations': ['Experimental model score only; not a diagnosis.'],
    });
    expect(response.status, 'experimental_prediction');
    expect(response.modelStage, 'experimental');
  });

  test('parses binary TTS and nested or flat API errors', () {
    final audio = TtsAudioResponse.fromDio(Response<List<int>>(
      requestOptions: RequestOptions(path: '/speech/synthesize'),
      statusCode: 200,
      data: [0xff, 0xfb, 0x90],
      headers: Headers.fromMap({
        'content-type': ['audio/mpeg'],
        'x-agritalk-speech-language': ['pidgin'],
      }),
    ));
    expect(audio.bytes, [0xff, 0xfb, 0x90]);
    expect(audio.language, 'pidgin');
    expect(
        ApiErrorResponse.fromJson({
          'error': {'code': 'unauthenticated'}
        }).code,
        'unauthenticated');
    expect(
        ApiErrorResponse.fromJson(
            {'error': 'invalid_json', 'message': 'Bad request'}).code,
        'invalid_json');
    expect(
        () => TtsAudioResponse.fromDio(Response<List<int>>(
              requestOptions: RequestOptions(path: '/speech/synthesize'),
              statusCode: 200,
              data: [],
              headers: Headers.fromMap({
                'content-type': ['application/json']
              }),
            )),
        throwsFormatException);
  });
}
