import { describe, expect, it } from 'vitest';

import {
  MissingServerConfigurationError,
  parseServerEnvironment,
  requireServerValue,
} from './env';

describe('server environment configuration', () => {
  it('defaults the runtime and treats blank optional values as unset', () => {
    expect(parseServerEnvironment({ SUPABASE_URL: '  ', GROQ_API_KEY: '' })).toEqual({
      NODE_ENV: 'development',
      SUPABASE_URL: undefined,
      SUPABASE_ANON_KEY: undefined,
      GROQ_API_KEY: undefined,
      ELEVENLABS_API_KEY: undefined,
    });
  });

  it('rejects malformed URLs without echoing their values', () => {
    const secretLikeValue = 'not-a-url-secret-placeholder';
    try {
      parseServerEnvironment({ SUPABASE_URL: secretLikeValue });
      throw new Error('Expected invalid environment to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain('SUPABASE_URL');
      expect((error as Error).message).not.toContain(secretLikeValue);
    }
  });

  it('returns configured values and names missing required configuration', () => {
    const configured = parseServerEnvironment({ GROQ_API_KEY: 'configured-test-value' });
    expect(requireServerValue('GROQ_API_KEY', configured)).toBe('configured-test-value');
    expect(() => requireServerValue('SUPABASE_URL', configured)).toThrow(
      MissingServerConfigurationError,
    );
    expect(() => requireServerValue('SUPABASE_URL', configured)).toThrow(
      'Required server configuration is missing: SUPABASE_URL',
    );
  });
});
