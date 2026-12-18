enum PreferredLanguage {
  pidgin('Nigerian Pidgin'),
  english('English');

  const PreferredLanguage(this.label);
  final String label;
}

enum Crop {
  maize('Maize'),
  cassava('Cassava'),
  tomato('Tomato'),
  rice('Rice'),
  yam('Yam'),
  pepper('Pepper');

  const Crop(this.label);
  final String label;

  static Crop? fromName(String value) {
    for (final crop in Crop.values) {
      if (crop.name == value) return crop;
    }
    return null;
  }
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
      isDemo: true,
    );
  }
}
