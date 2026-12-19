import '../../../core/crops/crop.dart';

export '../../../core/crops/crop.dart';

enum PreferredLanguage {
  pidgin('Nigerian Pidgin'),
  english('English');

  const PreferredLanguage(this.label);
  final String label;
}

class FarmerProfile {
  const FarmerProfile({
    required this.language,
    required this.crops,
    this.state,
    this.lga,
    this.isDemo = true,
  });

  final PreferredLanguage language;
  final List<Crop> crops;
  final String? state;
  final String? lga;
  final bool isDemo;

  Map<String, Object?> toJson() => {
        'language': language.name,
        'crops': crops.map((crop) => crop.name).toList(),
        'state': state,
        'lga': lga,
        'isDemo': isDemo,
      };

  Map<String, Object?> toApiJson() => {
        'preferredLanguage': language.name,
        'crops': crops.map((crop) => crop.name).toList(),
        if (state != null) 'state': state,
        if (lga != null) 'lga': lga,
      };

  static FarmerProfile fromApiJson(Map<String, Object?> json) {
    final languageName = json['preferredLanguage'];
    final language = PreferredLanguage.values.firstWhere(
      (value) => value.name == languageName,
      orElse: () => PreferredLanguage.pidgin,
    );
    final cropNames = json['crops'];
    final crops = cropNames is List
        ? cropNames.whereType<String>().map(Crop.fromName).nonNulls.toList()
        : <Crop>[];
    return FarmerProfile(
      language: language,
      crops: crops,
      state: json['state'] is String ? json['state'] as String : null,
      lga: json['lga'] is String ? json['lga'] as String : null,
      isDemo: json['demo'] != false,
    );
  }

  static FarmerProfile fromJson(Map<String, Object?> json) {
    final languageName = json['language'];
    final language = PreferredLanguage.values.firstWhere(
      (value) => value.name == languageName,
      orElse: () => PreferredLanguage.pidgin,
    );
    final cropNames = json['crops'];
    final crops = cropNames is List
        ? cropNames.whereType<String>().map(Crop.fromName).nonNulls.toList()
        : <Crop>[];

    return FarmerProfile(
      language: language,
      crops: crops,
      state: json['state'] is String ? json['state'] as String : null,
      lga: json['lga'] is String ? json['lga'] as String : null,
      isDemo: json['isDemo'] != false,
    );
  }
}
