import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'home_providers.dart';
import '../../farm_profile/presentation/farmer_profile_provider.dart';

class WelcomeScreen extends ConsumerWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final health = ref.watch(apiHealthProvider);
    final profile = ref.watch(farmerProfileProvider);
    final existingProfile = profile.asData?.value;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: 32),
                  Container(
                    width: 76,
                    height: 76,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: const Color(0xFFE2EEE5),
                      borderRadius: BorderRadius.circular(24),
                    ),
                    child: const Icon(
                      Icons.eco_rounded,
                      color: Color(0xFF174D3A),
                      size: 42,
                    ),
                  ),
                  const SizedBox(height: 28),
                  Text(
                    'Agritalk',
                    style: Theme.of(context).textTheme.headlineLarge?.copyWith(
                          fontWeight: FontWeight.w800,
                          color: const Color(0xFF173B2F),
                        ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Tell us what is happening to your crop. We’ll help you investigate and decide what to do next.',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          height: 1.45,
                          color: const Color(0xFF52635A),
                        ),
                  ),
                  const SizedBox(height: 28),
                  const _FeatureLine(
                    icon: Icons.mic_none_rounded,
                    label: 'Speak in Pidgin or English',
                  ),
                  const SizedBox(height: 14),
                  const _FeatureLine(
                    icon: Icons.photo_camera_outlined,
                    label: 'Add a photo if you have one',
                  ),
                  const SizedBox(height: 14),
                  const _FeatureLine(
                    icon: Icons.fact_check_outlined,
                    label: 'Get clear steps with honest uncertainty',
                  ),
                  const SizedBox(height: 32),
                  _ConnectionStatus(
                    status: health,
                    onRetry: () => ref.invalidate(apiHealthProvider),
                  ),
                  const SizedBox(height: 16),
                  profile.when(
                    loading: () =>
                        const Center(child: CircularProgressIndicator()),
                    error: (error, stack) => const SizedBox.shrink(),
                    data: (farmerProfile) => FilledButton(
                      onPressed: () => context.go(
                        farmerProfile == null ? '/onboarding/demo' : '/home',
                      ),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(56),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                      ),
                      child: Text(
                        farmerProfile == null
                            ? 'Get started'
                            : 'Continue as demo farmer',
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextButton(
                    onPressed: () => context.go(
                      existingProfile == null
                          ? '/onboarding/demo'
                          : '/onboarding/language',
                      extra: existingProfile,
                    ),
                    child: Text(existingProfile == null
                        ? 'Try demo'
                        : 'Edit demo profile'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ConnectionStatus extends StatelessWidget {
  const _ConnectionStatus({required this.status, required this.onRetry});

  final AsyncValue<void> status;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final isConnected = status.hasValue;
    final hasFailed = status.hasError;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: hasFailed ? const Color(0xFFFFF1E8) : const Color(0xFFEAF3EB),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          Icon(
            isConnected ? Icons.check_circle_outline : Icons.cloud_outlined,
            size: 20,
            color:
                hasFailed ? const Color(0xFF96512D) : const Color(0xFF347653),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              hasFailed
                  ? 'Couldn’t reach Agritalk right now.'
                  : isConnected
                      ? 'Agritalk is ready.'
                      : 'Connecting…',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: const Color(0xFF33463B),
                  ),
            ),
          ),
          if (hasFailed)
            TextButton(onPressed: onRetry, child: const Text('Retry')),
        ],
      ),
    );
  }
}

class _FeatureLine extends StatelessWidget {
  const _FeatureLine({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, color: const Color(0xFF347653), size: 22),
        const SizedBox(width: 12),
        Expanded(
          child: Text(
            label,
            style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                  color: const Color(0xFF33463B),
                ),
          ),
        ),
      ],
    );
  }
}
