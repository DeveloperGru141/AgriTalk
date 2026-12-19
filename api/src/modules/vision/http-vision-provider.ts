import type { VisionInferenceProvider } from './vision-handlers';

export class HttpVisionInferenceProvider implements VisionInferenceProvider {
  constructor(
    private readonly baseUrl: string,
    private readonly serviceToken: string,
    private readonly timeoutMs = 20_000,
  ) {}

  async analyze(input: Parameters<VisionInferenceProvider['analyze']>[0]): Promise<unknown> {
    const response = await fetch(new URL('/v1/vision/analyze', this.baseUrl), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.serviceToken}`,
        'content-type': input.mediaType,
        'x-crop': input.crop,
        'x-image-sha256': input.imageSha256,
        'x-request-id': input.requestId,
      },
      body: new Blob([Uint8Array.from(input.image).buffer]),
      signal: AbortSignal.timeout(this.timeoutMs),
      cache: 'no-store',
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) throw new Error('Vision inference provider returned an error.');
    return body;
  }
}
