import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../farm_profile/domain/farmer_profile.dart';
import '../../farm_profile/presentation/farmer_profile_provider.dart';

class DemoIdentityScreen extends StatelessWidget {
  const DemoIdentityScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return _OnboardingFrame(
      step: 'Demo profile',
      title: 'Try Agritalk with a demo farmer profile',
      description:
          'This is a prototype identity, not a verified farmer account. Your profile will be saved on this device only.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const _DemoBadge(),
          const SizedBox(height: 24),
          FilledButton(
            onPressed: () => context.go('/onboarding/language'),
            style: _primaryButtonStyle,
            child: const Text('Continue with demo profile'),
          ),
          const SizedBox(height: 12),
          TextButton(
            onPressed: () => context.go('/'),
            child: const Text('Back'),
          ),
        ],
      ),
    );
  }
}

class LanguageSelectionScreen extends StatefulWidget {
  const LanguageSelectionScreen({super.key});

  @override
  State<LanguageSelectionScreen> createState() =>
      _LanguageSelectionScreenState();
}

class _LanguageSelectionScreenState extends State<LanguageSelectionScreen> {
  FarmerProfile? _existingProfile;
  PreferredLanguage _language = PreferredLanguage.pidgin;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final extra = GoRouterState.of(context).extra;
    if (extra is FarmerProfile) {
      _existingProfile = extra;
      _language = extra.language;
    }
  }

  @override
  Widget build(BuildContext context) {
    return _OnboardingFrame(
      step: 'Step 1 of 2',
      title: 'Which language should Agritalk use?',
      description: 'You can change this later in My Farm.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          RadioGroup<PreferredLanguage>(
            groupValue: _language,
            onChanged: (value) {
              if (value != null) setState(() => _language = value);
            },
            child: Column(
              children: [
                for (final language in PreferredLanguage.values)
                  Card(
                    color:
                        _language == language ? const Color(0xFF253126) : null,
                    child: RadioListTile<PreferredLanguage>(
                      value: language,
                      title: Text(language.label),
                      subtitle: Text(
                        language == PreferredLanguage.pidgin
                            ? 'Pidgin and natural Pidgin-English mix'
                            : 'Clear, everyday English',
                      ),
                      contentPadding:
                          const EdgeInsets.symmetric(horizontal: 12),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: () => context.go(
              '/onboarding/crops',
              extra: OnboardingDraft(
                language: _language,
                existingProfile: _existingProfile,
              ),
            ),
            style: _primaryButtonStyle,
            child: const Text('Continue'),
          ),
          TextButton(
            onPressed: () => context.go('/onboarding/demo'),
            child: const Text('Back'),
          ),
        ],
      ),
    );
  }
}

class OnboardingDraft {
  const OnboardingDraft({required this.language, this.existingProfile});

  final PreferredLanguage language;
  final FarmerProfile? existingProfile;
}

class CropSelectionScreen extends ConsumerStatefulWidget {
  const CropSelectionScreen({super.key, this.draft});

  final OnboardingDraft? draft;

  @override
  ConsumerState<CropSelectionScreen> createState() =>
      _CropSelectionScreenState();
}

class _CropSelectionScreenState extends ConsumerState<CropSelectionScreen> {
  final _stateController = TextEditingController();
  final _lgaController = TextEditingController();
  final _formKey = GlobalKey<FormState>();
  final Set<Crop> _selectedCrops = {};
  bool _locationExpanded = false;
  bool _saving = false;

  PreferredLanguage get _language =>
      widget.draft?.language ?? PreferredLanguage.pidgin;

  @override
  void initState() {
    super.initState();
    final profile = widget.draft?.existingProfile;
    if (profile != null) {
      _selectedCrops.addAll(profile.crops);
      _stateController.text = profile.state ?? '';
      _lgaController.text = profile.lga ?? '';
      _locationExpanded = profile.state != null || profile.lga != null;
    }
  }

  @override
  void dispose() {
    _stateController.dispose();
    _lgaController.dispose();
    super.dispose();
  }

