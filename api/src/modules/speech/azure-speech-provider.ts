import type { SpeechAudio, SpeechRequest, TextToSpeechProvider } from './tts-contract';

const voiceId = 'en-NG-AbeoNeural' as const;
const endpointSuffix = '.tts.speech.microsoft.com/cognitiveservices/v1';

export class AzureSpeechProvider implements TextToSpeechProvider {
  constructor(
    private readonly subscriptionKey: string,
    private readonly region: string,
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs = 20_000,
  ) {}

  async synthesize(request: SpeechRequest): Promise<SpeechAudio> {
    const ssml = buildSsml(request.text);
    let response: Response;
    try {
      response = await this.fetcher(`https://${this.region}${endpointSuffix}`, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': this.subscriptionKey,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-16khz-128kbitrate-mono-mp3',
          'User-Agent': 'Agritalk-API',
        },
        body: ssml,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new AzureSpeechProviderError(503);
    }

    if (!response.ok) throw new AzureSpeechProviderError(response.status);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0) throw new AzureSpeechProviderError(502);

    return {
      contentType: 'audio/mpeg',
      bytes,
      provider: 'azure_speech',
      language: request.language,
      voiceId,
    };
  }
}

export class AzureSpeechProviderError extends Error {
  constructor(readonly providerStatus: number) {
    super('Azure Speech could not synthesize the requested audio.');
    this.name = 'AzureSpeechProviderError';
  }
}

export function buildSsml(text: string): string {
  const escapedText = text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
  return `<speak version="1.0" xml:lang="en-NG"><voice name="${voiceId}">${escapedText}</voice></speak>`;
}
