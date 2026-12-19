import { cropVocabulary } from '../crops/crop-capabilities';

export const supportedAudioTypes = [
  'audio/flac',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
] as const;

export type SupportedAudioType = typeof supportedAudioTypes[number];

export interface TranscriptionInput {
  bytes: Uint8Array;
  fileName: string;
  mediaType: SupportedAudioType;
  language: 'pidgin' | 'english';
}

export interface TranscriptionResult {
  text: string;
  model: string;
}

export interface SpeechTranscriptionProvider {
  transcribe(input: TranscriptionInput): Promise<TranscriptionResult>;
}

interface GroqTranscriptionPayload {
  text?: unknown;
}

const agriculturePrompt = `Nigerian farm conversation. Preserve Nigerian Pidgin and English code-switching as spoken. Crop terms: ${cropVocabulary}.`;

export class GroqTranscriptionProvider implements SpeechTranscriptionProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model = 'whisper-large-v3',
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs = 45_000,
  ) {}

  async transcribe(input: TranscriptionInput): Promise<TranscriptionResult> {
    const form = new FormData();
    form.append('file', new Blob([input.bytes.slice().buffer as ArrayBuffer], { type: input.mediaType }), safeFileName(input.fileName));
    form.append('model', this.model);
    form.append('response_format', 'json');
    form.append('temperature', '0');
    form.append('prompt', agriculturePrompt);
    if (input.language === 'english') form.append('language', 'en');

    let response: Response;
    try {
      response = await this.fetcher('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          'user-agent': 'AgriTalk-API/0.1',
        },
        body: form,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new GroqTranscriptionError(503);
    }
    if (!response.ok) throw new GroqTranscriptionError(response.status);

    let payload: GroqTranscriptionPayload;
    try {
      payload = await response.json() as GroqTranscriptionPayload;
    } catch {
      throw new GroqTranscriptionError(502);
    }
    if (typeof payload.text !== 'string' || payload.text.trim().length === 0 || payload.text.length > 20_000) {
      throw new GroqTranscriptionError(502);
    }
    return { text: payload.text.trim(), model: this.model };
  }
}

export class GroqTranscriptionError extends Error {
  constructor(readonly providerStatus: number) {
    super('Groq could not transcribe the audio.');
    this.name = 'GroqTranscriptionError';
  }
}

function safeFileName(value: string): string {
  const leaf = value.split(/[\\/]/).at(-1)?.replace(/[^a-zA-Z0-9._-]/g, '_') ?? 'farmer-audio';
  return leaf.slice(0, 120) || 'farmer-audio';
}
