import 'package:material_ui/material_ui.dart';

import '../../../core/theme/agritalk_tokens.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/crops/crop.dart';
import '../../farm_profile/presentation/farmer_profile_provider.dart';

class HomeDashboardScreen extends ConsumerWidget {
  const HomeDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profileAsync = ref.watch(farmerProfileProvider);
    return profileAsync.when(
      loading: () =>
          const Scaffold(body: Center(child: CircularProgressIndicator())),
      error: (error, stack) => const Scaffold(
          body: Center(child: Text('Couldn’t load your demo profile.'))),
      data: (profile) {
        if (profile == null) {
          return Scaffold(
            appBar: AppBar(title: const Text('Agritalk')),
            body: Center(
                child: FilledButton(
                    onPressed: () => context.go('/onboarding/demo'),
                    child: const Text('Set up a demo profile'))),
          );
        }
        final greeting = profile.language.name == 'pidgin'
            ? 'How your crops dey?'
            : 'How are your crops today?';
        final focusCrop =
            profile.crops.isEmpty ? Crop.cassava : profile.crops.first;
        return Scaffold(
          body: SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(24, 18, 24, 32),
                  children: [
                    Row(children: [
                      Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(
                              color: AgriTalkTokens.raised,
                              borderRadius: BorderRadius.circular(16)),
                          child: const Icon(Icons.eco_rounded,
                              color: AgriTalkTokens.accent)),
                      const SizedBox(width: 12),
                      const Expanded(
                          child: Text('AGRITALK  /  FIELD NOTES',
                              style: TextStyle(
                                  fontSize: 12,
                                  letterSpacing: 1.4,
                                  color: AgriTalkTokens.muted,
                                  fontWeight: FontWeight.w700))),
                      IconButton(
                          tooltip: 'My farm',
                          onPressed: () => context.go('/farm'),
                          icon: const Icon(Icons.person_outline_rounded)),
                    ]),
                    const SizedBox(height: 34),
                    const Hero(tag: 'agritalk-lamp', child: _HeroLamp()),
                    const SizedBox(height: 26),
                    Text(greeting,
                        style: Theme.of(context)
                            .textTheme
                            .headlineMedium
                            ?.copyWith(
                                fontWeight: FontWeight.w700,
                                height: 1.12,
                                color: AgriTalkTokens.text)),
                    const SizedBox(height: 10),
                    const Text(
                        'Let’s understand what you’re seeing, one question at a time.',
                        style: TextStyle(
                            fontSize: 16,
                            height: 1.5,
                            color: AgriTalkTokens.textSoft)),
                    const SizedBox(height: 22),
                    _DemoPill(isDemo: profile.isDemo),
                    const SizedBox(height: 28),
                    Row(children: [
                      Text('YOUR CROPS',
                          style: Theme.of(context)
                              .textTheme
                              .labelLarge
                              ?.copyWith(
                                  letterSpacing: 1.2,
                                  color: AgriTalkTokens.muted,
                                  fontWeight: FontWeight.w700)),
                      const Spacer(),
                      TextButton(
                          onPressed: () => context.go('/farm'),
                          child: const Text('Edit')),
                    ]),
                    const SizedBox(height: 4),
                    Wrap(spacing: 8, runSpacing: 8, children: [
                      for (final crop in profile.crops)
                        Chip(
                            avatar: const Icon(Icons.spa_outlined, size: 17),
                            label: Text(crop.label))
                    ]),
                    const SizedBox(height: 28),
                    Container(
                      padding: const EdgeInsets.all(20),
                      decoration: BoxDecoration(
                          color: AgriTalkTokens.raised,
                          borderRadius: BorderRadius.circular(26),
                          border: Border.all(
                              color: Colors.white.withValues(alpha: .07))),
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Row(children: [
                              Icon(Icons.graphic_eq_rounded,
                                  color: AgriTalkTokens.accent),
                              SizedBox(width: 10),
                              Text('Start with your voice',
                                  style: TextStyle(
                                      fontSize: 18,
                                      fontWeight: FontWeight.w700))
                            ]),
                            const SizedBox(height: 8),
                            const Text(
                                'Describe the crop, what changed, and when you first noticed it.',
                                style: TextStyle(
                                    color: AgriTalkTokens.textSoft,
                                    height: 1.45)),
                            const SizedBox(height: 18),
                            FilledButton.icon(
                              onPressed: () => context.push('/conversation',
                                  extra: focusCrop),
                              icon: const Icon(Icons.mic_rounded),
                              label: const Text('Start a crop check'),
                              style: FilledButton.styleFrom(
                                  minimumSize: const Size.fromHeight(56),
                                  shape: const StadiumBorder()),
                            ),
                          ]),
                    ),
                    const SizedBox(height: 18),
                    const Text('Cassava, maize and pepper  ·  Early prototype',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                            fontSize: 13, color: AgriTalkTokens.muted)),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

class _HeroLamp extends StatelessWidget {
  const _HeroLamp();

  @override
  Widget build(BuildContext context) => Center(
        child: SizedBox(
          width: 168,
          height: 168,
          child: Stack(alignment: Alignment.center, children: [
            Container(
                decoration: const BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(colors: [
                      AgriTalkTokens.glowWarmSoft,
                      AgriTalkTokens.glowWarmClear
                    ]))),
            Container(
                width: 88,
                height: 88,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: AgriTalkTokens.raised,
                  border: Border.all(color: AgriTalkTokens.accentFaint),
                ),
                child: const Icon(Icons.eco_rounded,
                    size: 42, color: AgriTalkTokens.accent)),
          ]),
        ),
      );
}

class _DemoPill extends StatelessWidget {
  const _DemoPill({required this.isDemo});
  final bool isDemo;
  @override
  Widget build(BuildContext context) => Align(
      alignment: Alignment.centerLeft,
      child: DecoratedBox(
        decoration: BoxDecoration(
            color: AgriTalkTokens.surfaceWarm,
            borderRadius: BorderRadius.circular(999)),
        child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 8),
            child: Text(
                isDemo
                    ? 'DEMO PROFILE • SAVED ON THIS DEVICE'
                    : 'SIGNED-IN FARMER ACCOUNT',
                style: const TextStyle(
                    color: AgriTalkTokens.warmText,
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: .5))),
      ));
}
