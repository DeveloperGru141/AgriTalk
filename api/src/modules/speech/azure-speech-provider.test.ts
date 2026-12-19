import { describe, expect, it, vi } from 'vitest';

import { AzureSpeechProvider, AzureSpeechProviderError, buildSsml } from './azure-speech-provider';

describe('AzureSpeechProvider', () => {
  it('escapes text as SSML content while pinning the tested Abeo voice', () => {
    expect(buildSsml(`A & B <leaf> "check"`)).toBe(
      '<speak version="1.0" xml:lang="en-NG"><voice name="en-NG-AbeoNeural">A &amp; B &lt;leaf&gt; &quot;check&quot;</voice></speak>',
    );
  });

  it('sends authenticated SSML to the regional endpoint and returns MP3 bytes', async () => {
    const fetcher = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    const provider = new AzureSpeechProvider('test-key', 'northeurope', fetcher);
    const result = await provider.synthesize({ text: 'Good morning.', language: 'nigerian_english' });

    expect(fetcher).toHaveBeenCalledWith(
      'https://northeurope.tts.speech.microsoft.com/cognitiveservices/v1',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Ocp-Apim-Subscription-Key': 'test-key',
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-16khz-128kbitrate-mono-mp3',
        }),
        body: '<speak version="1.0" xml:lang="en-NG"><voice name="en-NG-AbeoNeural">Good morning.</voice></speak>',
      }),
    );
    expect(result).toEqual({
      contentType: 'audio/mpeg', bytes: new Uint8Array([1, 2, 3]),
      provider: 'azure_speech', language: 'nigerian_english', voiceId: 'en-NG-AbeoNeural',
    });
  });

  it('maps provider failures without exposing provider response content', async () => {
    const provider = new AzureSpeechProvider('test-key', 'northeurope', async () =>
      new Response('sensitive provider diagnostic', { status: 429 }));
    await expect(provider.synthesize({ text: 'Ehen.', language: 'pidgin' })).rejects.toMatchObject({
      constructor: AzureSpeechProviderError,
      providerStatus: 429,
      message: 'Azure Speech could not synthesize the requested audio.',
    });
  });

  it('converts network errors and empty provider responses into safe errors', async () => {
    const networkFailure = new AzureSpeechProvider('test-key', 'northeurope', async () => {
      throw new Error('private network diagnostic');
    });
    await expect(networkFailure.synthesize({ text: 'Hello.', language: 'pidgin' }))
      .rejects.toMatchObject({ providerStatus: 503 });

    const emptyResponse = new AzureSpeechProvider('test-key', 'northeurope', async () =>
      new Response(new Uint8Array(), { status: 200 }));
    await expect(emptyResponse.synthesize({ text: 'Hello.', language: 'pidgin' }))
      .rejects.toMatchObject({ providerStatus: 502 });
  });
});
