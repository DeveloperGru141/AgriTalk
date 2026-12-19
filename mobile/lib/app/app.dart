import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'router.dart';
import '../core/theme/agritalk_tokens.dart';

class AgritalkApp extends ConsumerWidget {
  const AgritalkApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const canvas = AgriTalkTokens.bg;
    const surface = AgriTalkTokens.surface;
    const sage = AgriTalkTokens.accent;

    return MaterialApp.router(
      title: 'Agritalk',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        brightness: Brightness.dark,
        scaffoldBackgroundColor: canvas,
        colorScheme: ColorScheme.fromSeed(
          seedColor: sage,
          brightness: Brightness.dark,
          primary: sage,
          surface: surface,
        ),
        cardTheme: CardThemeData(
          color: AgriTalkTokens.raised,
          margin: EdgeInsets.zero,
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        ),
        fontFamily: 'Roboto',
      ),
      routerConfig: ref.watch(appRouterProvider),
    );
  }
}
