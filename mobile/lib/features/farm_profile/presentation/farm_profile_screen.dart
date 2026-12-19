import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../domain/farmer_profile.dart';
import '../../../core/auth/auth_providers.dart';
import 'farmer_profile_provider.dart';

class FarmProfileScreen extends ConsumerWidget {
  const FarmProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profileAsync = ref.watch(farmerProfileProvider);
    return profileAsync.when(
      loading: () =>
          const Scaffold(body: Center(child: CircularProgressIndicator())),
      error: (error, stack) => const Scaffold(
        body: Center(child: Text('Couldn’t load your demo profile.')),
      ),
      data: (profile) => profile == null
          ? Scaffold(
              appBar: AppBar(title: const Text('My Farm')),
              body: Center(
                child: FilledButton(
                  onPressed: () => context.go('/onboarding/demo'),
                  child: const Text('Set up a demo profile'),
                ),
              ),
            )
          : _FarmProfileContent(profile: profile),
    );
  }
}

class _FarmProfileContent extends ConsumerWidget {
  const _FarmProfileContent({required this.profile});

  final FarmerProfile profile;

  Future<void> _clearProfile(BuildContext context, WidgetRef ref) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Clear demo profile?'),
        content: const Text('This removes the profile saved on this device.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Clear profile'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;

    await ref.read(farmerProfileProvider.notifier).clear();
    if (context.mounted) context.go('/');
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final location = [profile.lga, profile.state]
        .whereType<String>()
        .where((value) => value.isNotEmpty)
        .join(', ');

    return Scaffold(
      appBar: AppBar(
        title: const Text('My Farm'),
        leading: IconButton(
          tooltip: 'Home',
          onPressed: () => context.go('/home'),
          icon: const Icon(Icons.home_outlined),
        ),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: ListView(
              padding: const EdgeInsets.all(24),
              children: [
                _ProfileBadge(isDemo: profile.isDemo),
                const SizedBox(height: 20),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Response language',
                            style: Theme.of(context).textTheme.titleSmall),
                        const SizedBox(height: 4),
                        Text(profile.language.label,
                            style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 20),
                        Text('Crops',
                            style: Theme.of(context).textTheme.titleSmall),
                        const SizedBox(height: 4),
                        Text(
                          profile.crops.isEmpty
                              ? 'No crops added yet'
                              : profile.crops
                                  .map((crop) => crop.label)
                                  .join(', '),
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: 20),
                        Text('Farm location (optional)',
                            style: Theme.of(context).textTheme.titleSmall),
                        const SizedBox(height: 4),
                        Text(
                          location.isEmpty ? 'Not added' : location,
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                if (profile.isDemo) ...[
                  FilledButton(
                    onPressed: () =>
                        context.go('/onboarding/language', extra: profile),
                    child: const Text('Edit demo profile'),
                  ),
                  TextButton(
                      onPressed: () => _clearProfile(context, ref),
                      child: const Text('Clear demo profile from this device')),
                ] else
                  FilledButton.icon(
                    onPressed: () async {
                      await ref.read(supabaseClientProvider)?.auth.signOut();
                      await ref.read(farmerProfileProvider.notifier).clear();
                      if (context.mounted) context.go('/');
                    },
                    icon: const Icon(Icons.logout_rounded),
                    label: const Text('Sign out'),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ProfileBadge extends StatelessWidget {
  const _ProfileBadge({required this.isDemo});
  final bool isDemo;

  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFF35291F),
          borderRadius: BorderRadius.circular(24),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Text(
            isDemo
                ? 'DEMO PROFILE • SAVED ON THIS DEVICE'
                : 'SIGNED-IN FARMER ACCOUNT',
            style: const TextStyle(
              color: Color(0xFFE4B98E),
              fontWeight: FontWeight.w700,
              letterSpacing: 0.4,
            ),
          ),
        ),
      );
}
