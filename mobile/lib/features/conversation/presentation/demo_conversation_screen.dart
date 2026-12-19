import 'dart:async';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:record/record.dart';
import 'package:audioplayers/audioplayers.dart';

import '../../../core/theme/agritalk_tokens.dart';
import 'package:go_router/go_router.dart';

import '../../../core/auth/auth_providers.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_contracts.dart';
import '../../../core/network/api_providers.dart';
import '../../farm_profile/domain/farmer_profile.dart';
import '../../farm_profile/presentation/farmer_profile_provider.dart';
import '../data/wav_audio.dart';

class DemoConversationScreen extends ConsumerStatefulWidget {
  const DemoConversationScreen({super.key, this.crop = Crop.cassava});

  final Crop crop;

  @override
  ConsumerState<DemoConversationScreen> createState() =>
      _DemoConversationScreenState();
}

class _DemoConversationScreenState
    extends ConsumerState<DemoConversationScreen> {
  final _input = TextEditingController();
  final _scroll = ScrollController();
  late final List<_DemoMessage> _messages = [
    _DemoMessage(false,
        'Tell me what changed on your ${widget.crop.label.toLowerCase()}. You can speak naturally in Pidgin or English.'),
  ];
  bool _thinking = false;
  bool _recording = false;
  final _recorder = AudioRecorder();
  final _audioPlayer = AudioPlayer();
  final _imagePicker = ImagePicker();
  StreamSubscription<Uint8List>? _audioSubscription;
  StreamSubscription<void>? _audioCompleteSubscription;
  final BytesBuilder _pcm = BytesBuilder(copy: false);
  String? _caseId;
  String? _transcriptWarning;
  String? _conversationError;
  bool _analyzingImage = false;
  VisionAnalysisResponse? _visionResult;
  String? _latestReply;
  final List<MemorySuggestion> _memorySuggestions = [];
  bool _reviewingMemory = false;
  bool _speaking = false;
  Timer? _replyTimer;

  bool get _isLive =>
      (ref
              .read(supabaseClientProvider)
              ?.auth
              .currentSession
              ?.accessToken
              .isNotEmpty ??
          false) &&
      ref.read(farmerProfileProvider).asData?.value?.isDemo == false;

  @override
  void initState() {
    super.initState();
    _audioCompleteSubscription = _audioPlayer.onPlayerComplete.listen((_) {
      if (mounted) setState(() => _speaking = false);
    });
  }

  @override
  void dispose() {
    _replyTimer?.cancel();
    _audioSubscription?.cancel();
    _audioCompleteSubscription?.cancel();
    _recorder.dispose();
    _audioPlayer.dispose();
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _useVoicePreview() {
    final transcript = switch (widget.crop) {
      Crop.cassava => 'My cassava leaves dey curl and turn yellow.',
      Crop.maize => 'My maize leaves get spots and dey dry.',
      Crop.pepper => 'My pepper leaves dey change color and curl.',
    };
    setState(() => _input.text = transcript);
  }

  Future<void> _send() async {
    final text = _input.text.trim();
    if (text.isEmpty || _thinking) return;
    setState(() {
      _messages.add(_DemoMessage(true, text));
      _input.clear();
      _thinking = true;
    });
    _scrollToLatest();
    if (_isLive) {
      await _sendLive(text);
      return;
    }
    _replyTimer?.cancel();
    _replyTimer = Timer(const Duration(milliseconds: 850), () {
      if (!mounted) return;
      final farmerTurns =
          _messages.where((message) => message.fromFarmer).length;
      setState(() {
        _thinking = false;
        _messages.add(_DemoMessage(
          false,
          farmerTurns == 1
              ? 'I hear you. When did you first notice the leaves changing, and is it happening on a few plants or across the whole plot?'
              : 'Thanks, that helps build the picture. A clear photo and the recent weather can help a local adviser review this case. This demo does not make a diagnosis.',
        ));
      });
      _scrollToLatest();
    });
  }

  Future<void> _sendLive(String text) async {
    final token =
        ref.read(supabaseClientProvider)?.auth.currentSession?.accessToken;
    final profile = ref.read(farmerProfileProvider).asData?.value;
    if (token == null || profile == null || profile.isDemo) {
      if (mounted) {
        setState(() {
          _thinking = false;
          _conversationError = 'Sign in to send a saved crop investigation.';
        });
      }
      return;
    }
    try {
      final response = await ref.read(apiClientProvider).investigate(
            accessToken: token,
            request: AgentInvestigationRequest(
                crop: widget.crop.name,
                message: text,
                language: profile.language.name,
                caseId: _caseId),
          );
      if (!mounted) return;
      final lines = <String>[response.answer];
      if (response.followUpQuestion != null) {
        lines.add(response.followUpQuestion!);
      }
      if (response.citations.isNotEmpty) {
        lines.add(
            '\nEvidence: ${response.citations.map((item) => item.title).join(', ')}');
      }
      setState(() {
        _thinking = false;
        _caseId = response.caseId;
        _conversationError = null;
        _latestReply = lines.join('\n\n');
        _messages.add(_DemoMessage(false, _latestReply!));
        for (final suggestion in response.memorySuggestions) {
          if (!_memorySuggestions.any((current) =>
              current.category == suggestion.category &&
              current.content == suggestion.content)) {
            _memorySuggestions.add(suggestion);
          }
        }
      });
      _scrollToLatest();
    } catch (_) {
      if (mounted) {
        setState(() {
          _thinking = false;
          _conversationError =
              'Could not reach the investigation service. Your message remains above; send it again to retry.';
        });
      }
    }
  }

  Future<void> _toggleReplyAudio() async {
    if (_speaking) {
      await _audioPlayer.stop();
      if (mounted) setState(() => _speaking = false);
      return;
    }
    final token =
        ref.read(supabaseClientProvider)?.auth.currentSession?.accessToken;
    final profile = ref.read(farmerProfileProvider).asData?.value;
    final text = _latestReply;
    if (token == null || profile == null || profile.isDemo || text == null) {
      setState(() => _conversationError =
          'Sign in to hear Agritalk replies spoken aloud.');
      return;
    }
    setState(() {
      _speaking = true;
      _conversationError = null;
    });
    try {
      final audio = await ref.read(apiClientProvider).synthesizeSpeech(
            accessToken: token,
            text: text,
            language: profile.language == PreferredLanguage.pidgin
                ? 'pidgin'
                : 'nigerian_english',
          );
      if (!mounted) return;
      await _audioPlayer.play(BytesSource(Uint8List.fromList(audio.bytes)));
    } catch (_) {
      if (mounted) {
        setState(() {
          _speaking = false;
          _conversationError =
              'Could not play the spoken reply. Please try again.';
        });
      }
    }
  }

  Future<void> _reviewMemorySuggestion(
      MemorySuggestion suggestion, String decision) async {
    final token =
        ref.read(supabaseClientProvider)?.auth.currentSession?.accessToken;
    if (token == null || _reviewingMemory) return;
    setState(() => _reviewingMemory = true);
    try {
      final memories =
          await ref.read(apiClientProvider).getFarmerMemories(token);
      FarmerMemoryItem? pendingMemory;
      for (final memory in memories.memories) {
        if (memory.status == 'pending' &&
            memory.category == suggestion.category &&
            memory.content == suggestion.content) {
          pendingMemory = memory;
          break;
        }
      }
      if (pendingMemory == null) throw const ApiRequestException();
      await ref.read(apiClientProvider).reviewFarmerMemory(
            accessToken: token,
            memoryId: pendingMemory.id,
            decision: decision,
          );
      if (mounted) {
        setState(() {
          _memorySuggestions.remove(suggestion);
          _conversationError = null;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _conversationError =
            'Could not save your memory choice. Please try again.');
      }
    } finally {
      if (mounted) setState(() => _reviewingMemory = false);
    }
  }

  Future<void> _toggleRecording() async {
    if (_thinking) return;
    if (!_isLive) {
      _useVoicePreview();
      return;
    }
    if (!_recording) {
      try {
        if (!await _recorder.hasPermission()) {
          setState(() => _conversationError =
              'Microphone permission is required for voice input.');
          return;
        }
        _pcm.clear();
        final stream = await _recorder.startStream(const RecordConfig(
          encoder: AudioEncoder.pcm16bits,
          sampleRate: 16000,
          numChannels: 1,
        ));
        _audioSubscription = stream.listen(_pcm.add);
        if (mounted) {
          setState(() {
            _recording = true;
            _conversationError = null;
            _transcriptWarning = null;
          });
        }
      } catch (_) {
        if (mounted) {
          setState(() => _conversationError =
              'Could not start microphone capture. Check app permissions.');
        }
      }
      return;
    }
    try {
      await _recorder.stop();
      await _audioSubscription?.cancel();
      _audioSubscription = null;
      final pcm = _pcm.takeBytes();
      if (mounted) {
        setState(() {
          _recording = false;
          _thinking = true;
        });
      }
      if (pcm.length < 3200) throw const FormatException('Recording too short');
      final token =
          ref.read(supabaseClientProvider)?.auth.currentSession?.accessToken;
      if (token == null) throw const ApiRequestException();
      final language =
          ref.read(farmerProfileProvider).asData?.value?.language.name ??
              'pidgin';
      final transcript = await ref.read(apiClientProvider).transcribeAudio(
            accessToken: token,
            wavBytes: pcm16ToWav(pcm),
            language: language,
          );
      if (!mounted) return;
      setState(() {
        _input.text = transcript.transcript;
        _transcriptWarning = transcript.useWarning;
        _thinking = false;
        _conversationError = null;
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _recording = false;
          _thinking = false;
          _conversationError =
              'Audio could not be transcribed. Try again or type your report.';
        });
      }
    }
  }

  Future<void> _choosePhoto() async {
    if (_thinking || _analyzingImage) return;
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(
            leading: const Icon(Icons.photo_library_outlined),
            title: const Text('Choose from gallery'),
            onTap: () => Navigator.pop(context, ImageSource.gallery),
          ),
          ListTile(
            leading: const Icon(Icons.camera_alt_outlined),
            title: const Text('Take a photo'),
            onTap: () => Navigator.pop(context, ImageSource.camera),
          ),
        ]),
      ),
    );
    if (source == null || !mounted) return;
    final token =
        ref.read(supabaseClientProvider)?.auth.currentSession?.accessToken;
    if (!_isLive || token == null) {
      setState(() => _conversationError =
          'Sign in to analyze a crop photo with the experimental model.');
      return;
    }
    try {
      final file = await _imagePicker.pickImage(
        source: source,
        imageQuality: 78,
        maxWidth: 1280,
        maxHeight: 1280,
      );
      if (file == null) return;
      final name = file.name.toLowerCase();
      final mediaType = name.endsWith('.png')
          ? 'image/png'
          : name.endsWith('.webp')
              ? 'image/webp'
              : name.endsWith('.jpg') || name.endsWith('.jpeg')
                  ? 'image/jpeg'
                  : null;
      if (mediaType == null) {
        setState(() =>
            _conversationError = 'Choose a JPEG, PNG, or WebP crop photo.');
        return;
      }
      final bytes = await file.readAsBytes();
      if (bytes.isEmpty || bytes.length > 10 * 1024 * 1024) {
        setState(() =>
            _conversationError = 'That image is empty or larger than 10 MB.');
        return;
      }
      setState(() {
        _analyzingImage = true;
        _conversationError = null;
      });
      final result = await ref.read(apiClientProvider).analyzeImage(
            accessToken: token,
            crop: widget.crop.name,
            imageBytes: bytes,
            fileName: file.name,
            mediaType: mediaType,
          );
      if (!mounted) return;
      setState(() {
        _visionResult = result;
        _analyzingImage = false;
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _analyzingImage = false;
          _conversationError =
              'The crop image service is unavailable. You can still describe the issue to Agritalk.';
        });
      }
    }
  }

  void _scrollToLatest() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(_scroll.position.maxScrollExtent + 160,
            duration: const Duration(milliseconds: 240), curve: Curves.easeOut);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(authStateProvider);
    ref.watch(farmerProfileProvider);
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final live = _isLive;
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
            tooltip: 'Back to home',
            onPressed: () => context.pop(),
            icon: const Icon(Icons.arrow_back_rounded)),
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Crop investigation',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
          Text(
              '${widget.crop.label}  ·  ${live ? 'Saved investigation' : 'Demo conversation'}',
              style:
                  const TextStyle(fontSize: 12, color: AgriTalkTokens.muted)),
        ]),
        actions: [
          if (live && _latestReply != null)
            IconButton(
              tooltip: _speaking ? 'Stop spoken reply' : 'Hear Agritalk reply',
              onPressed: _toggleReplyAudio,
              icon: Icon(
                  _speaking ? Icons.stop_rounded : Icons.volume_up_rounded),
            ),
          const Padding(
              padding: EdgeInsets.only(right: 16),
              child: Icon(Icons.more_horiz_rounded))
        ],
      ),
      body: SafeArea(
        child: Column(children: [
          Container(
              width: double.infinity,
              color: AgriTalkTokens.surfaceWarm,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(children: [
                const Hero(
                  tag: 'agritalk-lamp',
                  child: SizedBox(
                    width: 30,
                    height: 30,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: AgriTalkTokens.raised,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(Icons.eco_rounded,
                          size: 18, color: AgriTalkTokens.accent),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                const Icon(Icons.science_outlined,
                    size: 17, color: AgriTalkTokens.warmText),
                const SizedBox(width: 8),
                Expanded(
                    child: Text(
                        live
                            ? (_caseId == null
                                ? 'Your conversation will be saved as a crop case.'
                                : 'Case saved to your account · ${_caseId!.substring(0, 8)}')
                            : 'Guided preview — replies are simulated; no diagnosis is made.',
                        style: const TextStyle(
                            fontSize: 12, color: AgriTalkTokens.warmText)))
              ])),
          Expanded(
            child: ListView.builder(
              controller: _scroll,
              padding: const EdgeInsets.fromLTRB(18, 22, 18, 16),
              itemCount: _messages.length +
                  _memorySuggestions.length +
                  (_thinking ? 1 : 0),
              itemBuilder: (context, index) {
                if (index < _messages.length) {
                  final message = _messages[index];
                  return _MessageBubble(
                      message: message, reduceMotion: reduceMotion);
                }
                final suggestionIndex = index - _messages.length;
                if (suggestionIndex < _memorySuggestions.length) {
                  final suggestion = _memorySuggestions[suggestionIndex];
                  return _MemorySuggestionBubble(
                    suggestion: suggestion,
                    busy: _reviewingMemory,
                    onConfirm: () =>
                        _reviewMemorySuggestion(suggestion, 'confirmed'),
                    onReject: () =>
                        _reviewMemorySuggestion(suggestion, 'rejected'),
                  );
                }
                if (_thinking) {
                  return const _ThinkingBubble();
                }
                return const SizedBox.shrink();
              },
            ),
          ),
          if (_conversationError != null)
            Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 18, vertical: 4),
                child: Text(_conversationError!,
                    style:
                        TextStyle(color: Theme.of(context).colorScheme.error))),
          if (_transcriptWarning != null)
            Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 18, vertical: 4),
                child: Text(_transcriptWarning!,
                    style: const TextStyle(
                        color: AgriTalkTokens.warmText, fontSize: 12))),
          if (_analyzingImage)
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 18, vertical: 8),
              child: Row(children: [
                SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
                SizedBox(width: 10),
                Text('Checking image quality and model output…'),
              ]),
            ),
          if (_visionResult != null) _VisionResultCard(result: _visionResult!),
          if (_messages.length == 1 && !_thinking)
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 0, 18, 12),
              child: Align(
                  alignment: Alignment.centerLeft,
                  child: ActionChip(
                      avatar: const Icon(Icons.spa_outlined, size: 18),
                      label: Text(
                          'My ${widget.crop.label.toLowerCase()} is changing'),
                      onPressed: _useVoicePreview)),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 8, 14, 14),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 7),
              decoration: BoxDecoration(
                  color: AgriTalkTokens.raised,
                  borderRadius: BorderRadius.circular(28),
                  border:
                      Border.all(color: Colors.white.withValues(alpha: .08))),
              child: Row(children: [
                IconButton(
                    tooltip: 'Analyze a crop photo',
                    onPressed:
                        _thinking || _analyzingImage ? null : _choosePhoto,
                    icon: const Icon(Icons.add_photo_alternate_outlined,
                        color: AgriTalkTokens.accent)),
                IconButton(
                    tooltip: live
                        ? (_recording
                            ? 'Stop recording and transcribe'
                            : 'Record a voice report')
                        : 'Preview voice transcript',
                    onPressed: _thinking ? null : _toggleRecording,
                    icon: Icon(
                        _recording
                            ? Icons.stop_circle_outlined
                            : Icons.mic_none_rounded,
                        color: _recording
                            ? Colors.redAccent
                            : AgriTalkTokens.accent)),
                Expanded(
                    child: TextField(
                        controller: _input,
                        onSubmitted: (_) => _send(),
                        minLines: 1,
                        maxLines: 3,
                        textInputAction: TextInputAction.send,
                        decoration: const InputDecoration(
                            hintText: 'Describe what you notice…',
                            border: InputBorder.none,
                            isDense: true))),
                AnimatedSwitcher(
                    duration: Duration(milliseconds: reduceMotion ? 120 : 160),
                    transitionBuilder: (child, animation) => FadeTransition(
                        opacity: animation,
                        child: ScaleTransition(
                            scale:
                                Tween(begin: .85, end: 1.0).animate(animation),
                            child: child)),
                    child: IconButton(
                        key: ValueKey(_thinking),
                        tooltip:
                            _thinking ? 'Waiting for reply' : 'Send message',
                        onPressed: _thinking ? null : _send,
                        icon: Icon(_thinking
                            ? Icons.hourglass_top_rounded
                            : Icons.arrow_upward_rounded),
                        style: IconButton.styleFrom(
                            backgroundColor: AgriTalkTokens.accent,
                            foregroundColor: AgriTalkTokens.bg))),
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}

class _VisionResultCard extends StatelessWidget {
  const _VisionResultCard({required this.result});
  final VisionAnalysisResponse result;

  @override
  Widget build(BuildContext context) {
    final experimental = result.modelStage == 'experimental';
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 4, 14, 8),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                experimental
                    ? 'Experimental image-model output'
                    : 'Image check',
                style: Theme.of(context).textTheme.titleSmall,
              ),
              const SizedBox(height: 4),
              Text('Image quality: ${result.imageQuality}'),
              if (result.modelId != null)
                Text('Model ${result.modelId} · ${result.modelVersion}'),
              for (final prediction in result.predictions)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(
                    '${prediction.label} · model score ${(prediction.score * 100).toStringAsFixed(0)}%',
                  ),
                ),
              const SizedBox(height: 8),
              const Text(
                'This output is not a crop diagnosis or approved treatment advice.',
                style: TextStyle(color: AgriTalkTokens.warmText),
              ),
              for (final limitation in result.limitations)
                Padding(
                  padding: const EdgeInsets.only(top: 5),
                  child: Text('• $limitation'),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DemoMessage {
  const _DemoMessage(this.fromFarmer, this.text);
  final bool fromFarmer;
  final String text;
}

class _MessageBubble extends StatelessWidget {
  const _MessageBubble({required this.message, required this.reduceMotion});
  final _DemoMessage message;
  final bool reduceMotion;

  @override
  Widget build(BuildContext context) => Align(
        alignment:
            message.fromFarmer ? Alignment.centerRight : Alignment.centerLeft,
        child: Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: TweenAnimationBuilder<double>(
            tween: Tween(begin: 0, end: 1),
            duration: Duration(milliseconds: reduceMotion ? 120 : 240),
            curve: Curves.easeOutCubic,
            builder: (context, value, child) => Opacity(
                opacity: value,
                child: Transform.translate(
                    offset: Offset(0, reduceMotion ? 0 : 12 * (1 - value)),
                    child: child)),
            child: Container(
              constraints: const BoxConstraints(maxWidth: 330),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
              decoration: BoxDecoration(
                  color: message.fromFarmer
                      ? AgriTalkTokens.bubbleSage
                      : AgriTalkTokens.raised,
                  borderRadius: BorderRadius.circular(21)),
              child: Text(message.text,
                  style: const TextStyle(
                      fontSize: 15, height: 1.45, color: AgriTalkTokens.text)),
            ),
          ),
        ),
      );
}

