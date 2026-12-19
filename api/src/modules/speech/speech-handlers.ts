import { ZodError } from 'zod';

import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import { speechRequestSchema, type TextToSpeechProvider } from './tts-contract';
import { YarnGPTSpeechProviderError } from './yarngpt-speech-provider';

export function createSpeechHandlers(
  authenticator: RequestAuthenticator,
  provider: TextToSpeechProvider,
) {
  return {
    async synthesize(request: Request): Promise<Response> {
      let farmer;
      try {
        farmer = await authenticator.authenticate(request);
      } catch {
        return errorResponse(503, 'authentication_unavailable');
      }
      if (!farmer) return errorResponse(401, 'unauthenticated');

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse(400, 'invalid_json');
      }

      const parsed = speechRequestSchema.safeParse(body);
      if (!parsed.success) return errorResponse(400, 'invalid_speech_request');

      try {
        const result = await provider.synthesize(parsed.data);
        return new Response(new Blob([result.bytes.slice().buffer as ArrayBuffer], { type: result.contentType }), {
          status: 200,
          headers: {
            'cache-control': 'no-store',
            'content-type': result.contentType,
            'x-agritalk-speech-language': result.language,
          },
        });
      } catch (error) {
        if (error instanceof YarnGPTSpeechProviderError) {
          if (error.providerStatus === 429) return errorResponse(429, 'speech_rate_limited');
          if (error.providerStatus === 401 || error.providerStatus === 403) return errorResponse(503, 'speech_provider_unavailable');
          if (error.providerStatus >= 500) return errorResponse(503, 'speech_provider_unavailable');
          return errorResponse(502, 'speech_generation_failed');
        }
        if (error instanceof ZodError) return errorResponse(400, 'invalid_speech_request');
        return errorResponse(503, 'speech_provider_unavailable');
      }
    },
  };
}

function errorResponse(status: number, code: string): Response {
  return Response.json({ error: { code } }, { status, headers: { 'cache-control': 'no-store' } });
}
