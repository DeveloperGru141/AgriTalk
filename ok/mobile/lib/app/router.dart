import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../features/farm_profile/presentation/farm_profile_screen.dart';
import '../features/home/presentation/home_dashboard_screen.dart';
import '../features/home/presentation/home_screen.dart';
import '../features/onboarding/presentation/onboarding_screens.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final router = GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(
        path: '/',
        name: 'welcome',
        builder: (context, state) => const WelcomeScreen(),
      ),
      GoRoute(
        path: '/onboarding/demo',
        name: 'demo-identity',
        builder: (context, state) => const DemoIdentityScreen(),
      ),
      GoRoute(
        path: '/onboarding/language',
        name: 'onboarding-language',
        builder: (context, state) => const LanguageSelectionScreen(),
      ),
      GoRoute(
        path: '/onboarding/crops',
        name: 'onboarding-crops',
        builder: (context, state) => CropSelectionScreen(
          draft: state.extra is OnboardingDraft
              ? state.extra! as OnboardingDraft
              : null,
        ),
      ),
      GoRoute(
        path: '/home',
        name: 'home',
        builder: (context, state) => const HomeDashboardScreen(),
      ),
      GoRoute(
        path: '/farm',
        name: 'farm-profile',
        builder: (context, state) => const FarmProfileScreen(),
      ),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
