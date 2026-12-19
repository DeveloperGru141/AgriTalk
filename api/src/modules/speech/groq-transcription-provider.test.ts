import { describe, expect, it, vi } from 'vitest';

import { GroqTranscriptionError, GroqTranscriptionProvider } from './groq-transcription-provider';
import { cropVocabulary } from '../crops/crop-capabilities';

describe('GroqTranscriptionProvider', () => {
  it('posts multipart audio with a Pidgin-preserving agriculture prompt and no unsupported language code', async () => {
    let sentForm: FormData | undefined;
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      sentForm = init?.body as FormData;
      return Response.json({ text: 'My maize leaf dey turn yellow.' });
    });
    const provider = new GroqTranscriptionProvider('test-key', 'whisper-large-v3', fetcher);
    const result = await provider.transcribe({
      bytes: new Uint8Array([1, 2, 3]), fileName: '../voice recording.wav',
      mediaType: 'audio/wav', language: 'pidgin',
    });

    expect(fetcher).toHaveBeenCalledWith(
      'https://api.groq.com/openai/v1/audio/transcriptions',
      expect.objectContaining({
        method: 'POST',
        headers: { authorization: 'Bearer test-key', 'user-agent': 'AgriTalk-API/0.1' },
      }),
    );
    expect(sentForm?.get('model')).toBe('whisper-large-v3');
    expect(sentForm?.get('response_format')).toBe('json');
    expect(sentForm?.get('language')).toBeNull();
    expect(sentForm?.get('prompt')).toContain('Preserve Nigerian Pidgin');
    expect(sentForm?.get('prompt')).toContain(cropVocabulary);
    const uploaded = sentForm?.get('file');
    expect(uploaded).toBeInstanceOf(File);
    expect((uploaded as File).name).toBe('voice_recording.wav');
    expect(result).toEqual({ text: 'My maize leaf dey turn yellow.', model: 'whisper-large-v3' });
  });

  it('hints English only for the English choice and rejects empty or malformed provider output', async () => {
    let sentForm: FormData | undefined;
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      sentForm = init?.body as FormData;
      return Response.json({ text: '  Good morning.  ' });
    });
    const provider = new GroqTranscriptionProvider('test-key', 'whisper-large-v3', fetcher);
    await provider.transcribe({ bytes: new Uint8Array([1]), fileName: 'a.mp3', mediaType: 'audio/mpeg', language: 'english' });
    expect(sentForm?.get('language')).toBe('en');

    const empty = new GroqTranscriptionProvider('test-key', 'whisper-large-v3', async () => Response.json({ text: ' ' }));
    await expect(empty.transcribe({ bytes: new Uint8Array([1]), fileName: 'a.mp3', mediaType: 'audio/mpeg', language: 'pidgin' }))
      .rejects.toMatchObject({ providerStatus: 502 });
  });

  it('maps provider HTTP and network failures to safe errors', async () => {
    const rejected = new GroqTranscriptionProvider('test-key', 'whisper-large-v3', async () =>
      new Response('private provider response', { status: 429 }));
    await expect(rejected.transcribe({ bytes: new Uint8Array([1]), fileName: 'a.mp3', mediaType: 'audio/mpeg', language: 'pidgin' }))
      .rejects.toMatchObject({ constructor: GroqTranscriptionError, providerStatus: 429, message: 'Groq could not transcribe the audio.' });
    const network = new GroqTranscriptionProvider('test-key', 'whisper-large-v3', async () => { throw new Error('secret diagnostic'); });
    await expect(network.transcribe({ bytes: new Uint8Array([1]), fileName: 'a.mp3', mediaType: 'audio/mpeg', language: 'pidgin' }))
      .rejects.toMatchObject({ providerStatus: 503 });
  });
});