  Future<void> _save({bool skipCrops = false}) async {
    if (_saving) return;
    if (!skipCrops && !_formKey.currentState!.validate()) return;

    setState(() => _saving = true);
    final profile = FarmerProfile(
      language: _language,
      crops: skipCrops ? const [] : _selectedCrops.toList(),
      state: _stateController.text.trim().isEmpty
          ? null
          : _stateController.text.trim(),
      lga: _lgaController.text.trim().isEmpty
          ? null
          : _lgaController.text.trim(),
      isDemo: true,
    );
    final saved = await ref.read(farmerProfileProvider.notifier).save(profile);
    if (!mounted) return;
    setState(() => _saving = false);

    if (saved) {
      context.go('/home');
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
          content: Text('Couldn’t save this demo profile. Try again.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _OnboardingFrame(
      step: 'Step 2 of 2',
      title: 'Which crops do you grow?',
      description:
          'Choose the crops you want Agritalk to keep in mind. You can skip this and add them later.',
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final crop in Crop.values)
              Card(
                color: _selectedCrops.contains(crop)
                    ? const Color(0xFF253126)
                    : null,
                child: CheckboxListTile(
                  value: _selectedCrops.contains(crop),
                  onChanged: (selected) => setState(() {
                    if (selected == true) {
                      _selectedCrops.add(crop);
                    } else {
                      _selectedCrops.remove(crop);
                    }
                  }),
                  title: Text(crop.label),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 12),
                ),
              ),
            Card(
              child: ExpansionTile(
                initiallyExpanded: _locationExpanded,
                onExpansionChanged: (expanded) =>
                    setState(() => _locationExpanded = expanded),
                title: const Text('Add farm location (optional)'),
                subtitle: const Text('State and LGA only; no GPS required'),
                childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                children: [
                  TextFormField(
                    controller: _stateController,
                    textCapitalization: TextCapitalization.words,
                    decoration: const InputDecoration(
                      labelText: 'State',
                      hintText: 'For example, Oyo',
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _lgaController,
                    textCapitalization: TextCapitalization.words,
                    decoration: const InputDecoration(
                      labelText: 'LGA or community',
                      hintText: 'Optional',
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed:
                  _saving || _selectedCrops.isEmpty ? null : () => _save(),
              style: _primaryButtonStyle,
              child: Text(_saving ? 'Saving…' : 'Continue'),
            ),
            TextButton(
              onPressed: _saving ? null : () => _save(skipCrops: true),
              child: const Text('Skip for now'),
            ),
            TextButton(
              onPressed:
                  _saving ? null : () => context.go('/onboarding/language'),
              child: const Text('Back'),
            ),
          ],
        ),
      ),
    );
  }
}

class _OnboardingFrame extends StatelessWidget {
  const _OnboardingFrame({
    required this.step,
    required this.title,
    required this.description,
    required this.child,
  });

  final String step;
  final String title;
  final String description;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Set up your demo profile'),
        leading: IconButton(
          tooltip: 'Back',
          onPressed: () => context.go('/'),
          icon: const Icon(Icons.arrow_back),
        ),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const _DemoBadge(),
                  const SizedBox(height: 20),
                  Text(
                    step.toUpperCase(),
                    style: Theme.of(context).textTheme.labelLarge?.copyWith(
                          color: const Color(0xFF8DA489),
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.1,
                        ),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    title,
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                          color: const Color(0xFFF2F2EE),
                          fontWeight: FontWeight.w700,
                        ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    description,
                    style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                          height: 1.45,
                          color: const Color(0xFFB8B9B3),
                        ),
                  ),
                  const SizedBox(height: 24),
                  child,
                ],
              ),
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
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFF35291F),
          borderRadius: BorderRadius.circular(24),
        ),
        child: const Padding(
          padding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Text(
            'DEMO PROFILE',
            style: TextStyle(
              color: Color(0xFFE4B98E),
              fontWeight: FontWeight.w700,
              letterSpacing: 0.8,
            ),
          ),
        ),
      ),
    );
  }
}

final _primaryButtonStyle = FilledButton.styleFrom(
  minimumSize: const Size.fromHeight(56),
  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
);