class _MemorySuggestionBubble extends StatelessWidget {
  const _MemorySuggestionBubble({
    required this.suggestion,
    required this.busy,
    required this.onConfirm,
    required this.onReject,
  });

  final MemorySuggestion suggestion;
  final bool busy;
  final VoidCallback onConfirm;
  final VoidCallback onReject;

  @override
  Widget build(BuildContext context) => Align(
        alignment: Alignment.centerLeft,
        child: Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 330),
            child: Card(
              color: AgriTalkTokens.surfaceSage,
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Remember this for future chats?'),
                    const SizedBox(height: 6),
                    Text(suggestion.content,
                        style: const TextStyle(fontWeight: FontWeight.w600)),
                    const SizedBox(height: 8),
                    Text('You said: “${suggestion.supportingQuote}”',
                        style: const TextStyle(
                            color: AgriTalkTokens.textSoft, fontSize: 12)),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      children: [
                        TextButton(
                          onPressed: busy ? null : onConfirm,
                          child: const Text('Confirm'),
                        ),
                        TextButton(
                          onPressed: busy ? null : onReject,
                          child: const Text('Don’t save'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
}

class _ThinkingBubble extends StatelessWidget {
  const _ThinkingBubble();
  @override
  Widget build(BuildContext context) => const Align(
      alignment: Alignment.centerLeft,
      child: Padding(
          padding: EdgeInsets.only(bottom: 14),
          child: DecoratedBox(
              decoration: BoxDecoration(
                  color: AgriTalkTokens.raised,
                  borderRadius: BorderRadius.all(Radius.circular(24))),
              child: Padding(
                  padding: EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    SizedBox(
                        width: 15,
                        height: 15,
                        child: CircularProgressIndicator(
                            strokeWidth: 2, color: AgriTalkTokens.accent)),
                    SizedBox(width: 10),
                    Text('Thinking through your notes…',
                        style: TextStyle(color: AgriTalkTokens.textSoft))
                  ])))));
}
