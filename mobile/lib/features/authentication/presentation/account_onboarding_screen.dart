import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/auth/auth_providers.dart';
import '../../../core/network/api_providers.dart';
import '../../farm_profile/domain/farmer_profile.dart';
import '../../farm_profile/presentation/farmer_profile_provider.dart';

class AccountOnboardingScreen extends ConsumerStatefulWidget {
  const AccountOnboardingScreen({super.key});

  @override
  ConsumerState<AccountOnboardingScreen> createState() =>
      _AccountOnboardingScreenState();
}

class _AccountOnboardingScreenState
    extends ConsumerState<AccountOnboardingScreen> {
  final _state = TextEditingController();
  final _lga = TextEditingController();
  final Set<Crop> _crops = {};
  PreferredLanguage _language = PreferredLanguage.pidgin;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _state.dispose();
    _lga.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final token =
        ref.read(supabaseClientProvider)?.auth.currentSession?.accessToken;
    if (token == null) {
      setState(() => _error = 'Your session expired. Please sign in again.');
      return;
    }
    if (_crops.isEmpty) {
      setState(() => _error = 'Choose at least one crop to continue.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await ref.read(apiClientProvider).saveOnboarding(
            accessToken: token,
            language: _language.name,
            crops: _crops.map((crop) => crop.name).toList(),
            state: _state.text,
            lga: _lga.text,
          );
      final saved = await ref
          .read(farmerProfileProvider.notifier)
          .save(FarmerProfile.fromApiJson(data));
      if (!saved) throw StateError('Local profile cache failed.');
      if (mounted) context.go('/home');
    } catch (_) {
      if (mounted) {
        setState(() => _error =
            'Profile could not be saved. Check your connection and try again.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Set up your farm')),
        body: SafeArea(
            child: Center(
                child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 560),
          child: ListView(padding: const EdgeInsets.all(24), children: [
            Text('Help Agritalk understand your farm',
                style: Theme.of(context).textTheme.headlineSmall),
            const SizedBox(height: 20),
            const Text('Preferred response language'),
            RadioGroup<PreferredLanguage>(
                groupValue: _language,
                onChanged: (v) {
                  if (v != null) setState(() => _language = v);
                },
                child: Column(children: [
                  for (final language in PreferredLanguage.values)
                    RadioListTile(value: language, title: Text(language.label)),
                ])),
            const SizedBox(height: 8),
            const Text('Crops you grow'),
            for (final crop in Crop.values)
              CheckboxListTile(
                  value: _crops.contains(crop),
                  title: Text(crop.label),
                  onChanged: (v) => setState(() {
                        if (v == true) {
                          _crops.add(crop);
                        } else {
                          _crops.remove(crop);
                        }
                      })),
            TextField(
                controller: _state,
                textCapitalization: TextCapitalization.words,
                decoration:
                    const InputDecoration(labelText: 'State (optional)')),
            TextField(
                controller: _lga,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(
                    labelText: 'LGA or community (optional)')),
            if (_error != null)
              Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(_error!,
                      style: TextStyle(
                          color: Theme.of(context).colorScheme.error))),
            const SizedBox(height: 20),
            FilledButton(
                onPressed: _busy ? null : _save,
                child: Text(_busy ? 'Saving…' : 'Save farm profile')),
          ]),
        ))),
      );
}
