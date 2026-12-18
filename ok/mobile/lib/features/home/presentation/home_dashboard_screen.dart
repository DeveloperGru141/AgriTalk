import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../farm_profile/domain/farmer_profile.dart';
import '../../farm_profile/presentation/farmer_profile_provider.dart';

class HomeDashboardScreen extends ConsumerWidget {
  const HomeDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profileAsync = ref.watch(farmerProfileProvider);
    return profileAsync.when(
      loading: () =>
          const Scaffold(body: Center(child: CircularProgressIndicator())),
      error: (error, stack) => Scaffold(
        appBar: AppBar(title: const Text('Home')),
        body: const Center(child: Text('Couldn’t load your demo profile.')),
      ),
      data: (profile) {
        if (profile == null) {
          return Scaffold(
            appBar: AppBar(title: const Text('Home')),
            body: Center(
              child: FilledButton(
                onPressed: () => context.go('/onboarding/demo'),
                child: const Text('Set up a demo profile'),
              ),
            ),
          );
        }
        return _HomeContent(profile: profile);
      },
    );
  }
}

class _HomeContent extends StatelessWidget {
  const _HomeContent({required this.profile});

  final FarmerProfile profile;

  @override
  Widget build(BuildContext context) {
    final greeting = profile.language == PreferredLanguage.pidgin
        ? 'How your crops dey today?'
        : 'How are your crops doing today?';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Agritalk'),
        actions: [
          TextButton.icon(
            onPressed: () => context.go('/farm'),
            icon: const Icon(Icons.agriculture_outlined),
            label: const Text('My Farm'),
          ),
        ],
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: ListView(
              padding: const EdgeInsets.all(24),
              children: [
                const _DemoBadge(),
                const SizedBox(height: 20),
                Text(
                  greeting,
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: const Color(0xFF173B2F),
                        fontWeight: FontWeight.w700,
                      ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Tell Agritalk what you notice, and we can work through it together.',
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                        height: 1.45,
                        color: const Color(0xFF52635A),
                      ),
                ),
                const SizedBox(height: 24),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          'My crops',
                          style: Theme.of(context)
                              .textTheme
                              .titleMedium
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 12),
                        if (profile.crops.isEmpty)
                          const Text('You can add crops in My Farm.')
                        else
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final crop in profile.crops)
                                Chip(label: Text(crop.label)),
                            ],
                          ),
                        if (profile.state != null || profile.lga != null) ...[
                          const SizedBox(height: 16),
                          Text(
                            [profile.lga, profile.state]
                                .whereType<String>()
                                .join(', '),
                          ),
                        ],
                        const SizedBox(height: 16),
                        OutlinedButton.icon(
                          onPressed: () => context.go('/farm'),
                          icon: const Icon(Icons.edit_outlined),
                          label: const Text('Edit farm details'),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                FilledButton.icon(
                  onPressed: null,
                  icon: const Icon(Icons.mic_none_rounded),
                  label: const Text('Crop check is coming next'),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(56),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _DemoBadge extends StatelessWidget {
  const _DemoBadge();

  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFFFFF1E8),
          borderRadius: BorderRadius.circular(24),
        ),
        child: const Padding(
          padding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Text(
            'DEMO PROFILE • SAVED ON THIS DEVICE',
            style: TextStyle(
              color: Color(0xFF96512D),
              fontWeight: FontWeight.w700,
              letterSpacing: 0.4,
            ),
          ),
        ),
      );
}
