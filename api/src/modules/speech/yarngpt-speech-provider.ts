import { randomUUID } from 'node:crypto';

import type { SpeechAudio, SpeechRequest, TextToSpeechProvider } from './tts-contract';

const endpoint = 'https://api.yarngpt.ai/api/v1/streaming/conversation';
export const DEFAULT_YARNGPT_VOICE = 'idera';

interface YarnGPTErrorPayload {
  error?: { code?: unknown };
}

export class YarnGPTSpeechProvider implements TextToSpeechProvider {
  constructor(
    private readonly apiKey: string,
    private readonly voice: string,
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs = 60_000,
  ) {}

  async synthesize(request: SpeechRequest): Promise<SpeechAudio> {
    let response: Response;
    try {
      response = await this.fetcher(endpoint, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          'content-type': 'application/json',
          'user-agent': 'AgriTalk-API/0.1',
          'idempotency-key': randomUUID().replaceAll('-', ''),
        },
        body: JSON.stringify({
          text: request.text,
          output_format: 'mp3',
          voice: this.voice,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new YarnGPTSpeechProviderError(503);
    }

    if (!response.ok) {
      let providerCode: string | undefined;
      try {
        const payload = await response.clone().json() as YarnGPTErrorPayload;
        if (typeof payload.error?.code === 'string') providerCode = payload.error.code;
      } catch {
        // Do not expose provider response content to the caller.
      }
      throw new YarnGPTSpeechProviderError(response.status, providerCode);
    }

    const contentType = response.headers.get('content-type')?.split(';', 1)[0]?.trim();
    if (contentType !== 'audio/mpeg') throw new YarnGPTSpeechProviderError(502);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0) throw new YarnGPTSpeechProviderError(502);

    return {
      contentType: 'audio/mpeg',
      bytes,
      provider: 'yarngpt',
      language: request.language,
      voiceId: this.voice,
    };
  }
}

export class YarnGPTSpeechProviderError extends Error {
  constructor(readonly providerStatus: number, readonly providerCode?: string) {
    super('YarnGPT could not synthesize the requested audio.');
    this.name = 'YarnGPTSpeechProviderError';
  }
}
