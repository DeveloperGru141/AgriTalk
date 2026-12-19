import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:agritalk_mobile/features/conversation/data/wav_audio.dart';

void main() {
  test('wraps PCM payload in a valid mono 16 kHz RIFF/WAVE header', () {
    final wav = pcm16ToWav(Uint8List.fromList([1, 2, 3, 4]));
    expect(String.fromCharCodes(wav.sublist(0, 4)), 'RIFF');
    expect(String.fromCharCodes(wav.sublist(8, 12)), 'WAVE');
    final header = ByteData.sublistView(wav);
    expect(header.getUint32(4, Endian.little), 40);
    expect(header.getUint16(20, Endian.little), 1);
    expect(header.getUint16(22, Endian.little), 1);
    expect(header.getUint32(24, Endian.little), 16000);
    expect(header.getUint16(34, Endian.little), 16);
    expect(String.fromCharCodes(wav.sublist(36, 40)), 'data');
    expect(header.getUint32(40, Endian.little), 4);
    expect(wav.sublist(44), [1, 2, 3, 4]);
  });

  test('rejects empty and odd-length PCM buffers', () {
    expect(() => pcm16ToWav(Uint8List(0)), throwsFormatException);
    expect(() => pcm16ToWav(Uint8List.fromList([1])), throwsFormatException);
  });
}
