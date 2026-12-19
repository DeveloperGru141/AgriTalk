import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/auth/auth_providers.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_providers.dart';
import '../../farm_profile/domain/farmer_profile.dart';
import '../../farm_profile/presentation/farmer_profile_provider.dart';

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _createAccount = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final auth = ref.read(supabaseClientProvider)?.auth;
    if (auth == null) {
      setState(
          () => _error = 'Account sign-in is not configured for this build.');
      return;
    }
    if (_email.text.trim().isEmpty || _password.text.length < 8) {
      setState(() =>
          _error = 'Enter your email and a password of at least 8 characters.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_createAccount) {
        final result = await auth.signUp(
          email: _email.text.trim(),
          password: _password.text,
        );
        if (result.session == null) {
          setState(() => _error =
              'Check your email to confirm the account, then sign in.');
          return;
        }
      } else {
        await auth.signInWithPassword(
          email: _email.text.trim(),
          password: _password.text,
        );
      }
      final token = auth.currentSession?.accessToken;
      if (token == null) throw StateError('Please sign in again.');
      try {
        final profile =
            await ref.read(apiClientProvider).getFarmerProfile(token);
        final saved = await ref.read(farmerProfileProvider.notifier).save(
              FarmerProfile.fromApiJson(profile),
            );
        if (!saved) throw const ApiRequestException();
        if (mounted) context.go('/home');
      } on DioException catch (error) {
        if (error.response?.statusCode == 404) {
          if (mounted) context.go('/account/onboarding');
          return;
        }
        rethrow;
      }
    } on DioException catch (error) {
      final status = error.response?.statusCode;
      setState(() => _error = status == 401
          ? 'Email or password is incorrect.'
          : 'Could not reach Agritalk. Check your connection and try again.');
    } catch (_) {
      setState(
          () => _error = 'Sign-in could not be completed. Please try again.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Farmer account')),
        body: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: ListView(
                padding: const EdgeInsets.all(24),
                children: [
                  Text(_createAccount ? 'Create your account' : 'Welcome back',
                      style: Theme.of(context).textTheme.headlineSmall),
                  const SizedBox(height: 8),
                  const Text(
                      'Your profile and crop investigation cases are saved to your account.'),
                  const SizedBox(height: 24),
                  TextField(
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const [AutofillHints.email],
                      decoration: const InputDecoration(labelText: 'Email')),
                  const SizedBox(height: 14),
                  TextField(
                      controller: _password,
                      obscureText: true,
                      autofillHints: const [AutofillHints.password],
                      decoration: const InputDecoration(labelText: 'Password')),
                  if (_error != null) ...[
                    const SizedBox(height: 14),
                    Text(_error!,
                        style: TextStyle(
                            color: Theme.of(context).colorScheme.error)),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: _busy ? null : _submit,
                    child: Text(_busy
                        ? 'Please wait…'
                        : _createAccount
                            ? 'Create account'
                            : 'Sign in'),
                  ),
                  TextButton(
                    onPressed: _busy
                        ? null
                        : () => setState(() {
                              _createAccount = !_createAccount;
                              _error = null;
                            }),
                    child: Text(_createAccount
                        ? 'Already have an account? Sign in'
                        : 'New to Agritalk? Create an account'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
}
