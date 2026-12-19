import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../features/farm_profile/presentation/farm_profile_screen.dart';
import '../features/home/presentation/home_dashboard_screen.dart';
import '../features/home/presentation/home_screen.dart';
import '../features/conversation/presentation/demo_conversation_screen.dart';
import '../core/crops/crop.dart';
import '../features/onboarding/presentation/onboarding_screens.dart';
import '../features/authentication/presentation/auth_screen.dart';
import '../features/authentication/presentation/account_onboarding_screen.dart';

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
        path: '/auth',
        name: 'auth',
        builder: (context, state) => const AuthScreen(),
      ),
      GoRoute(
        path: '/account/onboarding',
        name: 'account-onboarding',
        builder: (context, state) => const AccountOnboardingScreen(),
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
        path: '/conversation',
        name: 'demo-conversation',
        pageBuilder: (context, state) => CustomTransitionPage<void>(
          key: state.pageKey,
          child: DemoConversationScreen(
            crop: state.extra is Crop ? state.extra! as Crop : Crop.cassava,
          ),
          transitionDuration: Duration(
              milliseconds:
                  MediaQuery.disableAnimationsOf(context) ? 120 : 420),
          reverseTransitionDuration: const Duration(milliseconds: 300),
          transitionsBuilder: (context, animation, secondaryAnimation, child) {
            final reduced = MediaQuery.disableAnimationsOf(context);
            final curved = CurvedAnimation(
                parent: animation, curve: const Cubic(0.22, 1, 0.36, 1));
            return FadeTransition(
                opacity: curved,
                child: reduced
                    ? child
                    : SlideTransition(
                        position: Tween(
                                begin: const Offset(0, .025), end: Offset.zero)
                            .animate(curved),
                        child: child));
          },
        ),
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
