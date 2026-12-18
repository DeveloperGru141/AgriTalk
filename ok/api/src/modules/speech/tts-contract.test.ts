import { describe, expect, it } from 'vitest';

import { parseServerEnvironment } from '../../lib/env';
import { speechRequestSchema } from './tts-contract';

describe('TTS contract', () => {
  it('accepts supported language choices and bounded nonempty text only', () => {
    expect(speechRequestSchema.safeParse({ text: 'Good morning farmer.', language: 'nigerian_english' }).success).toBe(true);
    expect(speechRequestSchema.safeParse({ text: 'How your farm dey?', language: 'pidgin' }).success).toBe(true);
    expect(speechRequestSchema.safeParse({ text: 'hello', language: 'en-NG-AbeoNeural' }).success).toBe(false);
    expect(speechRequestSchema.safeParse({ text: ' ', language: 'pidgin' }).success).toBe(false);
    expect(speechRequestSchema.safeParse({ text: 'hello', language: 'pidgin', userId: 'untrusted' }).success).toBe(false);
  });

  it('parses Azure region and key configuration while rejecting malformed regions', () => {
    const configuration = parseServerEnvironment({
      AZURE_SPEECH_KEY: 'test-key', AZURE_SPEECH_REGION: 'northeurope',
    });
    expect(configuration.AZURE_SPEECH_REGION).toBe('northeurope');
    expect(() => parseServerEnvironment({ AZURE_SPEECH_REGION: 'https://attacker.example' })).toThrow(
      'Invalid server environment configuration: AZURE_SPEECH_REGION',
    );
  });
});
