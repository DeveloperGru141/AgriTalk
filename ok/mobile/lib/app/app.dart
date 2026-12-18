import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'router.dart';

class AgritalkApp extends ConsumerWidget {
  const AgritalkApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const forest = Color(0xFF174D3A);
    const canvas = Color(0xFFF7F8F3);

    return MaterialApp.router(
      title: 'Agritalk',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        scaffoldBackgroundColor: canvas,
        colorScheme: ColorScheme.fromSeed(
          seedColor: forest,
          primary: forest,
          surface: Colors.white,
        ),
        fontFamily: 'Roboto',
      ),
      routerConfig: ref.watch(appRouterProvider),
    );
  }
}
