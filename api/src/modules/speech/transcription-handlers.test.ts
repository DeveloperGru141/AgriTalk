import { describe, expect, it, vi } from 'vitest';

import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import type { AgentRequestRateLimiter } from '../agent/agent-rate-limiter';
import type { SpeechTranscriptionProvider } from './groq-transcription-provider';
import { createTranscriptionHandlers } from './transcription-handlers';

function uploadRequest(options: { type?: string; bytes?: number[]; language?: string } = {}) {
  const form = new FormData();
  form.append('audio', new File([new Uint8Array(options.bytes ?? [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45])], 'farmer.wav', {
    type: options.type ?? 'audio/wav',
  }));
  if (options.language) form.append('language', options.language);
  return new Request('https://api.example.test/api/v1/speech/transcribe', {
    method: 'POST', headers: { authorization: 'Bearer token' }, body: form,
  });
}

describe('speech transcription handlers', () => {
  it('requires authentication before reading audio or calling providers', async () => {
    const authenticator: RequestAuthenticator = { authenticate: vi.fn(async () => null) };
    const provider: SpeechTranscriptionProvider = { transcribe: vi.fn(async () => ({ text: 'hello', model: 'whisper-large-v3' })) };
    const limiter: AgentRequestRateLimiter = { consume: vi.fn(async () => true) };
    const response = await createTranscriptionHandlers(authenticator, provider, limiter).transcribe(uploadRequest());
    expect(response.status).toBe(401);
    expect(provider.transcribe).not.toHaveBeenCalled();
    expect(limiter.consume).not.toHaveBeenCalled();
  });

  it('accepts a valid upload and returns a transcript that must be reviewed by the farmer', async () => {
    const authenticator: RequestAuthenticator = { authenticate: async () => ({ id: 'farmer-id' }) };
    const provider: SpeechTranscriptionProvider = { transcribe: vi.fn(async () => ({ text: 'Cassava leaf dey yellow.', model: 'whisper-large-v3' })) };
    const limiter: AgentRequestRateLimiter = { consume: vi.fn(async () => true) };
    const response = await createTranscriptionHandlers(authenticator, provider, limiter).transcribe(uploadRequest());
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      transcript: 'Cassava leaf dey yellow.', model: 'whisper-large-v3', languageHint: 'pidgin', editable: true,
    });
    expect(provider.transcribe).toHaveBeenCalledWith(expect.objectContaining({ language: 'pidgin', mediaType: 'audio/wav' }));
    expect(limiter.consume).toHaveBeenCalledOnce();
  });

  it('rejects spoofed formats and invalid language before consuming provider quota', async () => {
    const authenticator: RequestAuthenticator = { authenticate: async () => ({ id: 'farmer-id' }) };
    const provider: SpeechTranscriptionProvider = { transcribe: vi.fn(async () => ({ text: 'hello', model: 'whisper-large-v3' })) };
    const limiter: AgentRequestRateLimiter = { consume: vi.fn(async () => true) };
    const handlers = createTranscriptionHandlers(authenticator, provider, limiter);

    expect((await handlers.transcribe(uploadRequest({ type: 'application/pdf' }))).status).toBe(415);
    expect((await handlers.transcribe(uploadRequest({ bytes: [0x25, 0x50, 0x44, 0x46] }))).status).toBe(415);
    expect((await handlers.transcribe(uploadRequest({ language: 'yoruba' }))).status).toBe(400);
    expect(provider.transcribe).not.toHaveBeenCalled();
    expect(limiter.consume).not.toHaveBeenCalled();
  });

  it('honors user quota decisions and keeps provider failures generic', async () => {
    const authenticator: RequestAuthenticator = { authenticate: async () => ({ id: 'farmer-id' }) };
    const provider: SpeechTranscriptionProvider = { transcribe: vi.fn(async () => { throw new Error('secret provider response'); }) };
    const exhausted: AgentRequestRateLimiter = { consume: async () => false };
    const limited = await createTranscriptionHandlers(authenticator, provider, exhausted).transcribe(uploadRequest());
    expect(limited.status).toBe(429);
    expect(provider.transcribe).not.toHaveBeenCalled();

    const allowed: AgentRequestRateLimiter = { consume: async () => true };
    const failure = await createTranscriptionHandlers(authenticator, provider, allowed).transcribe(uploadRequest());
    expect(failure.status).toBe(503);
    expect(await failure.json()).toEqual({ error: { code: 'transcription_provider_unavailable' } });
  });
});
