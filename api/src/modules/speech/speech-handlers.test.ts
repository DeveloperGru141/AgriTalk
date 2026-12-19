import { describe, expect, it, vi } from 'vitest';

import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import { createSpeechHandlers } from './speech-handlers';
import type { TextToSpeechProvider } from './tts-contract';
import { YarnGPTSpeechProviderError } from './yarngpt-speech-provider';

const audioResult = {
  contentType: 'audio/mpeg' as const,
  bytes: new Uint8Array([1, 2, 3]),
  provider: 'yarngpt' as const,
  language: 'pidgin' as const,
  voiceId: 'provider_default' as const,
};

function request(body: unknown) {
  return new Request('https://api.example.test/api/v1/speech/synthesize', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
}

describe('speech handlers', () => {
  it('requires a verified farmer before parsing or synthesizing', async () => {
    const authenticate = vi.fn(async () => null);
    const synthesize = vi.fn(async () => audioResult);
    const handlers = createSpeechHandlers({ authenticate }, { synthesize });
    const response = await handlers.synthesize(request({ text: 'Hi', language: 'pidgin' }));

    expect(response.status).toBe(401);
    expect(authenticate).toHaveBeenCalledOnce();
    expect(synthesize).not.toHaveBeenCalled();
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('returns audio only for a valid authenticated request', async () => {
    const authenticator: RequestAuthenticator = { authenticate: async () => ({ id: 'verified-user' }) };
    const provider: TextToSpeechProvider = { synthesize: vi.fn(async () => audioResult) };
    const response = await createSpeechHandlers(authenticator, provider).synthesize(
      request({ text: 'How your farm dey?', language: 'pidgin' }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('audio/mpeg');
    expect(response.headers.get('x-agritalk-speech-language')).toBe('pidgin');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(audioResult.bytes);
    expect(provider.synthesize).toHaveBeenCalledWith({ text: 'How your farm dey?', language: 'pidgin' });
  });

  it('rejects malformed payloads and reports provider failures safely', async () => {
    const authenticator: RequestAuthenticator = { authenticate: async () => ({ id: 'verified-user' }) };
    const provider: TextToSpeechProvider = {
      synthesize: vi.fn(async () => { throw new YarnGPTSpeechProviderError(401); }),
    };
    const handlers = createSpeechHandlers(authenticator, provider);

    const invalid = await handlers.synthesize(request({ text: '<script>', language: 'en-NG-AbeoNeural' }));
    expect(invalid.status).toBe(400);
    const failure = await handlers.synthesize(request({ text: 'Hello.', language: 'nigerian_english' }));
    expect(failure.status).toBe(503);
    expect(await failure.json()).toEqual({ error: { code: 'speech_provider_unavailable' } });
  });
});
