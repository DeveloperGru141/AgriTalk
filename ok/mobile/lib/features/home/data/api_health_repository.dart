import '../../../core/network/api_client.dart';

class ApiHealthRepository {
  const ApiHealthRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<void> check() => _apiClient.checkHealth();
}
