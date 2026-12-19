import 'package:flutter/painting.dart';

/// Shared design and motion values for the dark sage AgriTalk mobile UI.
abstract final class AgriTalkTokens {
  static const bg = Color(0xFF0A0A0A);
  static const surface = Color(0xFF141414);
  static const raised = Color(0xFF202220);
  static const tileSageFrom = Color(0xFF2A3A2B);
  static const tileSageTo = Color(0xFF1C211D);
  static const text = Color(0xFFF2F2EE);
  static const muted = Color(0xFF9B9C97);
  static const accent = Color(0xFF8DA489);
  static const accentDeep = Color(0xFF4A5D47);
  static const glowWarm = Color(0xFFC98A52);
  static const danger = Color(0xFFE5675B);
  static const glowWarmSoft = Color(0x55C98A52);
  static const glowWarmClear = Color(0x00C98A52);
  static const accentFaint = Color(0x338DA489);
  static const surfaceSage = Color(0xFF253126);
  static const surfaceWarm = Color(0xFF35291F);
  static const surfaceError = Color(0xFF35231F);
  static const surfacePositive = Color(0xFF202B22);
  static const bubbleSage = Color(0xFF344333);
  static const warmText = Color(0xFFE4B98E);
  static const errorText = Color(0xFFE4A083);
  static const textSoft = Color(0xFFB8B9B3);
  static const textBright = Color(0xFFE4E6E0);

  static const radiusChip = 12.0;
  static const radiusInput = 20.0;
  static const radiusTile = 24.0;
  static const radiusSheet = 32.0;

  static const durationFast = Duration(milliseconds: 160);
  static const durationBase = Duration(milliseconds: 240);
  static const durationSlow = Duration(milliseconds: 420);
}
