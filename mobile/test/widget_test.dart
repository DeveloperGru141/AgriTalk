import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:agritalk_mobile/app/app.dart';
import 'package:agritalk_mobile/features/farm_profile/data/demo_profile_store.dart';
import 'package:agritalk_mobile/features/farm_profile/domain/farmer_profile.dart';
import 'package:agritalk_mobile/features/farm_profile/presentation/farmer_profile_provider.dart';

void main() {
  testWidgets('labels demo mode and opens onboarding', (tester) async {
    final store = _MemoryDemoProfileStore();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [demoProfileStoreProvider.overrideWithValue(store)],
        child: const AgritalkApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Agritalk'), findsOneWidget);
    expect(find.text('Couldn’t reach Agritalk right now.'), findsOneWidget);
    await _tapVisible(tester, find.text('Get started'));

    expect(find.text('DEMO PROFILE'), findsWidgets);
    expect(
        find.text(
            'This is a prototype identity, not a verified farmer account. Your profile will be saved on this device only.'),
        findsOneWidget);
  });

  testWidgets('saves language and crop selection in the demo profile', (
    tester,
  ) async {
    final store = _MemoryDemoProfileStore();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [demoProfileStoreProvider.overrideWithValue(store)],
        child: const AgritalkApp(),
      ),
    );
    await tester.pumpAndSettle();
    await _tapVisible(tester, find.text('Get started'));
    await _tapVisible(tester, find.text('Continue with demo profile'));
    await _tapVisible(tester, find.text('Continue'));
    await _tapVisible(tester, find.text('Maize'));
    await _tapVisible(tester, find.text('Continue'));

    expect(store.profile?.language, PreferredLanguage.pidgin);
    expect(store.profile?.crops, contains(Crop.maize));
    expect(store.profile?.isDemo, isTrue);
    expect(find.text('DEMO PROFILE • SAVED ON THIS DEVICE'), findsOneWidget);
  });

  testWidgets('guided crop preview shows simulated follow-up questions', (
    tester,
  ) async {
    final store = _MemoryDemoProfileStore()
      ..profile = const FarmerProfile(
        language: PreferredLanguage.pidgin,
        crops: [Crop.maize],
      );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [demoProfileStoreProvider.overrideWithValue(store)],
        child: const AgritalkApp(),
      ),
    );
    await tester.pumpAndSettle();
    await _tapVisible(tester, find.text('Continue as demo farmer'));
    await tester.drag(find.byType(ListView), const Offset(0, -600));
    await tester.pumpAndSettle();
    await _tapVisible(tester, find.text('Start a crop check'));
    expect(find.text('Maize  ·  Demo conversation'), findsOneWidget);
    expect(
        find.text(
            'Guided preview — replies are simulated; no diagnosis is made.'),
        findsOneWidget);

    await _tapVisible(tester, find.byTooltip('Preview voice transcript'));
    await _tapVisible(tester, find.byTooltip('Send message'));
    expect(find.text('My maize leaves get spots and dey dry.'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 900));
    await tester.pumpAndSettle();
    expect(find.textContaining('When did you first notice'), findsOneWidget);

    await tester.enterText(
        find.byType(EditableText), 'Last week, on many plants.');
    await _tapVisible(tester, find.byTooltip('Send message'));
    await tester.pump(const Duration(milliseconds: 900));
    await tester.pumpAndSettle();
    expect(find.textContaining('does not make a diagnosis'), findsOneWidget);
  });
}

class _MemoryDemoProfileStore implements DemoProfileStore {
  FarmerProfile? profile;

  @override
  Future<FarmerProfile?> read() async => profile;

  @override
  Future<void> write(FarmerProfile value) async {
    profile = value;
  }

  @override
  Future<void> clear() async {
    profile = null;
  }
}

Future<void> _tapVisible(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.tap(finder);
  await tester.pumpAndSettle();
}
