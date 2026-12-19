import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../../core/theme/agritalk_tokens.dart';
import 'package:go_router/go_router.dart';

import '../../../core/crops/crop.dart';

class DemoConversationScreen extends StatefulWidget {
  const DemoConversationScreen({super.key, this.crop = Crop.cassava});

  final Crop crop;

  @override
  State<DemoConversationScreen> createState() => _DemoConversationScreenState();
}

class _DemoConversationScreenState extends State<DemoConversationScreen> {
  final _input = TextEditingController();
  final _scroll = ScrollController();
  late final List<_DemoMessage> _messages = [
    _DemoMessage(false,
        'Tell me what changed on your ${widget.crop.label.toLowerCase()}. You can speak naturally in Pidgin or English.'),
  ];
  bool _thinking = false;
  Timer? _replyTimer;

  @override
  void dispose() {
    _replyTimer?.cancel();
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

  void _send() {
    final text = _input.text.trim();
    if (text.isEmpty || _thinking) return;
    setState(() {
      _messages.add(_DemoMessage(true, text));
      _input.clear();
      _thinking = true;
    });
    _scrollToLatest();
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
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
            tooltip: 'Back to home',
            onPressed: () => context.pop(),
            icon: const Icon(Icons.arrow_back_rounded)),
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Crop investigation',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
          Text('${widget.crop.label}  ·  Demo conversation',
              style:
                  const TextStyle(fontSize: 12, color: AgriTalkTokens.muted)),
        ]),
        actions: const [
          Padding(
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
              child: const Row(children: [
                Hero(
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
                SizedBox(width: 8),
                Icon(Icons.science_outlined,
                    size: 17, color: AgriTalkTokens.warmText),
                SizedBox(width: 8),
                Expanded(
                    child: Text(
                        'Guided preview — replies are simulated; no diagnosis is made.',
                        style: TextStyle(
                            fontSize: 12, color: AgriTalkTokens.warmText)))
              ])),
          Expanded(
            child: ListView.builder(
              controller: _scroll,
              padding: const EdgeInsets.fromLTRB(18, 22, 18, 16),
              itemCount: _messages.length + (_thinking ? 1 : 0),
              itemBuilder: (context, index) {
                if (_thinking && index == _messages.length) {
                  return const _ThinkingBubble();
                }
                final message = _messages[index];
                return _MessageBubble(
                    message: message, reduceMotion: reduceMotion);
              },
            ),
          ),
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
                    tooltip: 'Preview voice transcript',
                    onPressed: _thinking ? null : _useVoicePreview,
                    icon: const Icon(Icons.mic_none_rounded,
                        color: AgriTalkTokens.accent)),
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
                        tooltip: _thinking
                            ? 'Waiting for demo reply'
                            : 'Send message',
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
