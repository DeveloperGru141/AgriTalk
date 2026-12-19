import 'dart:typed_data';

/// Wraps mono, 16 kHz, signed 16-bit PCM samples in a RIFF/WAVE container.
Uint8List pcm16ToWav(Uint8List pcm,
    {int sampleRate = 16000, int channels = 1}) {
  if (pcm.isEmpty ||
      sampleRate < 8000 ||
      channels < 1 ||
      channels > 2 ||
      pcm.length.isOdd) {
    throw const FormatException('Invalid PCM audio.');
  }
  final bytes = ByteData(44 + pcm.length);
  void ascii(int offset, String value) {
    for (var i = 0; i < value.length; i++) {
      bytes.setUint8(offset + i, value.codeUnitAt(i));
    }
  }

  ascii(0, 'RIFF');
  bytes.setUint32(4, 36 + pcm.length, Endian.little);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  bytes.setUint32(16, 16, Endian.little);
  bytes.setUint16(20, 1, Endian.little);
  bytes.setUint16(22, channels, Endian.little);
  bytes.setUint32(24, sampleRate, Endian.little);
  bytes.setUint32(28, sampleRate * channels * 2, Endian.little);
  bytes.setUint16(32, channels * 2, Endian.little);
  bytes.setUint16(34, 16, Endian.little);
  ascii(36, 'data');
  bytes.setUint32(40, pcm.length, Endian.little);
  for (var i = 0; i < pcm.length; i++) {
    bytes.setUint8(44 + i, pcm[i]);
  }
  return bytes.buffer.asUint8List();
}
