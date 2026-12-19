import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_providers.dart';
import '../data/api_health_repository.dart';

final apiHealthRepositoryProvider = Provider<ApiHealthRepository>(
  (ref) => ApiHealthRepository(ref.watch(apiClientProvider)),
);

final apiHealthProvider = FutureProvider<void>(
  (ref) => ref.watch(apiHealthRepositoryProvider).check(),
);
