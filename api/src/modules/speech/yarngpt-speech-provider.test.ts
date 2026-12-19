import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_YARNGPT_VOICE,
  YarnGPTSpeechProvider,
  YarnGPTSpeechProviderError,
} from './yarngpt-speech-provider';

describe('YarnGPTSpeechProvider', () => {
  it('requests raw MP3 with the selected Pidgin-capable voice and a fresh idempotency key', async () => {
    let sentInit: RequestInit | undefined;
    const fetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      sentInit = init;
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'content-type': 'audio/mpeg' },
      });
    });
    const provider = new YarnGPTSpeechProvider('test-key', DEFAULT_YARNGPT_VOICE, fetcher);
    const result = await provider.synthesize({ text: 'How your farm dey?', language: 'pidgin' });

    expect(fetcher).toHaveBeenCalledWith(
      'https://api.yarngpt.ai/api/v1/streaming/conversation',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          authorization: 'Bearer test-key',
          'content-type': 'application/json',
          'user-agent': 'AgriTalk-API/0.1',
        }),
        body: JSON.stringify({
          text: 'How your farm dey?',
          output_format: 'mp3',
          voice: DEFAULT_YARNGPT_VOICE,
        }),
      }),
    );
    const idempotencyKey = (sentInit?.headers as Record<string, string>)['idempotency-key'];
    expect(idempotencyKey).toMatch(/^[a-f0-9]{32}$/);
    expect(result).toEqual({
      contentType: 'audio/mpeg',
      bytes: new Uint8Array([1, 2, 3]),
      provider: 'yarngpt',
      language: 'pidgin',
      voiceId: DEFAULT_YARNGPT_VOICE,
    });
  });

  it('uses an explicitly configured, catalogue-selected voice when provided', async () => {
    let sentBody: BodyInit | null | undefined;
    const fetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      sentBody = init?.body;
      return new Response(new Uint8Array([1]), {
        status: 200,
        headers: { 'content-type': 'audio/mpeg' },
      });
    });
    const provider = new YarnGPTSpeechProvider('test-key', 'idera', fetcher);
    const result = await provider.synthesize({
      text: 'Good morning farmer.',
      language: 'nigerian_english',
    });
    expect(JSON.parse(sentBody as string)).toEqual({
      text: 'Good morning farmer.',
      output_format: 'mp3',
      voice: 'idera',
    });
    expect(result.voiceId).toBe('idera');
  });

  it('maps provider failures and malformed audio responses to safe errors', async () => {
    const limited = new YarnGPTSpeechProvider('test-key', 'idera', async () => Response.json(
      { error: { code: 'RATE_LIMITED', message: 'private detail' } }, { status: 429 },
    ));
    await expect(limited.synthesize({ text: 'Ehen.', language: 'pidgin' })).rejects.toMatchObject({
      constructor: YarnGPTSpeechProviderError,
      providerStatus: 429,
      providerCode: 'RATE_LIMITED',
      message: 'YarnGPT could not synthesize the requested audio.',
    });

    const wrongType = new YarnGPTSpeechProvider(
      'test-key', 'idera', async () => Response.json({ ok: true }),
    );
    await expect(wrongType.synthesize({ text: 'Hello.', language: 'pidgin' }))
      .rejects.toMatchObject({ providerStatus: 502 });
    const empty = new YarnGPTSpeechProvider('test-key', 'idera', async () =>
      new Response(new Uint8Array(), { status: 200, headers: { 'content-type': 'audio/mpeg' } }));
    await expect(empty.synthesize({ text: 'Hello.', language: 'pidgin' }))
      .rejects.toMatchObject({ providerStatus: 502 });
    const network = new YarnGPTSpeechProvider('test-key', 'idera', async () => {
      throw new Error('private transport detail');
    });
    await expect(network.synthesize({ text: 'Hello.', language: 'pidgin' }))
      .rejects.toMatchObject({ providerStatus: 503 });
  });
});
