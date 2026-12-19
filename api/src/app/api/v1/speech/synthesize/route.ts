import { env, requireServerValue } from '../../../../../lib/env';
import { observeApiRequest } from '../../../../../lib/request-observability';
import { createSupabaseRequestAuthenticator } from '../../../../../modules/auth/supabase-authenticator';
import { createSpeechHandlers } from '../../../../../modules/speech/speech-handlers';
import {
  DEFAULT_YARNGPT_VOICE,
  YarnGPTSpeechProvider,
} from '../../../../../modules/speech/yarngpt-speech-provider';

export async function POST(request: Request): Promise<Response> {
  return observeApiRequest('speech.synthesize', request, async () => {
    try {
    const authenticator = createSupabaseRequestAuthenticator(
      requireServerValue('SUPABASE_URL'),
      requireServerValue('SUPABASE_ANON_KEY'),
    );
    const provider = new YarnGPTSpeechProvider(
      requireServerValue('YARNGPT_API_KEY'),
      env.YARNGPT_VOICE ?? DEFAULT_YARNGPT_VOICE,
    );
    return createSpeechHandlers(authenticator, provider).synthesize(request);
    } catch {
      return Response.json(
        { error: { code: 'speech_service_unavailable' } },
        { status: 503, headers: { 'cache-control': 'no-store' } },
      );
    }
  });
}
