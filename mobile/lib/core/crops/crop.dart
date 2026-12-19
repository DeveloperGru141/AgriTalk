enum Crop {
  maize('Maize'),
  cassava('Cassava'),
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
